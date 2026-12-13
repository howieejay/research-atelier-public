import json
import time
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any, Protocol
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
import yaml


CCFDDL_URL = "https://ccfddl.github.io/conference/allconf.yml"
OPENALEX_SOURCES_URL = "https://api.openalex.org/sources"
OPENALEX_SOURCE_PAGE_URL = "https://openalex.org/"
CROSSREF_JOURNAL_URL = "https://api.crossref.org/journals"
SOURCE_USER_AGENT = "ResearchAtelier/0.1 local venue metadata sync"

CCF_FIELD_NAMES = {
    "DS": "Computer Architecture, Parallel and Storage Systems",
    "NW": "Network Systems",
    "SC": "Network and System Security",
    "SE": "Software Engineering and Programming Languages",
    "DB": "Databases, Data Mining and Information Retrieval",
    "CT": "Computing Theory",
    "CG": "Computer Graphics",
    "AI": "Artificial Intelligence",
    "HI": "Human-Computer Interaction",
    "MX": "Interdisciplinary and Emerging Computing",
}


@dataclass(frozen=True)
class AdapterRecord:
    """Normalized source record before service-level validation and upsert."""

    entity_type: str
    external_key: str
    values: dict[str, object]
    source_url: str | None = None


@dataclass(frozen=True)
class AdapterResult:
    adapter_key: str
    status: str
    records: list[AdapterRecord] = field(default_factory=list)
    discovered_count: int = 0
    changed_count: int = 0
    error_message: str | None = None


@dataclass(frozen=True)
class CcfddlTimelineRound:
    abstract_deadline_at: datetime | None
    paper_deadline_at: datetime | None
    rebuttal_deadline_at: datetime | None
    decision_deadline_at: datetime | None
    abstract_wall_date: date | None
    paper_wall_date: date | None
    rebuttal_wall_date: date | None
    decision_wall_date: date | None
    comment: str | None
    raw: dict[str, str]


@dataclass(frozen=True)
class CcfddlEdition:
    external_id: str
    year: int
    official_website: str | None
    conference_date_text: str | None
    place: str | None
    timezone_name: str
    timeline: list[CcfddlTimelineRound]
    abstract_deadline_at: datetime | None
    paper_deadline_at: datetime | None
    rebuttal_deadline_at: datetime | None
    decision_deadline_at: datetime | None


@dataclass(frozen=True)
class CcfddlSeries:
    external_id: str
    title: str
    description: str
    field_code: str
    field_name: str
    ccf_rank: str | None
    core_rank: str | None
    thcpl_rank: str | None
    dblp: str | None
    editions: list[CcfddlEdition]


@dataclass(frozen=True)
class OpenAlexJournal:
    external_id: str
    display_name: str
    abbreviation: str | None
    issn_l: str | None
    issns: list[str]
    publisher: str | None
    homepage_url: str | None
    works_count: int
    h_index: int | None
    fields: list[str]
    topics: list[str]
    is_indexed_in_scopus: bool
    is_in_doaj: bool
    source_url: str
    updated_date: str | None


@dataclass(frozen=True)
class CrossrefJournalMetadata:
    title: str
    publisher: str | None
    issns: list[str]
    subjects: list[str]
    source_url: str


@dataclass(frozen=True)
class JournalEvaluationRecord:
    journal_external_id: str | None
    journal_issn: str | None
    journal_name: str
    ranking_system: str
    ranking_category: str
    ranking_year: int | None
    subject_category: str | None
    source_name: str
    source_url: str | None
    verified_at: datetime | None
    confidence: float | None
    verification_status: str


class VenueSourceAdapter:
    """Contract for verified external venue metadata sources."""

    adapter_key: str
    automatic: bool

    def fetch(self) -> AdapterResult:
        """Fetch and normalize records without mutating the database."""
        raise NotImplementedError


class JournalEvaluationAdapter(Protocol):
    """Contract for verified, source-attributed journal ranking feeds."""

    adapter_key: str
    automatic: bool

    def fetch_evaluations(self) -> list[JournalEvaluationRecord]:
        """Return normalized ranking records without mutating the database."""


def _parse_zone(value: str) -> timezone | ZoneInfo | None:
    normalized = value.strip()
    if not normalized:
        return None
    if normalized.lower() == "aoe":
        return timezone(timedelta(hours=-12))
    if normalized.lower() == "pt":
        try:
            return ZoneInfo("America/Los_Angeles")
        except ZoneInfoNotFoundError:
            return timezone(timedelta(hours=-7))
    if normalized.upper() == "UTC":
        return timezone.utc
    if normalized.upper().startswith("UTC"):
        raw = normalized[3:]
        try:
            sign = -1 if raw.startswith("-") else 1
            hh, _, mm = raw.lstrip("+-").partition(":")
            return timezone(
                sign * timedelta(hours=int(hh), minutes=int(mm or "0"))
            )
        except (ValueError, OverflowError):
            return None
    return None


def parse_ccfddl_instant(
    value: str | None, timezone_name: str
) -> tuple[datetime | None, date | None]:
    if not value or value.strip().upper() == "TBD":
        return None, None
    raw = value.strip().replace("T", " ")
    try:
        wall = datetime.strptime(raw[:19], "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None, None
    zone = _parse_zone(timezone_name)
    if zone is None:
        return None, wall.date()
    aware = wall.replace(tzinfo=zone)
    return aware.astimezone(timezone.utc), wall.date()


def _string(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _timeline_round(
    raw: Any, timezone_name: str
) -> CcfddlTimelineRound | None:
    if not isinstance(raw, dict):
        return None
    source = {str(key): str(value) for key, value in raw.items() if value is not None}
    abstract_at, abstract_date = parse_ccfddl_instant(
        _string(raw.get("abstract_deadline")), timezone_name
    )
    paper_at, paper_date = parse_ccfddl_instant(
        _string(raw.get("deadline")), timezone_name
    )
    rebuttal_at, rebuttal_date = parse_ccfddl_instant(
        _string(raw.get("rebuttal_deadline")), timezone_name
    )
    decision_at, decision_date = parse_ccfddl_instant(
        _string(raw.get("decision_deadline")), timezone_name
    )
    if not any((abstract_at, paper_at, rebuttal_at, decision_at)):
        return None
    return CcfddlTimelineRound(
        abstract_deadline_at=abstract_at,
        paper_deadline_at=paper_at,
        rebuttal_deadline_at=rebuttal_at,
        decision_deadline_at=decision_at,
        abstract_wall_date=abstract_date,
        paper_wall_date=paper_date,
        rebuttal_wall_date=rebuttal_date,
        decision_wall_date=decision_date,
        comment=_string(raw.get("comment")),
        raw=source,
    )


def _nearest(values: list[datetime | None], now: datetime) -> datetime | None:
    candidates = [value for value in values if value is not None]
    future = sorted(value for value in candidates if value >= now)
    if future:
        return future[0]
    return max(candidates) if candidates else None


def parse_ccfddl_yaml(text: str, now: datetime | None = None) -> list[CcfddlSeries]:
    document = yaml.safe_load(text)
    if not isinstance(document, list):
        return []
    reference = now or datetime.now(timezone.utc)
    series_items: list[CcfddlSeries] = []
    for raw_series in document:
        if not isinstance(raw_series, dict):
            continue
        title = _string(raw_series.get("title"))
        description = _string(raw_series.get("description"))
        field_code = _string(raw_series.get("sub")) or ""
        raw_confs = raw_series.get("confs")
        if not title or not description or not isinstance(raw_confs, list):
            continue
        editions: list[CcfddlEdition] = []
        for raw_conf in raw_confs:
            if not isinstance(raw_conf, dict):
                continue
            external_id = _string(raw_conf.get("id"))
            year = raw_conf.get("year")
            if not external_id or not isinstance(year, int):
                continue
            timezone_name = _string(raw_conf.get("timezone")) or "AoE"
            raw_timeline = raw_conf.get("timeline")
            rounds = (
                [
                    round_data
                    for item in raw_timeline
                    if (round_data := _timeline_round(item, timezone_name)) is not None
                ]
                if isinstance(raw_timeline, list)
                else []
            )
            if not rounds:
                continue
            editions.append(
                CcfddlEdition(
                    external_id=external_id,
                    year=year,
                    official_website=_string(raw_conf.get("link")),
                    conference_date_text=_string(raw_conf.get("date")),
                    place=_string(raw_conf.get("place")),
                    timezone_name=timezone_name,
                    timeline=rounds,
                    abstract_deadline_at=_nearest(
                        [entry.abstract_deadline_at for entry in rounds], reference
                    ),
                    paper_deadline_at=_nearest(
                        [entry.paper_deadline_at for entry in rounds], reference
                    ),
                    rebuttal_deadline_at=_nearest(
                        [entry.rebuttal_deadline_at for entry in rounds], reference
                    ),
                    decision_deadline_at=_nearest(
                        [entry.decision_deadline_at for entry in rounds], reference
                    ),
                )
            )
        if not editions:
            continue
        rank = raw_series.get("rank") if isinstance(raw_series.get("rank"), dict) else {}
        conference_key = _string(raw_series.get("conference_key")) or title.lower()
        series_items.append(
            CcfddlSeries(
                external_id=conference_key.lower(),
                title=title,
                description=description,
                field_code=field_code,
                field_name=CCF_FIELD_NAMES.get(field_code, field_code),
                ccf_rank=_string(rank.get("ccf")),
                core_rank=_string(rank.get("core")),
                thcpl_rank=_string(rank.get("thcpl")),
                dblp=_string(raw_series.get("dblp")),
                editions=sorted(editions, key=lambda item: item.year),
            )
        )
    return series_items


def fetch_ccfddl(
    *, timeout_seconds: float = 30.0, client: httpx.Client | None = None
) -> tuple[list[CcfddlSeries], bytes]:
    owns_client = client is None
    http = client or httpx.Client(
        timeout=timeout_seconds,
        follow_redirects=True,
        headers={"User-Agent": SOURCE_USER_AGENT},
    )
    try:
        response = http.get(CCFDDL_URL)
        response.raise_for_status()
        content = response.content
        records = parse_ccfddl_yaml(response.text)
        if not records:
            raise ValueError("CCFDDL payload parsed to an empty catalog")
        return records, content
    finally:
        if owns_client:
            http.close()


def _openalex_external_id(value: Any) -> str | None:
    raw = _string(value)
    return raw.rsplit("/", 1)[-1] if raw else None


def normalize_openalex_sources(results: list[dict]) -> list[OpenAlexJournal]:
    journals: list[OpenAlexJournal] = []
    for raw in results:
        external_id = _openalex_external_id(raw.get("id"))
        display_name = _string(raw.get("display_name"))
        if not external_id or not display_name:
            continue
        topics_raw = raw.get("topics") if isinstance(raw.get("topics"), list) else []
        topic_names: list[str] = []
        fields: list[str] = []
        for topic in topics_raw:
            if not isinstance(topic, dict):
                continue
            topic_name = _string(topic.get("display_name"))
            if topic_name and topic_name not in topic_names:
                topic_names.append(topic_name)
            field = topic.get("field")
            field_name = _string(field.get("display_name")) if isinstance(field, dict) else None
            if field_name and field_name not in fields:
                fields.append(field_name)
        stats = raw.get("summary_stats") if isinstance(raw.get("summary_stats"), dict) else {}
        issns = raw.get("issn") if isinstance(raw.get("issn"), list) else []
        journals.append(
            OpenAlexJournal(
                external_id=external_id,
                display_name=display_name,
                abbreviation=_string(raw.get("abbreviated_title")),
                issn_l=_string(raw.get("issn_l")),
                issns=[value for value in issns if isinstance(value, str)],
                publisher=_string(raw.get("host_organization_name")),
                homepage_url=_string(raw.get("homepage_url")),
                works_count=int(raw.get("works_count") or 0),
                h_index=int(stats.get("h_index") or 0) or None,
                fields=fields[:5],
                topics=topic_names[:10],
                is_indexed_in_scopus=bool(raw.get("is_indexed_in_scopus")),
                is_in_doaj=bool(raw.get("is_in_doaj")),
                source_url=f"{OPENALEX_SOURCE_PAGE_URL}{external_id}",
                updated_date=_string(raw.get("updated_date")),
            )
        )
    return journals


def fetch_openalex_journals(
    *,
    limit: int = 500,
    timeout_seconds: float = 30.0,
    client: httpx.Client | None = None,
) -> tuple[list[OpenAlexJournal], bytes]:
    owns_client = client is None
    http = client or httpx.Client(
        timeout=timeout_seconds,
        follow_redirects=True,
        headers={"User-Agent": SOURCE_USER_AGENT},
    )
    select_fields = ",".join(
        [
            "id",
            "display_name",
            "abbreviated_title",
            "issn_l",
            "issn",
            "host_organization_name",
            "homepage_url",
            "works_count",
            "type",
            "updated_date",
            "is_indexed_in_scopus",
            "is_in_doaj",
            "summary_stats",
            "topics",
        ]
    )
    collected: list[dict] = []
    page_number = 1
    try:
        while len(collected) < limit:
            response = None
            for attempt in range(3):
                response = http.get(
                    OPENALEX_SOURCES_URL,
                    params={
                        "filter": "type:journal",
                        "sort": "works_count:desc",
                        "per-page": min(100, limit - len(collected)),
                        "page": page_number,
                        "select": select_fields,
                    },
                )
                if response.status_code not in {401, 429, 500, 502, 503, 504}:
                    break
                if attempt < 2:
                    time.sleep(2 ** attempt)
            if response is None:
                raise RuntimeError("OpenAlex request was not attempted")
            response.raise_for_status()
            payload = response.json()
            page = payload.get("results")
            if not isinstance(page, list) or not page:
                break
            collected.extend(item for item in page if isinstance(item, dict))
            page_number += 1
        journals = normalize_openalex_sources(collected[:limit])
        if not journals:
            raise ValueError("OpenAlex journal payload parsed to an empty catalog")
        raw = json.dumps(
            [asdict(journal) for journal in journals],
            ensure_ascii=False,
        ).encode("utf-8")
        return journals, raw
    finally:
        if owns_client:
            http.close()


def fetch_crossref_journal(
    issn: str,
    *,
    timeout_seconds: float = 30.0,
    client: httpx.Client | None = None,
) -> CrossrefJournalMetadata:
    owns_client = client is None
    http = client or httpx.Client(
        timeout=timeout_seconds,
        follow_redirects=True,
        headers={"User-Agent": SOURCE_USER_AGENT},
    )
    url = f"{CROSSREF_JOURNAL_URL}/{issn.strip()}"
    try:
        response = http.get(url)
        response.raise_for_status()
        payload = response.json().get("message")
        if not isinstance(payload, dict) or not _string(payload.get("title")):
            raise ValueError("Crossref journal payload is missing a title")
        subjects = payload.get("subjects") if isinstance(payload.get("subjects"), list) else []
        return CrossrefJournalMetadata(
            title=_string(payload.get("title")) or "",
            publisher=_string(payload.get("publisher")),
            issns=[
                str(value).strip()
                for value in payload.get("issn", [])
                if isinstance(value, str)
            ]
            if isinstance(payload.get("issn"), list)
            else [],
            subjects=[
                str(value).strip()
                for value in subjects
                if isinstance(value, str) and str(value).strip()
            ],
            source_url=url,
        )
    finally:
        if owns_client:
            http.close()


LOCAL_ADAPTER_KEYS = frozenset({"manual", "csv"})
EXTERNAL_ADAPTER_KEYS = frozenset({"ccfddl", "openalex"})


def is_external_adapter_configured(adapter_key: str) -> bool:
    return adapter_key in EXTERNAL_ADAPTER_KEYS

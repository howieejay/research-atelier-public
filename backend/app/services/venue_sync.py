import asyncio
import logging
import os
import tempfile
from collections.abc import Callable
from contextlib import suppress
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from threading import Lock

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import (
    Conference,
    ConferenceEdition,
    Journal,
    JournalEvaluation,
    SpecialIssue,
    VenueSource,
    VenueUpdateLog,
)
from app.schemas.venue import SourceSyncResult, VenueSyncStatus
from app.services.ieee_catalog import IEEE_SOURCE, journal_issn_keys
from app.services.venue_adapters import (
    CCFDDL_URL,
    OPENALEX_SOURCES_URL,
    CcfddlEdition,
    CcfddlSeries,
    OpenAlexJournal,
    fetch_ccfddl,
    fetch_openalex_journals,
    is_external_adapter_configured,
)


logger = logging.getLogger("research_atelier.venue_sync")
LOCAL_OWNER = "local-user"
_SOURCE_LOCKS_GUARD = Lock()
_SOURCE_LOCKS: dict[str, Lock] = {}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _atomic_cache_write(directory: Path, filename: str, content: bytes) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{filename}.", dir=directory
    )
    temporary_path = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        temporary_path.replace(directory / filename)
    finally:
        if temporary_path.exists():
            temporary_path.unlink(missing_ok=True)


SOURCE_DEFAULTS = (
    {
        "source_key": "manual-entry",
        "name": "Manual entry",
        "source_type": "manual",
        "adapter_key": "manual",
        "enabled": True,
        "configured": True,
        "update_frequency": "manual",
        "interval_seconds": 0,
        "last_status": "available",
    },
    {
        "source_key": "csv-import",
        "name": "CSV import",
        "source_type": "file",
        "adapter_key": "csv",
        "enabled": True,
        "configured": True,
        "update_frequency": "manual",
        "interval_seconds": 0,
        "last_status": "available",
    },
    {
        "source_key": "ccfddl-conferences",
        "name": "CCFDDL",
        "source_type": "conferences",
        "adapter_key": "ccfddl",
        "base_url": CCFDDL_URL,
        "enabled": True,
        "configured": True,
        "update_frequency": "six_hours",
        "interval_seconds": 6 * 60 * 60,
        "last_status": "idle",
    },
    {
        "source_key": "openalex-journals",
        "name": "OpenAlex",
        "source_type": "journals",
        "adapter_key": "openalex",
        "base_url": OPENALEX_SOURCES_URL,
        "enabled": True,
        "configured": True,
        "update_frequency": "weekly",
        "interval_seconds": 7 * 24 * 60 * 60,
        "last_status": "idle",
    },
    {
        "source_key": "special-issues-publishers",
        "name": "Publisher Special Issues",
        "source_type": "special_issues",
        "adapter_key": "publisher-unverified",
        "enabled": False,
        "configured": False,
        "update_frequency": "daily",
        "interval_seconds": 24 * 60 * 60,
        "last_status": "not_configured",
        "last_error": "No verified public Special Issue endpoint is configured.",
    },
)


def ensure_venue_sources(db: Session) -> None:
    changed = False
    for values in SOURCE_DEFAULTS:
        source = db.scalar(
            select(VenueSource).where(VenueSource.source_key == values["source_key"])
        )
        if source is None:
            db.add(VenueSource(**values))
            changed = True
        elif source.adapter_key in {"manual", "csv"} and source.last_status == "idle":
            source.last_status = "available"
            changed = True
    if changed:
        db.commit()


def _choose_country(place: str | None) -> str | None:
    if not place or "," not in place:
        return None
    candidate = place.rsplit(",", 1)[-1].strip()
    return candidate if 2 <= len(candidate) <= 120 else None


def _choose_current_edition(
    editions: list[CcfddlEdition], now: datetime
) -> CcfddlEdition:
    candidate: tuple[datetime, CcfddlEdition] | None = None
    for edition in editions:
        for deadline in (
            edition.abstract_deadline_at,
            edition.paper_deadline_at,
            edition.rebuttal_deadline_at,
            edition.decision_deadline_at,
        ):
            if deadline and deadline >= now:
                if candidate is None or deadline < candidate[0]:
                    candidate = (deadline, edition)
    if candidate is not None:
        return candidate[1]
    return max(editions, key=lambda edition: edition.year)


def _next_wall_date(
    edition: CcfddlEdition, event_type: str, now: datetime
) -> date | None:
    candidates: list[tuple[datetime, date]] = []
    for round_data in edition.timeline:
        deadline = {
            "abstract": round_data.abstract_deadline_at,
            "paper": round_data.paper_deadline_at,
            "rebuttal": round_data.rebuttal_deadline_at,
            "decision": round_data.decision_deadline_at,
        }[event_type]
        wall_date = {
            "abstract": round_data.abstract_wall_date,
            "paper": round_data.paper_wall_date,
            "rebuttal": round_data.rebuttal_wall_date,
            "decision": round_data.decision_wall_date,
        }[event_type]
        if deadline and wall_date:
            candidates.append((deadline, wall_date))
    future = sorted(item for item in candidates if item[0] >= now)
    if future:
        return future[0][1]
    return max(candidates, key=lambda item: item[0])[1] if candidates else None


def _set_if_changed(
    record: object,
    field_name: str,
    value: object,
    *,
    overridden_fields: set[str],
) -> bool:
    if field_name in overridden_fields:
        return False
    if getattr(record, field_name) == value:
        return False
    setattr(record, field_name, value)
    return True


def sync_ccfddl_records(
    db: Session, series_items: list[CcfddlSeries], *, fetched_at: datetime | None = None
) -> tuple[int, int, int]:
    fetched = fetched_at or _utc_now()
    created = 0
    updated = 0
    skipped = 0
    for series in series_items:
        conference = db.scalar(
            select(Conference).where(
                Conference.external_id == series.external_id,
                Conference.external_source == "ccfddl",
            )
        )
        overridden = set(conference.user_edited_fields or []) if conference else set()
        current_edition = _choose_current_edition(series.editions, fetched)
        paper_deadline = _next_wall_date(current_edition, "paper", fetched)
        abstract_deadline = _next_wall_date(current_edition, "abstract", fetched)
        decision_deadline = _next_wall_date(current_edition, "decision", fetched)
        base_values: dict[str, object] = {
            "full_name": series.description,
            "short_name": series.title,
            "acronym": series.title,
            "description": series.description,
            "research_fields": [series.field_name] if series.field_name else [],
            "primary_field": series.field_name or None,
            "ccf_rank": series.ccf_rank,
            "core_rank": series.core_rank,
            "evaluation_other": {
                "ccf_field_code": series.field_code,
                "thcpl": series.thcpl_rank,
                "dblp": series.dblp,
                "source_format": "CCFDDL",
            },
            "official_website": current_edition.official_website,
            "location": current_edition.place,
            "country": _choose_country(current_edition.place),
            "abstract_deadline": abstract_deadline,
            "paper_deadline": paper_deadline,
            "notification_date": decision_deadline,
            "deadline_type": "paper",
            "source_name": "CCFDDL",
            "source_url": CCFDDL_URL,
            "fetched_at": fetched,
            "verified_at": fetched,
            "last_synced_at": fetched,
            "verification_status": "verified",
        }
        if conference is None:
            conference = Conference(
                owner_key=LOCAL_OWNER,
                external_id=series.external_id,
                external_source="ccfddl",
                is_managed=True,
                user_edited_fields=[],
                **base_values,
            )
            db.add(conference)
            db.flush()
            created += 1
        else:
            changed = False
            timestamp_fields = {"fetched_at", "verified_at", "last_synced_at"}
            for field_name, value in base_values.items():
                if field_name in timestamp_fields:
                    continue
                changed = (
                    _set_if_changed(
                        conference,
                        field_name,
                        value,
                        overridden_fields=overridden,
                    )
                    or changed
                )
            conference.fetched_at = fetched
            conference.verified_at = fetched
            conference.last_synced_at = fetched
            if changed:
                updated += 1
            else:
                skipped += 1

        existing_editions = {
            edition.external_id: edition
            for edition in db.scalars(
                select(ConferenceEdition).where(
                    ConferenceEdition.conference_id == conference.id
                )
            ).all()
        }
        for edition_data in series.editions:
            timeline_json = [
                {
                    **round_data.raw,
                    "abstract_deadline_at": (
                        round_data.abstract_deadline_at.isoformat()
                        if round_data.abstract_deadline_at
                        else None
                    ),
                    "paper_deadline_at": (
                        round_data.paper_deadline_at.isoformat()
                        if round_data.paper_deadline_at
                        else None
                    ),
                    "rebuttal_deadline_at": (
                        round_data.rebuttal_deadline_at.isoformat()
                        if round_data.rebuttal_deadline_at
                        else None
                    ),
                    "decision_deadline_at": (
                        round_data.decision_deadline_at.isoformat()
                        if round_data.decision_deadline_at
                        else None
                    ),
                }
                for round_data in edition_data.timeline
            ]
            values = {
                "year": edition_data.year,
                "official_website": edition_data.official_website,
                "conference_date_text": edition_data.conference_date_text,
                "place": edition_data.place,
                "timezone_name": edition_data.timezone_name,
                "abstract_deadline_at": edition_data.abstract_deadline_at,
                "paper_deadline_at": edition_data.paper_deadline_at,
                "rebuttal_deadline_at": edition_data.rebuttal_deadline_at,
                "decision_deadline_at": edition_data.decision_deadline_at,
                "timeline": timeline_json,
                "source_url": CCFDDL_URL,
                "fetched_at": fetched,
                "verification_status": "verified",
            }
            stored_edition = existing_editions.get(edition_data.external_id)
            if stored_edition is None:
                db.add(
                    ConferenceEdition(
                        conference_id=conference.id,
                        external_id=edition_data.external_id,
                        **values,
                    )
                )
            else:
                for field_name, value in values.items():
                    setattr(stored_edition, field_name, value)
    db.flush()
    return created, updated, skipped


def sync_openalex_records(
    db: Session, journals: list[OpenAlexJournal], *, fetched_at: datetime | None = None
) -> tuple[int, int, int]:
    fetched = fetched_at or _utc_now()
    created = 0
    updated = 0
    skipped = 0
    ieee_titles = set()
    ieee_issns = set()
    for name, issn, eissn in db.execute(
        select(Journal.journal_name, Journal.issn, Journal.eissn).where(Journal.external_source == IEEE_SOURCE)
    ):
        ieee_titles.add(name.strip().casefold())
        ieee_issns.update(journal_issn_keys(issn, eissn))
    for journal_data in journals:
        journal = db.scalar(
            select(Journal).where(
                Journal.external_id == journal_data.external_id,
                Journal.external_source == "openalex",
            )
        )
        if journal is None and (
            journal_data.display_name.strip().casefold() in ieee_titles
            or bool(ieee_issns & journal_issn_keys(journal_data.issn_l, *journal_data.issns))
        ):
            skipped += 1
            continue
        overridden = set(journal.user_edited_fields or []) if journal else set()
        secondary_issn = next(
            (
                value
                for value in journal_data.issns
                if value != journal_data.issn_l
            ),
            None,
        )
        indexing = []
        if journal_data.is_indexed_in_scopus:
            indexing.append("Scopus")
        if journal_data.is_in_doaj:
            indexing.append("DOAJ")
        values: dict[str, object] = {
            "journal_name": journal_data.display_name,
            "abbreviation": journal_data.abbreviation,
            "issn": journal_data.issn_l,
            "eissn": secondary_issn,
            "publisher": journal_data.publisher,
            "research_fields": journal_data.fields,
            "primary_field": journal_data.fields[0] if journal_data.fields else None,
            "official_website": journal_data.homepage_url,
            "description": "",
            "indexing": indexing,
            "evaluation_other": {
                "openalex_id": journal_data.external_id,
                "works_count": journal_data.works_count,
                "h_index": journal_data.h_index,
                "topics": journal_data.topics,
                "issns": journal_data.issns,
                "openalex_updated_date": journal_data.updated_date,
                "quartiles_available": False,
            },
            "evaluation_year": None,
            "submission_policy": "metadata_only",
            "works_count": journal_data.works_count,
            "h_index": journal_data.h_index,
            "source_name": "OpenAlex",
            "source_url": journal_data.source_url,
            "fetched_at": fetched,
            "verified_at": fetched,
            "last_synced_at": fetched,
            "verification_status": "pending",
        }
        if journal is None:
            journal = Journal(
                owner_key=LOCAL_OWNER,
                external_id=journal_data.external_id,
                external_source="openalex",
                is_managed=True,
                user_edited_fields=[],
                **values,
            )
            db.add(journal)
            created += 1
        else:
            changed = False
            timestamp_fields = {"fetched_at", "verified_at", "last_synced_at"}
            for field_name, value in values.items():
                if field_name in timestamp_fields:
                    continue
                changed = (
                    _set_if_changed(
                        journal,
                        field_name,
                        value,
                        overridden_fields=overridden,
                    )
                    or changed
                )
            journal.fetched_at = fetched
            journal.verified_at = fetched
            journal.last_synced_at = fetched
            if changed:
                updated += 1
            else:
                skipped += 1
        db.flush()
        for ranking_system, indexed in (
            ("scopus", journal_data.is_indexed_in_scopus),
            ("doaj", journal_data.is_in_doaj),
        ):
            external_id = f"openalex:{journal.external_id}:{ranking_system}"
            evaluation = db.scalar(
                select(JournalEvaluation).where(
                    JournalEvaluation.external_id == external_id
                )
            )
            overrides = (
                set(evaluation.user_edited_fields or []) if evaluation else set()
            )
            evaluation_values = {
                "ranking_system": ranking_system,
                "ranking_category": "indexed" if indexed else "not_indexed",
                "ranking_year": None,
                "subject_category": None,
                "source_name": "OpenAlex",
                "source_url": journal_data.source_url,
                "verified_at": fetched,
                "confidence": 1.0,
                "verification_status": "pending",
                "notes": "Current inclusion flag reported by OpenAlex.",
                "is_managed": True,
            }
            if evaluation is None:
                db.add(
                    JournalEvaluation(
                        journal_id=journal.id,
                        external_id=external_id,
                        user_edited_fields=[],
                        **evaluation_values,
                    )
                )
            else:
                for field_name, value in evaluation_values.items():
                    _set_if_changed(
                        evaluation,
                        field_name,
                        value,
                        overridden_fields=overrides,
                    )
    db.flush()
    return created, updated, skipped


class VenueSyncService:
    def __init__(
        self,
        *,
        session_factory: Callable[[], Session] = SessionLocal,
        cache_directory: Path | None = None,
        ccfddl_fetcher: Callable[[], tuple[list[CcfddlSeries], bytes]] | None = None,
        openalex_fetcher: Callable[[], tuple[list[OpenAlexJournal], bytes]] | None = None,
    ) -> None:
        self._session_factory = session_factory
        self._cache_directory = cache_directory or settings.venue_cache_directory
        self._ccfddl_fetcher = ccfddl_fetcher or (
            lambda: fetch_ccfddl(
                timeout_seconds=settings.venue_http_timeout_seconds
            )
        )
        self._openalex_fetcher = openalex_fetcher or (
            lambda: fetch_openalex_journals(
                limit=settings.venue_openalex_bootstrap_limit,
                timeout_seconds=settings.venue_http_timeout_seconds,
            )
        )
        self._running_sources: set[str] = set()

    def _lock_for(self, source_key: str) -> Lock:
        with _SOURCE_LOCKS_GUARD:
            return _SOURCE_LOCKS.setdefault(source_key, Lock())

    def _source_by_key(self, db: Session, source_key: str) -> VenueSource | None:
        ensure_venue_sources(db)
        return db.scalar(
            select(VenueSource).where(VenueSource.source_key == source_key)
        )

    def _mark_running(self, source_key: str, trigger: str) -> None:
        with self._session_factory() as db:
            source = self._source_by_key(db, source_key)
            if source is None:
                return
            source.last_status = "running"
            source.last_attempt_at = _utc_now()
            source.last_error = None
            db.commit()

    def _mark_success(
        self,
        source_key: str,
        *,
        trigger: str,
        started_at: datetime,
        created: int,
        updated: int,
        skipped: int,
        item_count: int,
    ) -> None:
        finished = _utc_now()
        with self._session_factory() as db:
            source = self._source_by_key(db, source_key)
            if source is None:
                return
            source.last_status = "completed"
            source.last_success_at = finished
            source.last_attempt_at = finished
            source.consecutive_failures = 0
            source.last_item_count = item_count
            source.next_run_at = finished + timedelta(
                seconds=max(source.interval_seconds, 60)
            )
            db.add(
                VenueUpdateLog(
                    source_id=source.id,
                    source_name=source.name,
                    trigger=trigger,
                    started_at=started_at,
                    finished_at=finished,
                    created_count=created,
                    updated_count=updated,
                    skipped_count=skipped,
                    discovered_count=created,
                    changed_count=updated,
                    failed_count=0,
                    status="completed",
                )
            )
            db.commit()

    def _mark_failure(
        self,
        source_key: str,
        *,
        trigger: str,
        started_at: datetime,
        error: Exception,
    ) -> None:
        finished = _utc_now()
        with self._session_factory() as db:
            source = self._source_by_key(db, source_key)
            if source is None:
                return
            source.consecutive_failures += 1
            backoff = min(
                max(source.interval_seconds, 900),
                900 * (2 ** min(source.consecutive_failures - 1, 6)),
            )
            source.last_status = "failed"
            source.last_attempt_at = finished
            source.last_error = str(error)[:2000]
            source.next_run_at = finished + timedelta(seconds=backoff)
            db.add(
                VenueUpdateLog(
                    source_id=source.id,
                    source_name=source.name,
                    trigger=trigger,
                    started_at=started_at,
                    finished_at=finished,
                    status="failed",
                    failed_count=1,
                    error_message=str(error)[:2000],
                )
            )
            db.commit()

    def refresh_source(
        self, source_key: str, *, trigger: str = "manual"
    ) -> SourceSyncResult:
        lock = self._lock_for(source_key)
        if not lock.acquire(blocking=False):
            return SourceSyncResult(
                source_key=source_key,
                source_name=source_key,
                status="skipped",
                skipped=1,
                message="A refresh is already running.",
            )
        try:
            with self._session_factory() as db:
                source = self._source_by_key(db, source_key)
                if source is None:
                    return SourceSyncResult(
                        source_key=source_key,
                        source_name=source_key,
                        status="not_configured",
                        message="Source not found.",
                    )
                source_name = source.name
                if (
                    not source.configured
                    or not source.enabled
                    or not is_external_adapter_configured(source.adapter_key)
                ):
                    return SourceSyncResult(
                        source_key=source_key,
                        source_name=source_name,
                        status="not_configured",
                        message=source.last_error
                        or "No verified adapter is configured.",
                    )
                adapter_key = source.adapter_key

            self._mark_running(source_key, trigger)
            started_at = _utc_now()
            try:
                if adapter_key == "ccfddl":
                    series, content = self._ccfddl_fetcher()
                    _atomic_cache_write(
                        self._cache_directory, "ccfddl-allconf.yml", content
                    )
                    with self._session_factory() as db:
                        created, updated, skipped = sync_ccfddl_records(
                            db, series, fetched_at=started_at
                        )
                        db.commit()
                    item_count = len(series)
                elif adapter_key == "openalex":
                    journals, content = self._openalex_fetcher()
                    _atomic_cache_write(
                        self._cache_directory, "openalex-journals.json", content
                    )
                    with self._session_factory() as db:
                        created, updated, skipped = sync_openalex_records(
                            db, journals, fetched_at=started_at
                        )
                        db.commit()
                    item_count = len(journals)
                else:
                    raise ValueError(f"Unsupported adapter: {adapter_key}")
            except Exception as exc:
                logger.warning(
                    "Venue source refresh failed source=%s trigger=%s",
                    source_key,
                    trigger,
                    exc_info=exc,
                )
                self._mark_failure(
                    source_key,
                    trigger=trigger,
                    started_at=started_at,
                    error=exc,
                )
                return SourceSyncResult(
                    source_key=source_key,
                    source_name=source_name,
                    status="failed",
                    failed=1,
                    message=str(exc)[:2000],
                )

            self._mark_success(
                source_key,
                trigger=trigger,
                started_at=started_at,
                created=created,
                updated=updated,
                skipped=skipped,
                item_count=item_count,
            )
            return SourceSyncResult(
                source_key=source_key,
                source_name=source_name,
                status="completed",
                created=created,
                updated=updated,
                skipped=skipped,
                message=f"Synced {item_count} source records.",
            )
        finally:
            lock.release()

    def refresh_sources(
        self,
        source_keys: list[str] | None = None,
        *,
        trigger: str = "manual",
        due_only: bool = False,
    ) -> list[SourceSyncResult]:
        with self._session_factory() as db:
            ensure_venue_sources(db)
            statement = select(VenueSource).where(
                VenueSource.configured.is_(True),
                VenueSource.enabled.is_(True),
                VenueSource.adapter_key.not_in(["manual", "csv"]),
            )
            if source_keys:
                statement = statement.where(VenueSource.source_key.in_(source_keys))
            if due_only:
                now = _utc_now()
                statement = statement.where(
                    (VenueSource.next_run_at.is_(None))
                    | (VenueSource.next_run_at <= now)
                )
            keys = [
                source.source_key
                for source in db.scalars(statement.order_by(VenueSource.name)).all()
            ]
        return [
            self.refresh_source(source_key, trigger=trigger)
            for source_key in keys
        ]

    def sync_status(self) -> VenueSyncStatus:
        with self._session_factory() as db:
            ensure_venue_sources(db)
            sources = list(
                db.scalars(select(VenueSource).order_by(VenueSource.name)).all()
            )
            next_runs = [
                source.next_run_at
                for source in sources
                if source.next_run_at is not None
                and source.configured
                and source.enabled
            ]
            return VenueSyncStatus(
                sources=sources,
                running_source_keys=sorted(self._running_sources),
                conference_count=int(
                    db.scalar(
                        select(func.count(Conference.id)).where(
                            Conference.archived_at.is_(None)
                        )
                    )
                    or 0
                ),
                conference_edition_count=int(
                    db.scalar(select(func.count(ConferenceEdition.id))) or 0
                ),
                journal_count=int(
                    db.scalar(
                        select(func.count(Journal.id)).where(
                            Journal.archived_at.is_(None)
                        )
                    )
                    or 0
                ),
                special_issue_count=int(
                    db.scalar(
                        select(func.count(SpecialIssue.id)).where(
                            SpecialIssue.archived_at.is_(None)
                        )
                    )
                    or 0
                ),
                last_success_at=db.scalar(select(func.max(VenueSource.last_success_at))),
                next_run_at=min(next_runs) if next_runs else None,
            )


class VenueSyncScheduler:
    def __init__(self, service: VenueSyncService) -> None:
        self._service = service
        self._task: asyncio.Task | None = None

    def start(self) -> None:
        if self._task is None:
            self._task = asyncio.create_task(
                self._run(), name="research-atelier-venue-sync"
            )

    async def stop(self) -> None:
        if self._task is None:
            return
        self._task.cancel()
        with suppress(asyncio.CancelledError):
            await self._task
        self._task = None

    async def _run(self) -> None:
        await asyncio.sleep(max(settings.venue_sync_first_delay_seconds, 0))
        while True:
            try:
                await asyncio.to_thread(
                    self._service.refresh_sources,
                    trigger="scheduled",
                    due_only=True,
                )
            except Exception as exc:
                logger.warning("Scheduled venue sync failed", exc_info=exc)
            await asyncio.sleep(max(settings.venue_sync_poll_seconds, 15))


venue_sync_service = VenueSyncService()

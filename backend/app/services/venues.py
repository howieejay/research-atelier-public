import csv
import hashlib
import io
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, sessionmaker

from app.models import (
    Conference,
    ConferenceEdition,
    JournalEvaluation,
    JournalRankingSystem,
    Journal,
    Project,
    SpecialIssue,
    VenueProjectLink,
    VenueSource,
    VenueUpdateLog,
    VenueWatch,
)
from app.schemas.venue import (
    ConferenceCreate,
    ConferenceFacetsResponse,
    ConferenceResponse,
    ConferenceUpdate,
    CsvImportResponse,
    DeadlineItem,
    JournalCreate,
    JournalResponse,
    JournalEvaluationCreate,
    JournalEvaluationResponse,
    JournalEvaluationUpdate,
    JournalFacetsResponse,
    JournalRankingSystemCreate,
    JournalRankingSystemResponse,
    JournalUpdate,
    ProjectVenueItem,
    RefreshResponse,
    SourceSyncResult,
    SpecialIssueCreate,
    SpecialIssueResponse,
    SpecialIssueUpdate,
    VenueOverview,
    VenueSourceResponse,
    VenueSourceUpdate,
    VenueSyncStatus,
    VenueUpdateLogResponse,
    WatchCreate,
    WatchResponse,
    WatchUpdate,
)
from app.services.audit import log_operation
from app.services.venue_adapters import (
    CCFDDL_URL,
    fetch_crossref_journal,
    parse_ccfddl_instant,
)
from app.services.ieee_catalog import IEEE_PUBLISHER, IEEE_PUBLISHER_NAME
from app.services.venue_sync import VenueSyncService, ensure_venue_sources


LOCAL_OWNER = "local-user"
MAX_CSV_BYTES = 2 * 1024 * 1024
INITIAL_RANKING_SYSTEMS = (
    {
        "system_key": "sci",
        "display_name": "SCI",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 10,
    },
    {
        "system_key": "scie",
        "display_name": "SCIE",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 20,
    },
    {
        "system_key": "ssci",
        "display_name": "SSCI",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 30,
    },
    {
        "system_key": "ei",
        "display_name": "EI",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 40,
    },
    {
        "system_key": "jcr",
        "display_name": "JCR",
        "category": "quartile",
        "supports_year": True,
        "supports_subject": True,
        "source_name": "Clarivate JCR",
        "is_builtin": True,
        "sort_order": 50,
    },
    {
        "system_key": "cas",
        "display_name": "CAS",
        "category": "quartile",
        "supports_year": True,
        "supports_subject": True,
        "source_name": "Chinese Academy of Sciences",
        "is_builtin": True,
        "sort_order": 60,
    },
    {
        "system_key": "ccf",
        "display_name": "CCF",
        "category": "ranking",
        "supports_year": True,
        "supports_subject": True,
        "source_name": "China Computer Federation",
        "is_builtin": True,
        "sort_order": 70,
    },
    {
        "system_key": "pku-core",
        "display_name": "Peking University Core",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 80,
    },
    {
        "system_key": "cscd",
        "display_name": "CSCD",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 90,
    },
    {
        "system_key": "cssci",
        "display_name": "CSSCI",
        "category": "indexing",
        "supports_year": True,
        "supports_subject": True,
        "is_builtin": True,
        "sort_order": 100,
    },
    {
        "system_key": "scopus",
        "display_name": "Scopus",
        "category": "indexing",
        "supports_year": False,
        "supports_subject": False,
        "source_name": "OpenAlex",
        "is_builtin": True,
        "sort_order": 110,
    },
    {
        "system_key": "doaj",
        "display_name": "DOAJ",
        "category": "indexing",
        "supports_year": False,
        "supports_subject": False,
        "source_name": "OpenAlex",
        "is_builtin": True,
        "sort_order": 120,
    },
)
CAS_CATEGORIES = {
    f"{number}区": (f"{number}区", f"{chinese}区", number)
    for number, chinese in zip("1234", "一二三四")
}
STANDARD_RANKING_CATEGORIES = {
    "jcr": ("Q1", "Q2", "Q3", "Q4"),
    "cas": tuple(CAS_CATEGORIES),
    "ccf": ("A", "B", "C"),
    **{
        entry["system_key"]: ("indexed", "not_indexed")
        for entry in INITIAL_RANKING_SYSTEMS
        if entry["category"] == "indexing"
    },
}


def _venue_fields(db: Session, model: type[Conference] | type[Journal]) -> list[str]:
    rows = db.execute(
        select(model.primary_field, model.research_fields).where(_active(model))
    )
    return sorted({
        value
        for primary, secondary in rows
        for value in [primary, *(secondary or [])]
        if value
    }, key=str.casefold)


def _match_venue_field(model: type[Conference] | type[Journal], value: str):
    fields = func.json_each(model.research_fields).table_valued(
        "value", joins_implicitly=True
    )
    return or_(
        model.primary_field == value,
        select(1).select_from(fields).where(fields.c.value == value).exists(),
    )


def ensure_ranking_systems(db: Session) -> None:
    changed = False
    for values in INITIAL_RANKING_SYSTEMS:
        system = db.scalar(
            select(JournalRankingSystem).where(
                JournalRankingSystem.system_key == values["system_key"]
            )
        )
        if system is None:
            db.add(JournalRankingSystem(**values))
            changed = True
    if changed:
        db.commit()


def deadline_state(due_date: date | None, today: date | None = None) -> tuple[int | None, str]:
    if due_date is None:
        return None, "unconfirmed"
    days = (due_date - (today or date.today())).days
    if days < 0:
        return days, "expired"
    if days == 0:
        return 0, "today"
    if days <= 3:
        return days, "within_3_days"
    if days <= 7:
        return days, "within_7_days"
    if days <= 30:
        return days, "within_30_days"
    return days, "later"


def _watched_ids(db: Session, entity_type: str) -> set[str]:
    return set(
        db.scalars(
            select(VenueWatch.entity_id).where(
                VenueWatch.owner_key == LOCAL_OWNER,
                VenueWatch.entity_type == entity_type,
                VenueWatch.archived_at.is_(None),
            )
        ).all()
    )


def _conference_deadline(conference: Conference) -> date | None:
    return (
        conference.paper_deadline
        or conference.abstract_deadline
        or conference.supplementary_deadline
    )


def _edition_deadlines(
    editions: list[ConferenceEdition],
) -> list[tuple[datetime, str, str | None]]:
    deadlines: list[tuple[datetime, str, str | None]] = []
    for edition in editions:
        for event_type, value in (
            ("abstract", edition.abstract_deadline_at),
            ("paper", edition.paper_deadline_at),
            ("rebuttal", edition.rebuttal_deadline_at),
            ("decision", edition.decision_deadline_at),
        ):
            if value is not None:
                deadlines.append((value, event_type, edition.timezone_name))
    return sorted(deadlines, key=lambda item: item[0])


def _next_edition_deadline(
    editions: list[ConferenceEdition],
) -> tuple[datetime | None, str | None, str | None]:
    deadlines = _edition_deadlines(editions)
    future = [
        deadline
        for deadline in deadlines
        if deadline[0] >= datetime.now(timezone.utc)
        and deadline[1] in {"abstract", "paper"}
    ]
    if future:
        return future[0]
    submission_deadlines = [
        deadline for deadline in deadlines if deadline[1] in {"abstract", "paper"}
    ]
    return submission_deadlines[-1] if submission_deadlines else (None, None, None)


def _deadline_state_for_instant(
    due_at: datetime | None, today: date | None = None
) -> tuple[int | None, str]:
    if due_at is None:
        return None, "unconfirmed"
    local_due = due_at.astimezone().date()
    return deadline_state(local_due, today)


def conference_to_response(
    conference: Conference,
    watched_ids: set[str] | None = None,
    editions: list[ConferenceEdition] | None = None,
) -> ConferenceResponse:
    response = ConferenceResponse.model_validate(conference)
    edition_rows = editions or []
    next_deadline_at, next_deadline_kind, next_deadline_timezone = (
        _next_edition_deadline(edition_rows)
    )
    overrides = set(conference.user_edited_fields or [])
    if overrides.intersection({"abstract_deadline", "paper_deadline"}):
        next_deadline_at = None
        next_deadline_kind = None
        next_deadline_timezone = None
        days, state = deadline_state(_conference_deadline(conference))
    else:
        days, state = _deadline_state_for_instant(next_deadline_at)
        if next_deadline_at is None:
            days, state = deadline_state(_conference_deadline(conference))
    if edition_rows:
        current = (
            max(edition_rows, key=lambda item: item.year)
            if next_deadline_at is None
            else next(
                edition
                for edition in edition_rows
                if next_deadline_at
                in {
                    edition.abstract_deadline_at,
                    edition.paper_deadline_at,
                }
            )
        )
        response.current_edition_year = current.year
        response.conference_date_text = current.conference_date_text
        response.edition_years = sorted(
            {edition.year for edition in edition_rows}
        )
        response.edition_count = len(response.edition_years)
    response.is_watched = conference.id in (watched_ids or set())
    response.days_remaining = days
    response.deadline_state = state
    response.next_deadline_at = next_deadline_at
    response.next_deadline_kind = next_deadline_kind
    response.next_deadline_timezone = next_deadline_timezone
    return response


def journal_to_response(
    journal: Journal,
    *,
    watched_ids: set[str] | None = None,
    special_issue_count: int = 0,
    evaluations: list[JournalEvaluation] | None = None,
) -> JournalResponse:
    response = JournalResponse.model_validate(journal)
    response.is_watched = journal.id in (watched_ids or set())
    response.special_issue_count = special_issue_count
    response.evaluations = [
        JournalEvaluationResponse.model_validate(evaluation)
        for evaluation in sorted(
            evaluations or [],
            key=lambda item: (
                -(item.ranking_year or 0),
                item.ranking_system,
                item.ranking_category,
            ),
        )
    ]
    return response


def journal_evaluation_to_response(
    evaluation: JournalEvaluation,
) -> JournalEvaluationResponse:
    return JournalEvaluationResponse.model_validate(evaluation)


def _evaluations_by_journal(
    db: Session, journal_ids: list[str]
) -> dict[str, list[JournalEvaluation]]:
    if not journal_ids:
        return {}
    grouped: dict[str, list[JournalEvaluation]] = {}
    for evaluation in db.scalars(
        select(JournalEvaluation).where(
            JournalEvaluation.journal_id.in_(journal_ids),
            JournalEvaluation.archived_at.is_(None),
        )
    ).all():
        grouped.setdefault(evaluation.journal_id, []).append(evaluation)
    return grouped


def special_issue_to_response(
    issue: SpecialIssue,
    journal: Journal,
    watched_ids: set[str] | None = None,
) -> SpecialIssueResponse:
    response = SpecialIssueResponse.model_validate(issue)
    response.journal_name = journal.journal_name
    response.journal_abbreviation = journal.abbreviation
    days, state = deadline_state(issue.submission_deadline)
    response.is_watched = issue.id in (watched_ids or set())
    response.days_remaining = days
    response.deadline_state = state
    return response


def _active(model):
    return model.archived_at.is_(None)


def _editions_by_conference(
    db: Session, conference_ids: list[str]
) -> dict[str, list[ConferenceEdition]]:
    if not conference_ids:
        return {}
    grouped: dict[str, list[ConferenceEdition]] = {}
    for edition in db.scalars(
        select(ConferenceEdition).where(
            ConferenceEdition.conference_id.in_(conference_ids)
        )
    ).all():
        grouped.setdefault(edition.conference_id, []).append(edition)
    return grouped


def list_conferences(
    db: Session,
    *,
    query: str | None = None,
    research_field: str | None = None,
    ccf_rank: str | None = None,
    year: int | None = None,
    sort: str = "updated_at",
    order: str = "desc",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[ConferenceResponse], int]:
    filters = [_active(Conference)]
    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                Conference.full_name.ilike(term),
                Conference.short_name.ilike(term),
                Conference.acronym.ilike(term),
                Conference.description.ilike(term),
            )
        )
    if research_field:
        filters.append(_match_venue_field(Conference, research_field))
    if ccf_rank:
        filters.append(Conference.ccf_rank == ccf_rank)
    if year:
        filters.append(
            or_(
                select(ConferenceEdition.id)
                .where(
                    ConferenceEdition.conference_id == Conference.id,
                    ConferenceEdition.year == year,
                )
                .exists(),
                func.strftime("%Y", Conference.conference_start_date) == str(year),
            )
        )

    items = list(db.scalars(select(Conference).where(*filters)).all())
    watched_ids = _watched_ids(db, "conference")
    edition_map = _editions_by_conference(db, [item.id for item in items])

    if sort in {"deadline", "days"}:
        now = datetime.now(timezone.utc)

        def deadline_sort_key(item: Conference):
            next_deadline, _, _ = _next_edition_deadline(
                edition_map.get(item.id, [])
            )
            if next_deadline and next_deadline >= now:
                return (0, next_deadline.timestamp(), item.short_name.lower())
            manual_deadline = _conference_deadline(item)
            if manual_deadline and manual_deadline >= now.date():
                return (
                    0,
                    datetime.combine(
                        manual_deadline,
                        datetime.min.time(),
                        tzinfo=timezone.utc,
                    ).timestamp(),
                    item.short_name.lower(),
                )
            expired_at = next_deadline.timestamp() if next_deadline else 0
            return (1, -expired_at, item.short_name.lower())

        items.sort(
            key=deadline_sort_key,
            reverse=order == "desc",
        )
    else:
        items.sort(key=lambda item: item.updated_at, reverse=order == "desc")

    total = len(items)
    page_ids = {item.id for item in items[offset : offset + limit]}
    page_edition_map = {
        conference_id: editions
        for conference_id, editions in edition_map.items()
        if conference_id in page_ids
    }
    return [
        conference_to_response(
            item, watched_ids, page_edition_map.get(item.id, [])
        )
        for item in items[offset : offset + limit]
    ], total


def get_conference_facets(db: Session) -> ConferenceFacetsResponse:
    fields = _venue_fields(db, Conference)
    ranks = sorted(
        {
            value
            for value in db.scalars(
                select(Conference.ccf_rank).where(
                    Conference.archived_at.is_(None),
                    Conference.ccf_rank.is_not(None),
                )
            ).all()
            if value
        }
    )
    years = sorted(
        {
            int(value)
            for value in db.scalars(
                select(ConferenceEdition.year)
                .join(Conference, Conference.id == ConferenceEdition.conference_id)
                .where(Conference.archived_at.is_(None))
            ).all()
        }
        | {
            int(value)
            for value in db.scalars(
                select(func.strftime("%Y", Conference.conference_start_date))
                .where(
                    Conference.archived_at.is_(None),
                    Conference.conference_start_date.is_not(None),
                )
            ).all()
            if value
        },
        reverse=True,
    )
    return ConferenceFacetsResponse(
        research_fields=fields,
        ccf_ranks=ranks,
        years=years,
    )


def get_conference(db: Session, conference_id: str) -> Conference:
    conference = db.get(Conference, conference_id)
    if not conference or conference.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Conference not found", "code": "CONFERENCE_NOT_FOUND"},
        )
    return conference


def get_conference_response(db: Session, conference_id: str) -> ConferenceResponse:
    conference = get_conference(db, conference_id)
    editions = list(
        db.scalars(
            select(ConferenceEdition).where(
                ConferenceEdition.conference_id == conference.id
            )
        ).all()
    )
    return conference_to_response(
        conference, _watched_ids(db, "conference"), editions
    )


def create_conference(db: Session, payload: ConferenceCreate) -> ConferenceResponse:
    conference = Conference(**payload.model_dump())
    db.add(conference)
    db.flush()
    log_operation(
        db,
        action="venue.conference.create",
        entity_type="conference",
        entity_id=conference.id,
        summary=f"Created conference: {conference.short_name}",
    )
    db.commit()
    return get_conference_response(db, conference.id)


def update_conference(
    db: Session, conference_id: str, payload: ConferenceUpdate
) -> ConferenceResponse:
    conference = get_conference(db, conference_id)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(conference, field, value)
    if conference.is_managed and changes:
        conference.user_edited_fields = sorted(
            set(conference.user_edited_fields or []).union(changes)
        )
    log_operation(
        db,
        action="venue.conference.update",
        entity_type="conference",
        entity_id=conference.id,
        summary=f"Updated conference: {conference.short_name}",
    )
    db.commit()
    return get_conference_response(db, conference.id)


def archive_conference(db: Session, conference_id: str) -> None:
    conference = get_conference(db, conference_id)
    conference.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="venue.conference.archive",
        entity_type="conference",
        entity_id=conference.id,
        summary=f"Archived conference: {conference.short_name}",
    )
    db.commit()


def list_journals(
    db: Session,
    *,
    query: str | None = None,
    publisher: str | None = None,
    research_field: str | None = None,
    indexing: str | None = None,
    ranking_system: str | None = None,
    ranking_category: str | None = None,
    ranking_year: int | None = None,
    subject_category: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[JournalResponse], int]:
    filters = [_active(Journal)]
    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                Journal.journal_name.ilike(term),
                Journal.abbreviation.ilike(term),
                Journal.issn.ilike(term),
                Journal.eissn.ilike(term),
            )
        )
    if publisher:
        normalized_publisher = func.lower(Journal.publisher)
        filters.append(
            or_(
                normalized_publisher == IEEE_PUBLISHER.lower(),
                normalized_publisher.startswith("ieee "),
                normalized_publisher.startswith(IEEE_PUBLISHER_NAME),
            )
            if publisher == IEEE_PUBLISHER
            else Journal.publisher == publisher
        )
    if research_field:
        filters.append(_match_venue_field(Journal, research_field))
    if indexing:
        filters.append(Journal.indexing.contains(indexing))
    if any((ranking_system, ranking_category, ranking_year, subject_category)):
        evaluation_filters = [
            JournalEvaluation.journal_id == Journal.id,
            JournalEvaluation.archived_at.is_(None),
        ]
        if ranking_system:
            evaluation_filters.append(
                JournalEvaluation.ranking_system == ranking_system
            )
        if ranking_category:
            categories = (
                CAS_CATEGORIES.get(ranking_category, (ranking_category,))
                if ranking_system == "cas"
                else (ranking_category,)
            )
            evaluation_filters.append(JournalEvaluation.ranking_category.in_(categories))
        if ranking_year:
            evaluation_filters.append(
                JournalEvaluation.ranking_year == ranking_year
            )
        if subject_category:
            evaluation_filters.append(
                JournalEvaluation.subject_category.ilike(
                    f"%{subject_category.strip()}%"
                )
            )
        filters.append(select(JournalEvaluation.id).where(*evaluation_filters).exists())

    total = db.scalar(select(func.count(Journal.id)).where(*filters)) or 0
    journals = list(
        db.scalars(
            select(Journal)
            .where(*filters)
            .order_by(Journal.updated_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    watched_ids = _watched_ids(db, "journal")
    evaluation_map = _evaluations_by_journal(
        db, [journal.id for journal in journals]
    )
    counts = {
        journal_id: count
        for journal_id, count in db.execute(
            select(SpecialIssue.journal_id, func.count(SpecialIssue.id))
            .where(SpecialIssue.archived_at.is_(None))
            .group_by(SpecialIssue.journal_id)
        ).all()
    }
    return [
        journal_to_response(
            journal,
            watched_ids=watched_ids,
            special_issue_count=int(counts.get(journal.id, 0)),
            evaluations=evaluation_map.get(journal.id, []),
        )
        for journal in journals
    ], int(total)


def get_journal_facets(db: Session) -> JournalFacetsResponse:
    ensure_ranking_systems(db)
    publishers = sorted(
        {
            value
            for value in db.scalars(
                select(Journal.publisher).where(
                    Journal.archived_at.is_(None),
                    Journal.publisher.is_not(None),
                )
            ).all()
            if value
        }
    )
    fields = _venue_fields(db, Journal)
    ranking_systems = sorted(
        {
            system.system_key
            for system in db.scalars(select(JournalRankingSystem)).all()
        }
        | {
            value
            for value in db.scalars(
                select(JournalEvaluation.ranking_system)
                .join(Journal, Journal.id == JournalEvaluation.journal_id)
                .where(
                    JournalEvaluation.archived_at.is_(None),
                    Journal.archived_at.is_(None),
                )
            ).all()
            if value
        }
    )
    categories_by_system = {
        key: set(categories) for key, categories in STANDARD_RANKING_CATEGORIES.items()
    }
    for system, category in db.execute(
        select(JournalEvaluation.ranking_system, JournalEvaluation.ranking_category)
        .join(Journal, Journal.id == JournalEvaluation.journal_id)
        .where(JournalEvaluation.archived_at.is_(None), Journal.archived_at.is_(None))
        .distinct()
    ):
        if system != "cas" and category:
            categories_by_system.setdefault(system, set()).add(category)
    ranking_categories = sorted(set().union(*categories_by_system.values()))
    ranking_years = sorted(
        {
            int(value)
            for value in db.scalars(
                select(JournalEvaluation.ranking_year)
                .join(Journal, Journal.id == JournalEvaluation.journal_id)
                .where(
                    JournalEvaluation.archived_at.is_(None),
                    JournalEvaluation.ranking_year.is_not(None),
                    Journal.archived_at.is_(None),
                )
            ).all()
        },
        reverse=True,
    )
    return JournalFacetsResponse(
        publishers=publishers,
        research_fields=fields,
        ranking_systems=ranking_systems,
        ranking_categories=ranking_categories,
        ranking_categories_by_system={
            key: sorted(categories) for key, categories in categories_by_system.items()
        },
        ranking_years=ranking_years,
    )


def get_journal(db: Session, journal_id: str) -> Journal:
    journal = db.get(Journal, journal_id)
    if not journal or journal.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Journal not found", "code": "JOURNAL_NOT_FOUND"},
        )
    return journal


def get_journal_response(db: Session, journal_id: str) -> JournalResponse:
    journal = get_journal(db, journal_id)
    count = db.scalar(
        select(func.count(SpecialIssue.id)).where(
            SpecialIssue.journal_id == journal.id,
            SpecialIssue.archived_at.is_(None),
        )
    ) or 0
    return journal_to_response(
        journal,
        watched_ids=_watched_ids(db, "journal"),
        special_issue_count=int(count),
        evaluations=_evaluations_by_journal(db, [journal.id]).get(journal.id, []),
    )


def create_journal(db: Session, payload: JournalCreate) -> JournalResponse:
    journal = Journal(**payload.model_dump())
    db.add(journal)
    db.flush()
    _sync_legacy_journal_rankings(db, journal)
    log_operation(
        db,
        action="venue.journal.create",
        entity_type="journal",
        entity_id=journal.id,
        summary=f"Created journal: {journal.journal_name}",
    )
    db.commit()
    return get_journal_response(db, journal.id)


def update_journal(
    db: Session, journal_id: str, payload: JournalUpdate
) -> JournalResponse:
    journal = get_journal(db, journal_id)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(journal, field, value)
    if journal.is_managed and changes:
        journal.user_edited_fields = sorted(
            set(journal.user_edited_fields or []).union(changes)
        )
    _sync_legacy_journal_rankings(db, journal)
    log_operation(
        db,
        action="venue.journal.update",
        entity_type="journal",
        entity_id=journal.id,
        summary=f"Updated journal: {journal.journal_name}",
    )
    db.commit()
    return get_journal_response(db, journal.id)


def _sync_legacy_journal_rankings(
    db: Session, journal: Journal
) -> None:
    system_aliases = {
        "SCI": "sci",
        "SCIE": "scie",
        "SSCI": "ssci",
        "EI": "ei",
        "CCF": "ccf",
        "北大核心": "pku-core",
        "PKU CORE": "pku-core",
        "CSCD": "cscd",
        "CSSCI": "cssci",
        "SCOPUS": "scopus",
        "DOAJ": "doaj",
    }
    evaluation_items: list[tuple[str, str]] = []
    if journal.jcr_quartile:
        evaluation_items.append(("jcr", journal.jcr_quartile))
    if journal.cas_quartile:
        evaluation_items.append(("cas", journal.cas_quartile))
    for indexing_value in journal.indexing or []:
        normalized = str(indexing_value).strip()
        system_key = system_aliases.get(normalized.upper(), normalized.lower().replace(" ", "-"))
        if system_key:
            evaluation_items.append((system_key, "indexed"))
    for system_key, category in evaluation_items:
        _ensure_custom_ranking_system(db, system_key)
        external_id = (
            f"legacy:{journal.id}:{system_key}:"
            f"{journal.evaluation_year or 'current'}:{category}"
        )
        evaluation = db.scalar(
            select(JournalEvaluation).where(
                JournalEvaluation.external_id == external_id
            )
        )
        values = {
            "journal_id": journal.id,
            "external_id": external_id,
            "ranking_system": system_key,
            "ranking_category": category,
            "ranking_year": journal.evaluation_year,
            "subject_category": journal.primary_field,
            "source_name": journal.source_name,
            "source_url": journal.source_url,
            "verified_at": journal.verified_at,
            "confidence": None,
            "verification_status": journal.verification_status,
            "notes": "Migrated from legacy journal fields.",
            "is_managed": False,
        }
        if evaluation is None:
            db.add(
                JournalEvaluation(
                    user_edited_fields=[],
                    **values,
                )
            )
        else:
            for field, value in values.items():
                setattr(evaluation, field, value)


def archive_journal(db: Session, journal_id: str) -> None:
    journal = get_journal(db, journal_id)
    journal.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="venue.journal.archive",
        entity_type="journal",
        entity_id=journal.id,
        summary=f"Archived journal: {journal.journal_name}",
    )
    db.commit()


def enrich_journal_with_crossref(
    db: Session, journal_id: str
) -> JournalResponse:
    journal = get_journal(db, journal_id)
    if not journal.issn:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Journal must have an ISSN before Crossref enrichment",
                "code": "JOURNAL_ISSN_REQUIRED",
            },
        )
    metadata = fetch_crossref_journal(journal.issn)
    user_edited = set(journal.user_edited_fields or [])
    if not user_edited.intersection({"publisher"}) and not journal.publisher:
        journal.publisher = metadata.publisher
    if not user_edited.intersection({"issn"}) and not journal.issn and metadata.issns:
        journal.issn = metadata.issns[0]
    if not user_edited.intersection({"eissn"}) and not journal.eissn:
        journal.eissn = next(
            (value for value in metadata.issns if value != journal.issn),
            None,
        )
    if not user_edited.intersection({"research_fields"}) and not journal.research_fields:
        journal.research_fields = metadata.subjects
        journal.primary_field = metadata.subjects[0] if metadata.subjects else None
    evaluation_other = dict(journal.evaluation_other or {})
    evaluation_other["crossref_enrichment"] = {
        "source_url": metadata.source_url,
        "issns": metadata.issns,
        "subjects": metadata.subjects,
        "publisher": metadata.publisher,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
    journal.evaluation_other = evaluation_other
    log_operation(
        db,
        action="venue.journal.crossref_enrich",
        entity_type="journal",
        entity_id=journal.id,
        summary=f"Enriched journal metadata from Crossref: {journal.journal_name}",
    )
    db.commit()
    return get_journal_response(db, journal.id)


def list_ranking_systems(db: Session) -> list[JournalRankingSystemResponse]:
    ensure_ranking_systems(db)
    return [
        JournalRankingSystemResponse.model_validate(system)
        for system in db.scalars(
            select(JournalRankingSystem).order_by(
                JournalRankingSystem.sort_order,
                JournalRankingSystem.display_name,
            )
        ).all()
    ]


def create_ranking_system(
    db: Session, payload: JournalRankingSystemCreate
) -> JournalRankingSystemResponse:
    ensure_ranking_systems(db)
    existing = db.scalar(
        select(JournalRankingSystem).where(
            JournalRankingSystem.system_key == payload.system_key
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Ranking system already exists",
                "code": "RANKING_SYSTEM_EXISTS",
            },
        )
    system = JournalRankingSystem(**payload.model_dump(), is_builtin=False)
    db.add(system)
    db.commit()
    db.refresh(system)
    return JournalRankingSystemResponse.model_validate(system)


def _ensure_custom_ranking_system(db: Session, system_key: str) -> None:
    ensure_ranking_systems(db)
    existing = db.scalar(
        select(JournalRankingSystem).where(
            JournalRankingSystem.system_key == system_key
        )
    )
    if existing:
        return
    db.add(
        JournalRankingSystem(
            system_key=system_key,
            display_name=system_key.replace("-", " ").replace("_", " ").title(),
            category="custom",
            description="Custom evaluation system",
            supports_year=True,
            supports_subject=True,
            source_name="Manual entry",
            is_builtin=False,
            sort_order=500,
        )
    )
    db.flush()


def list_journal_evaluations(
    db: Session, journal_id: str
) -> list[JournalEvaluationResponse]:
    get_journal(db, journal_id)
    return [
        journal_evaluation_to_response(evaluation)
        for evaluation in db.scalars(
            select(JournalEvaluation)
            .where(
                JournalEvaluation.journal_id == journal_id,
                JournalEvaluation.archived_at.is_(None),
            )
            .order_by(
                JournalEvaluation.ranking_year.desc(),
                JournalEvaluation.ranking_system,
            )
        ).all()
    ]


def create_journal_evaluation(
    db: Session, journal_id: str, payload: JournalEvaluationCreate
) -> JournalEvaluationResponse:
    get_journal(db, journal_id)
    _ensure_custom_ranking_system(db, payload.ranking_system)
    evaluation = JournalEvaluation(
        journal_id=journal_id,
        is_managed=False,
        user_edited_fields=[],
        **payload.model_dump(),
    )
    db.add(evaluation)
    db.flush()
    log_operation(
        db,
        action="venue.journal.evaluation.create",
        entity_type="journal_evaluation",
        entity_id=evaluation.id,
        summary=(
            f"Added {evaluation.ranking_system} evaluation "
            f"{evaluation.ranking_category} to journal"
        ),
    )
    db.commit()
    return journal_evaluation_to_response(evaluation)


def _get_journal_evaluation(
    db: Session, evaluation_id: str
) -> JournalEvaluation:
    evaluation = db.get(JournalEvaluation, evaluation_id)
    if not evaluation or evaluation.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Journal evaluation not found",
                "code": "JOURNAL_EVALUATION_NOT_FOUND",
            },
        )
    return evaluation


def update_journal_evaluation(
    db: Session, evaluation_id: str, payload: JournalEvaluationUpdate
) -> JournalEvaluationResponse:
    evaluation = _get_journal_evaluation(db, evaluation_id)
    changes = payload.model_dump(exclude_unset=True)
    if "ranking_system" in changes and changes["ranking_system"]:
        _ensure_custom_ranking_system(db, changes["ranking_system"])
    for field, value in changes.items():
        setattr(evaluation, field, value)
    if evaluation.is_managed and changes:
        evaluation.user_edited_fields = sorted(
            set(evaluation.user_edited_fields or []).union(changes)
        )
    db.commit()
    return journal_evaluation_to_response(evaluation)


def archive_journal_evaluation(db: Session, evaluation_id: str) -> None:
    evaluation = _get_journal_evaluation(db, evaluation_id)
    evaluation.archived_at = datetime.now(timezone.utc)
    db.commit()


def list_special_issues(
    db: Session,
    *,
    query: str | None = None,
    journal_id: str | None = None,
    status_filter: str | None = None,
    publisher: str | None = None,
    research_field: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[SpecialIssueResponse], int]:
    filters = [SpecialIssue.archived_at.is_(None), Journal.archived_at.is_(None)]
    if query:
        term = f"%{query.strip()}%"
        filters.append(
            or_(
                SpecialIssue.special_issue_name.ilike(term),
                SpecialIssue.description.ilike(term),
            )
        )
    if journal_id:
        filters.append(SpecialIssue.journal_id == journal_id)
    if status_filter and status_filter != "all":
        filters.append(SpecialIssue.submission_status == status_filter)
    if publisher:
        filters.append(SpecialIssue.publisher == publisher)
    if research_field:
        filters.append(SpecialIssue.research_fields.contains(research_field))

    rows = db.execute(
        select(SpecialIssue, Journal)
        .join(Journal, Journal.id == SpecialIssue.journal_id)
        .where(*filters)
        .order_by(SpecialIssue.submission_deadline.is_(None), SpecialIssue.submission_deadline)
        .limit(limit)
        .offset(offset)
    ).all()
    total = db.scalar(
        select(func.count(SpecialIssue.id))
        .join(Journal, Journal.id == SpecialIssue.journal_id)
        .where(*filters)
    ) or 0
    watched_ids = _watched_ids(db, "special_issue")
    return [
        special_issue_to_response(issue, journal, watched_ids)
        for issue, journal in rows
    ], int(total)


def get_special_issue(db: Session, issue_id: str) -> tuple[SpecialIssue, Journal]:
    row = db.execute(
        select(SpecialIssue, Journal)
        .join(Journal, Journal.id == SpecialIssue.journal_id)
        .where(
            SpecialIssue.id == issue_id,
            SpecialIssue.archived_at.is_(None),
            Journal.archived_at.is_(None),
        )
    ).one_or_none()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Special issue not found",
                "code": "SPECIAL_ISSUE_NOT_FOUND",
            },
        )
    return row


def get_special_issue_response(
    db: Session, issue_id: str
) -> SpecialIssueResponse:
    issue, journal = get_special_issue(db, issue_id)
    return special_issue_to_response(
        issue, journal, _watched_ids(db, "special_issue")
    )


def create_special_issue(
    db: Session, payload: SpecialIssueCreate
) -> SpecialIssueResponse:
    get_journal(db, payload.journal_id)
    issue = SpecialIssue(
        **payload.model_dump(exclude={"discovered_at", "last_checked_at"}),
        discovered_at=payload.discovered_at or datetime.now(timezone.utc),
        last_checked_at=payload.last_checked_at or datetime.now(timezone.utc),
    )
    db.add(issue)
    db.flush()
    log_operation(
        db,
        action="venue.special_issue.create",
        entity_type="special_issue",
        entity_id=issue.id,
        summary=f"Created special issue: {issue.special_issue_name}",
    )
    db.commit()
    return get_special_issue_response(db, issue.id)


def update_special_issue(
    db: Session, issue_id: str, payload: SpecialIssueUpdate
) -> SpecialIssueResponse:
    issue, _journal = get_special_issue(db, issue_id)
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("journal_id"):
        get_journal(db, changes["journal_id"])
    for field, value in changes.items():
        setattr(issue, field, value)
    issue.last_checked_at = datetime.now(timezone.utc)
    if issue.is_managed and changes:
        issue.user_edited_fields = sorted(
            set(issue.user_edited_fields or []).union(changes)
        )
    log_operation(
        db,
        action="venue.special_issue.update",
        entity_type="special_issue",
        entity_id=issue.id,
        summary=f"Updated special issue: {issue.special_issue_name}",
    )
    db.commit()
    return get_special_issue_response(db, issue.id)


def archive_special_issue(db: Session, issue_id: str) -> None:
    issue, _journal = get_special_issue(db, issue_id)
    issue.archived_at = datetime.now(timezone.utc)
    log_operation(
        db,
        action="venue.special_issue.archive",
        entity_type="special_issue",
        entity_id=issue.id,
        summary=f"Archived special issue: {issue.special_issue_name}",
    )
    db.commit()


def _deadline_item(
    *,
    entity_type: str,
    entity_id: str,
    title: str,
    subtitle: str,
    event_type: str,
    due_date: date,
    due_at: datetime | None,
    timezone_name: str | None,
    source_url: str | None,
    verification_status: str,
) -> DeadlineItem:
    days, state = (
        _deadline_state_for_instant(due_at)
        if due_at is not None
        else deadline_state(due_date)
    )
    return DeadlineItem(
        id=f"{entity_type}:{entity_id}:{event_type}:{due_date.isoformat()}",
        entity_type=entity_type,
        entity_id=entity_id,
        title=title,
        subtitle=subtitle,
        event_type=event_type,
        due_date=due_date,
        due_at=due_at,
        timezone_name=timezone_name,
        source_url=source_url,
        verification_status=verification_status,
        days_remaining=days if days is not None else 0,
        deadline_state=state,
    )


def list_deadlines(
    db: Session,
    *,
    start: date | None = None,
    end: date | None = None,
    include_expired: bool = False,
) -> list[DeadlineItem]:
    effective_start = start or date.today() - timedelta(days=365)
    effective_end = end or date.today() + timedelta(days=365)
    if effective_end < effective_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "End date must follow start date", "code": "DATE_RANGE_INVALID"},
        )

    conferences = list(
        db.scalars(select(Conference).where(Conference.archived_at.is_(None))).all()
    )
    edition_map = _editions_by_conference(db, [item.id for item in conferences])
    issues = db.execute(
        select(SpecialIssue, Journal)
        .join(Journal, Journal.id == SpecialIssue.journal_id)
        .where(
            SpecialIssue.archived_at.is_(None),
            Journal.archived_at.is_(None),
        )
    ).all()

    items: list[DeadlineItem] = []
    event_fields = (
        ("abstract", "abstract_deadline"),
        ("paper", "paper_deadline"),
        ("supplementary", "supplementary_deadline"),
        ("notification", "notification_date"),
        ("camera_ready", "camera_ready_date"),
    )
    for conference in conferences:
        editions = edition_map.get(conference.id, [])
        if editions:
            overrides = set(conference.user_edited_fields or [])
            if overrides.intersection({"abstract_deadline", "paper_deadline"}):
                editions = []
            else:
                for edition in editions:
                    for event_type, field_name in (
                        ("abstract", "abstract_deadline"),
                        ("paper", "deadline"),
                        ("rebuttal", "rebuttal_deadline"),
                        ("decision", "decision_deadline"),
                    ):
                        for round_data in edition.timeline:
                            raw_value = round_data.get(field_name)
                            due_at, due_date = parse_ccfddl_instant(
                                raw_value, edition.timezone_name or "AoE"
                            )
                            if not due_date or due_date < effective_start or due_date > effective_end:
                                continue
                            if not include_expired and due_at and due_at < datetime.now(timezone.utc):
                                continue
                            items.append(
                                _deadline_item(
                                    entity_type="conference",
                                    entity_id=conference.id,
                                    title=f"{conference.short_name} {edition.year}",
                                    subtitle=conference.full_name,
                                    event_type=event_type,
                                    due_date=due_date,
                                    due_at=due_at,
                                    timezone_name=edition.timezone_name,
                                    source_url=edition.official_website
                                    or conference.official_website
                                    or edition.source_url
                                    or CCFDDL_URL,
                                    verification_status=edition.verification_status,
                                )
                            )
                continue
        for event_type, field in event_fields:
            due = getattr(conference, field)
            if not due or due < effective_start or due > effective_end:
                continue
            if not include_expired and due < date.today():
                continue
            items.append(
                _deadline_item(
                    entity_type="conference",
                    entity_id=conference.id,
                    title=conference.short_name,
                    subtitle=conference.full_name,
                    event_type=event_type,
                    due_date=due,
                    due_at=None,
                    timezone_name=None,
                    source_url=conference.official_website or conference.source_url,
                    verification_status=conference.verification_status,
                )
            )

    for issue, journal in issues:
        due = issue.submission_deadline
        if not due or due < effective_start or due > effective_end:
            continue
        if not include_expired and due < date.today():
            continue
        items.append(
            _deadline_item(
                entity_type="special_issue",
                entity_id=issue.id,
                title=issue.special_issue_name,
                subtitle=journal.abbreviation or journal.journal_name,
                event_type="special_issue",
                due_date=due,
                due_at=None,
                timezone_name=None,
                source_url=issue.official_source_url or issue.source_url or journal.official_website,
                verification_status=issue.verification_status,
            )
        )
    return sorted(items, key=lambda item: (item.due_date, item.title))


def get_overview(db: Session) -> VenueOverview:
    watch_counts = {
        entity_type: count
        for entity_type, count in db.execute(
            select(VenueWatch.entity_type, func.count(VenueWatch.id))
            .where(
                VenueWatch.owner_key == LOCAL_OWNER,
                VenueWatch.archived_at.is_(None),
            )
            .group_by(VenueWatch.entity_type)
        ).all()
    }
    deadlines = list_deadlines(
        db,
        start=date.today() - timedelta(days=365),
        end=date.today() + timedelta(days=3650),
        include_expired=True,
    )
    now = date.today()
    upcoming = sum(
        1 for item in deadlines if now <= item.due_date <= now + timedelta(days=30)
    )
    expired = sum(1 for item in deadlines if item.due_date < now)
    last_updated = db.scalar(select(func.max(VenueSource.last_success_at)))
    return VenueOverview(
        watched_conferences=int(watch_counts.get("conference", 0)),
        watched_journals=int(watch_counts.get("journal", 0)),
        upcoming_30_days=upcoming,
        expired_deadlines=expired,
        conference_count=int(
            db.scalar(
                select(func.count(Conference.id)).where(Conference.archived_at.is_(None))
            )
            or 0
        ),
        journal_count=int(
            db.scalar(
                select(func.count(Journal.id)).where(Journal.archived_at.is_(None))
            )
            or 0
        ),
        last_updated_at=last_updated,
    )


def _validate_entity(db: Session, entity_type: str, entity_id: str):
    if entity_type == "conference":
        return get_conference(db, entity_id), entity_id
    if entity_type == "journal":
        return get_journal(db, entity_id), entity_id
    if entity_type == "special_issue":
        return get_special_issue(db, entity_id), entity_id
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail={"detail": "Unsupported venue type", "code": "VENUE_TYPE_INVALID"},
    )


def _project_name(db: Session, project_id: str | None) -> str | None:
    if not project_id:
        return None
    project = db.get(Project, project_id)
    if not project or project.archived_at is not None or project.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Project is not available", "code": "PROJECT_UNAVAILABLE"},
        )
    return project.name


def _watch_response(db: Session, watch: VenueWatch) -> WatchResponse:
    title = ""
    subtitle = ""
    deadline = None
    verification_status = "pending"
    source_url = None
    if watch.entity_type == "conference":
        conference = get_conference(db, watch.entity_id)
        title = conference.short_name
        subtitle = conference.full_name
        deadline = _conference_deadline(conference)
        verification_status = conference.verification_status
        source_url = conference.source_url or conference.official_website
    elif watch.entity_type == "journal":
        journal = get_journal(db, watch.entity_id)
        title = journal.abbreviation or journal.journal_name
        subtitle = journal.journal_name
        verification_status = journal.verification_status
        source_url = journal.source_url or journal.official_website
    else:
        issue, journal = get_special_issue(db, watch.entity_id)
        title = issue.special_issue_name
        subtitle = journal.abbreviation or journal.journal_name
        deadline = issue.submission_deadline
        verification_status = issue.verification_status
        source_url = issue.official_source_url or issue.source_url
    project = db.get(Project, watch.project_id) if watch.project_id else None
    return WatchResponse(
        id=watch.id,
        entity_type=watch.entity_type,
        entity_id=watch.entity_id,
        title=title,
        subtitle=subtitle,
        note=watch.note,
        reminder_days=watch.reminder_days,
        reminder_enabled=watch.reminder_enabled,
        project_id=watch.project_id,
        project_name=project.name if project else None,
        deadline=deadline,
        verification_status=verification_status,
        source_url=source_url,
        created_at=watch.created_at,
        updated_at=watch.updated_at,
    )


def list_watchlist(db: Session) -> list[WatchResponse]:
    watches = list(
        db.scalars(
            select(VenueWatch)
            .where(
                VenueWatch.owner_key == LOCAL_OWNER,
                VenueWatch.archived_at.is_(None),
            )
            .order_by(VenueWatch.updated_at.desc())
        ).all()
    )
    items: list[WatchResponse] = []
    for watch in watches:
        try:
            items.append(_watch_response(db, watch))
        except HTTPException as exc:
            if exc.status_code != status.HTTP_404_NOT_FOUND:
                raise
    return items


def create_watch(db: Session, payload: WatchCreate) -> WatchResponse:
    _validate_entity(db, payload.entity_type, payload.entity_id)
    _project_name(db, payload.project_id)
    watch = db.scalar(
        select(VenueWatch).where(
            VenueWatch.owner_key == LOCAL_OWNER,
            VenueWatch.entity_type == payload.entity_type,
            VenueWatch.entity_id == payload.entity_id,
        )
    )
    if watch:
        watch.archived_at = None
        watch.note = payload.note
        watch.reminder_days = payload.reminder_days
        watch.reminder_enabled = payload.reminder_enabled
        watch.project_id = payload.project_id
    else:
        watch = VenueWatch(owner_key=LOCAL_OWNER, **payload.model_dump())
        db.add(watch)
    db.flush()
    _sync_project_link(db, payload.project_id, payload.entity_type, payload.entity_id)
    log_operation(
        db,
        action="venue.watch.create",
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        summary=f"Watched {payload.entity_type}",
    )
    db.commit()
    db.refresh(watch)
    return _watch_response(db, watch)


def update_watch(db: Session, watch_id: str, payload: WatchUpdate) -> WatchResponse:
    watch = db.get(VenueWatch, watch_id)
    if not watch or watch.archived_at is not None or watch.owner_key != LOCAL_OWNER:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Watch item not found", "code": "WATCH_NOT_FOUND"},
        )
    changes = payload.model_dump(exclude_unset=True)
    if "project_id" in changes:
        _project_name(db, changes["project_id"])
    for field, value in changes.items():
        setattr(watch, field, value)
    _sync_project_link(
        db, watch.project_id, watch.entity_type, watch.entity_id
    )
    db.commit()
    db.refresh(watch)
    return _watch_response(db, watch)


def remove_watch(db: Session, watch_id: str) -> None:
    watch = db.get(VenueWatch, watch_id)
    if not watch or watch.archived_at is not None or watch.owner_key != LOCAL_OWNER:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Watch item not found", "code": "WATCH_NOT_FOUND"},
        )
    watch.archived_at = datetime.now(timezone.utc)
    links = list(
        db.scalars(
            select(VenueProjectLink).where(
                VenueProjectLink.entity_type == watch.entity_type,
                VenueProjectLink.entity_id == watch.entity_id,
                VenueProjectLink.archived_at.is_(None),
            )
        ).all()
    )
    for link in links:
        link.archived_at = datetime.now(timezone.utc)
    db.commit()


def _sync_project_link(
    db: Session, project_id: str | None, entity_type: str, entity_id: str
) -> None:
    existing = list(
        db.scalars(
            select(VenueProjectLink).where(
                VenueProjectLink.entity_type == entity_type,
                VenueProjectLink.entity_id == entity_id,
            )
        ).all()
    )
    for link in existing:
        link.archived_at = (
            None if project_id and link.project_id == project_id
            else datetime.now(timezone.utc)
        )
    if project_id and not any(
        link.project_id == project_id and link.archived_at is None
        for link in existing
    ):
        db.add(
            VenueProjectLink(
                project_id=project_id,
                entity_type=entity_type,
                entity_id=entity_id,
            )
        )


def project_venues(db: Session, project_id: str) -> list[ProjectVenueItem]:
    project = db.get(Project, project_id)
    if not project or project.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Project not found", "code": "PROJECT_NOT_FOUND"},
        )
    entity_refs = {
        (link.entity_type, link.entity_id)
        for link in db.scalars(
            select(VenueProjectLink).where(
                VenueProjectLink.project_id == project_id,
                VenueProjectLink.archived_at.is_(None),
            )
        ).all()
    }
    entity_refs.update(
        (watch.entity_type, watch.entity_id)
        for watch in db.scalars(
            select(VenueWatch).where(
                VenueWatch.project_id == project_id,
                VenueWatch.archived_at.is_(None),
            )
        ).all()
    )
    items: list[ProjectVenueItem] = []
    for entity_type, entity_id in entity_refs:
        try:
            if entity_type == "conference":
                conference = get_conference(db, entity_id)
                deadline = _conference_deadline(conference)
                _days, state = deadline_state(deadline)
                items.append(
                    ProjectVenueItem(
                        entity_type="conference",
                        entity_id=entity_id,
                        title=conference.short_name,
                        subtitle=conference.full_name,
                        deadline=deadline,
                        deadline_state=state,
                        source_url=conference.official_website or conference.source_url,
                    )
                )
            elif entity_type == "journal":
                journal = get_journal(db, entity_id)
                items.append(
                    ProjectVenueItem(
                        entity_type="journal",
                        entity_id=entity_id,
                        title=journal.abbreviation or journal.journal_name,
                        subtitle=journal.journal_name,
                        source_url=journal.source_url or journal.official_website,
                    )
                )
            else:
                issue, journal = get_special_issue(db, entity_id)
                _days, state = deadline_state(issue.submission_deadline)
                items.append(
                    ProjectVenueItem(
                        entity_type="special_issue",
                        entity_id=entity_id,
                        title=issue.special_issue_name,
                        subtitle=journal.abbreviation or journal.journal_name,
                        deadline=issue.submission_deadline,
                        deadline_state=state,
                        source_url=issue.official_source_url or issue.source_url,
                    )
                )
        except HTTPException as exc:
            if exc.status_code != status.HTTP_404_NOT_FOUND:
                raise
    return sorted(items, key=lambda item: item.deadline or date.max)


def ensure_local_sources(db: Session) -> None:
    ensure_venue_sources(db)


def list_sources(db: Session) -> list[VenueSourceResponse]:
    ensure_local_sources(db)
    return [
        VenueSourceResponse.model_validate(source)
        for source in db.scalars(
            select(VenueSource).order_by(VenueSource.name.asc())
        ).all()
    ]


def update_source(
    db: Session, source_id: str, payload: VenueSourceUpdate
) -> VenueSourceResponse:
    source = db.get(VenueSource, source_id)
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Source not found", "code": "SOURCE_NOT_FOUND"},
        )
    if source.adapter_key in {"manual", "csv"} and payload.enabled is False:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Local entry sources cannot be disabled",
                "code": "LOCAL_SOURCE_REQUIRED",
            },
        )
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(source, field, value)
    intervals = {
        "manual": 0,
        "daily": 24 * 60 * 60,
        "weekly": 7 * 24 * 60 * 60,
        "monthly": 30 * 24 * 60 * 60,
        "six_hours": 6 * 60 * 60,
    }
    if source.update_frequency in intervals:
        source.interval_seconds = intervals[source.update_frequency]
    db.commit()
    return VenueSourceResponse.model_validate(source)


def _sync_service_for_session(db: Session) -> VenueSyncService:
    factory = sessionmaker(
        bind=db.get_bind(),
        autoflush=False,
        expire_on_commit=False,
    )
    return VenueSyncService(session_factory=factory)


def refresh_venues(
    db: Session, source_key: str | None = None
) -> RefreshResponse:
    ensure_local_sources(db)
    service = _sync_service_for_session(db)
    db.close()
    results = service.refresh_sources(
        [source_key] if source_key else None,
        trigger="manual",
    )
    if not results:
        message = "No external venue data source is configured."
        return RefreshResponse(
            status="not_configured",
            message=message,
            sources_checked=0,
            discovered_count=0,
            changed_count=0,
        )
    completed = sum(1 for result in results if result.status == "completed")
    failed = sum(1 for result in results if result.status == "failed")
    created = sum(result.created for result in results)
    updated = sum(result.updated for result in results)
    skipped = sum(result.skipped for result in results)
    status: str
    if failed == len(results):
        status = "failed"
    elif failed:
        status = "partial"
    else:
        status = "completed"
    message = (
        f"Completed {completed} venue source refreshes; "
        f"{failed} failed."
    )
    return RefreshResponse(
        status=status,
        message=message,
        sources_checked=len(results),
        discovered_count=created,
        changed_count=updated,
        created_count=created,
        updated_count=updated,
        skipped_count=skipped,
        failed_count=failed,
        results=results,
    )


def get_sync_status(db: Session) -> VenueSyncStatus:
    ensure_local_sources(db)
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
        sources=[VenueSourceResponse.model_validate(source) for source in sources],
        running_source_keys=[
            source.source_key
            for source in sources
            if source.last_status == "running"
        ],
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


def list_update_logs(db: Session, limit: int = 50) -> list[VenueUpdateLogResponse]:
    return [
        VenueUpdateLogResponse.model_validate(row)
        for row in db.scalars(
            select(VenueUpdateLog)
            .order_by(VenueUpdateLog.started_at.desc())
            .limit(limit)
        ).all()
    ]


def _csv_rows(upload: UploadFile, content: bytes) -> list[dict[str, str]]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "CSV must use UTF-8 encoding", "code": "CSV_ENCODING_INVALID"},
        ) from exc
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "CSV header is missing", "code": "CSV_HEADER_INVALID"},
        )
    return [
        {str(key).strip(): (value or "").strip() for key, value in row.items()}
        for row in reader
    ]


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Invalid ISO date in CSV: {value}",
                "code": "CSV_DATE_INVALID",
            },
        ) from exc


def _parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Invalid ISO datetime in CSV: {value}",
                "code": "CSV_DATETIME_INVALID",
            },
        ) from exc
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _split(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.replace("|", ";").split(";") if item.strip()]


def import_venues_csv(
    db: Session, kind: str, upload: UploadFile, content: bytes
) -> CsvImportResponse:
    if len(content) > MAX_CSV_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail={"detail": "CSV exceeds 2 MB", "code": "CSV_TOO_LARGE"},
        )
    rows = _csv_rows(upload, content)
    created = 0
    updated = 0
    skipped = 0

    if kind == "conferences":
        for row in rows:
            short_name = row.get("short_name", "")
            full_name = row.get("full_name", "")
            if not short_name or not full_name:
                skipped += 1
                continue
            conference = db.scalar(
                select(Conference).where(
                    Conference.archived_at.is_(None),
                    or_(
                        Conference.acronym == (row.get("acronym") or short_name),
                        Conference.short_name == short_name,
                    ),
                )
            )
            values = {
                "short_name": short_name,
                "full_name": full_name,
                "acronym": row.get("acronym") or None,
                "description": row.get("description", ""),
                "research_fields": _split(row.get("research_fields")),
                "primary_field": row.get("primary_field") or None,
                "location": row.get("location") or None,
                "country": row.get("country") or None,
                "official_website": row.get("official_website") or None,
                "abstract_deadline": _parse_date(row.get("abstract_deadline")),
                "paper_deadline": _parse_date(row.get("paper_deadline")),
                "conference_start_date": _parse_date(row.get("conference_start_date")),
                "conference_end_date": _parse_date(row.get("conference_end_date")),
                "ccf_rank": row.get("ccf_rank") or None,
                "source_name": "CSV import",
                "source_url": row.get("source_url") or None,
                "verification_status": "pending",
            }
            values = {key: value for key, value in values.items() if value not in (None, "")}
            if conference:
                for field, value in values.items():
                    setattr(conference, field, value)
                if conference.is_managed:
                    conference.user_edited_fields = sorted(
                        set(conference.user_edited_fields or []).union(values)
                    )
                updated += 1
            else:
                db.add(Conference(**values))
                created += 1
    elif kind == "journals":
        for row in rows:
            journal_name = row.get("journal_name", "")
            if not journal_name:
                skipped += 1
                continue
            journal = db.scalar(
                select(Journal).where(
                    Journal.archived_at.is_(None),
                    or_(
                        Journal.journal_name == journal_name,
                        Journal.issn == row.get("issn")
                        if row.get("issn")
                        else Journal.id.is_(None),
                    ),
                )
            )
            values = {
                "journal_name": journal_name,
                "abbreviation": row.get("abbreviation") or None,
                "issn": row.get("issn") or None,
                "eissn": row.get("eissn") or None,
                "publisher": row.get("publisher") or None,
                "research_fields": _split(row.get("research_fields")),
                "primary_field": row.get("primary_field") or None,
                "indexing": _split(row.get("indexing")),
                "official_website": row.get("official_website") or None,
                "submission_url": row.get("submission_url") or None,
                "source_name": "CSV import",
                "source_url": row.get("source_url") or None,
                "verification_status": "pending",
            }
            values = {key: value for key, value in values.items() if value not in (None, "")}
            if journal:
                for field, value in values.items():
                    setattr(journal, field, value)
                if journal.is_managed:
                    journal.user_edited_fields = sorted(
                        set(journal.user_edited_fields or []).union(values)
                    )
                updated += 1
            else:
                db.add(Journal(**values))
                created += 1
    elif kind == "special_issues":
        for row in rows:
            journal_name = row.get("journal_name", "")
            issue_name = row.get("special_issue_name", "")
            if not journal_name or not issue_name:
                skipped += 1
                continue
            journal = db.scalar(
                select(Journal).where(
                    Journal.archived_at.is_(None),
                    or_(
                        Journal.abbreviation == journal_name,
                        Journal.journal_name == journal_name,
                    ),
                )
            )
            if not journal:
                skipped += 1
                continue
            source_url = row.get("official_source_url") or None
            issue = db.scalar(
                select(SpecialIssue).where(
                    SpecialIssue.journal_id == journal.id,
                    SpecialIssue.special_issue_name == issue_name,
                    SpecialIssue.archived_at.is_(None),
                )
            )
            values = {
                "journal_id": journal.id,
                "special_issue_name": issue_name,
                "description": row.get("description", ""),
                "research_fields": _split(row.get("research_fields")),
                "keywords": _split(row.get("keywords")),
                "guest_editors": _split(row.get("guest_editors")),
                "publisher": journal.publisher,
                "submission_start_date": _parse_date(row.get("submission_start_date")),
                "submission_deadline": _parse_date(row.get("submission_deadline")),
                "official_source_url": source_url,
                "submission_url": row.get("submission_url") or None,
                "source_name": "CSV import",
                "source_url": source_url,
                "verification_status": "pending",
                "last_checked_at": datetime.now(timezone.utc),
            }
            values = {key: value for key, value in values.items() if value not in (None, "")}
            if issue:
                for field, value in values.items():
                    setattr(issue, field, value)
                if issue.is_managed:
                    issue.user_edited_fields = sorted(
                        set(issue.user_edited_fields or []).union(values)
                    )
                updated += 1
            else:
                db.add(SpecialIssue(**values))
                created += 1
    elif kind == "journal_evaluations":
        ensure_ranking_systems(db)
        for row in rows:
            journal_name = row.get("journal_name", "")
            journal_issn = row.get("journal_issn") or row.get("issn", "")
            system_key = (row.get("ranking_system") or "").strip().lower()
            category = (row.get("ranking_category") or "").strip()
            if not system_key or not category:
                skipped += 1
                continue
            journal = db.scalar(
                select(Journal).where(
                    Journal.archived_at.is_(None),
                    or_(
                        Journal.issn == journal_issn
                        if journal_issn
                        else Journal.id.is_(None),
                        Journal.journal_name == journal_name
                        if journal_name
                        else Journal.id.is_(None),
                        Journal.abbreviation == journal_name
                        if journal_name
                        else Journal.id.is_(None),
                    ),
                )
            )
            if not journal:
                skipped += 1
                continue
            _ensure_custom_ranking_system(db, system_key)
            ranking_year_value = row.get("ranking_year")
            ranking_year = (
                int(ranking_year_value) if ranking_year_value else None
            )
            subject_category = row.get("subject_category") or None
            source_name = row.get("source_name") or "CSV import"
            source_url = row.get("source_url") or None
            digest = hashlib.sha1(
                "|".join(
                    [
                        journal.id,
                        system_key,
                        str(ranking_year or ""),
                        category,
                        subject_category or "",
                        source_name,
                    ]
                ).encode("utf-8")
            ).hexdigest()
            external_id = f"csv:{digest}"
            evaluation = db.scalar(
                select(JournalEvaluation).where(
                    JournalEvaluation.external_id == external_id
                )
            )
            confidence_value = row.get("confidence")
            values = {
                "journal_id": journal.id,
                "external_id": external_id,
                "ranking_system": system_key,
                "ranking_category": category,
                "ranking_year": ranking_year,
                "subject_category": subject_category,
                "source_name": source_name,
                "source_url": source_url,
                "verified_at": _parse_datetime(row.get("verified_at")),
                "confidence": (
                    float(confidence_value) if confidence_value else None
                ),
                "verification_status": (
                    row.get("verification_status") or "pending"
                ),
                "notes": row.get("notes", ""),
                "is_managed": True,
            }
            if evaluation:
                for field, value in values.items():
                    setattr(evaluation, field, value)
                updated += 1
            else:
                db.add(
                    JournalEvaluation(
                        user_edited_fields=[],
                        **values,
                    )
                )
                created += 1
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Unsupported CSV kind", "code": "CSV_KIND_INVALID"},
        )

    log_operation(
        db,
        action="venue.csv_import",
        entity_type=kind,
        entity_id=None,
        summary=f"Imported {kind}: created={created}, updated={updated}, skipped={skipped}",
    )
    db.commit()
    return CsvImportResponse(
        kind=kind,
        created=created,
        updated=updated,
        skipped=skipped,
    )

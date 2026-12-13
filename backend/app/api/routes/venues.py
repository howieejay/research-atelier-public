from datetime import date

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import VenueSource
from app.schemas.venue import (
    ConferenceCreate,
    ConferenceFacetsResponse,
    ConferenceListResponse,
    ConferenceResponse,
    ConferenceUpdate,
    CsvImportResponse,
    JournalCreate,
    JournalEvaluationCreate,
    JournalEvaluationListResponse,
    JournalEvaluationResponse,
    JournalEvaluationUpdate,
    JournalFacetsResponse,
    JournalListResponse,
    JournalResponse,
    JournalRankingSystemCreate,
    JournalRankingSystemResponse,
    JournalUpdate,
    ProjectVenuesResponse,
    RefreshResponse,
    SpecialIssueCreate,
    SpecialIssueListResponse,
    SpecialIssueResponse,
    SpecialIssueUpdate,
    VenueDeadlineResponse,
    VenueOverview,
    VenueSourceResponse,
    VenueSourceUpdate,
    VenueSyncStatus,
    VenueUpdateLogResponse,
    WatchCreate,
    WatchListResponse,
    WatchResponse,
    WatchUpdate,
)
from app.services.venues import (
    archive_conference,
    archive_journal,
    archive_journal_evaluation,
    archive_special_issue,
    create_conference,
    create_journal,
    create_journal_evaluation,
    create_ranking_system,
    create_special_issue,
    create_watch,
    enrich_journal_with_crossref,
    get_conference_response,
    get_conference_facets,
    get_journal_response,
    get_journal_facets,
    get_overview,
    get_special_issue_response,
    get_sync_status,
    import_venues_csv,
    list_conferences,
    list_deadlines,
    list_journals,
    list_journal_evaluations,
    list_ranking_systems,
    list_sources,
    list_special_issues,
    list_update_logs,
    list_watchlist,
    project_venues,
    refresh_venues,
    remove_watch,
    update_conference,
    update_journal,
    update_journal_evaluation,
    update_source,
    update_special_issue,
    update_watch,
)


router = APIRouter()


@router.get("/overview", response_model=VenueOverview)
def venues_overview(db: Session = Depends(get_db)) -> VenueOverview:
    return get_overview(db)


@router.get("/conferences", response_model=ConferenceListResponse)
def conferences_index(
    q: str | None = Query(default=None, max_length=200),
    research_field: str | None = Query(default=None, max_length=120),
    ccf_rank: str | None = Query(default=None, max_length=8),
    year: int | None = Query(default=None, ge=1900, le=2200),
    sort: str = Query(default="updated_at", pattern="^(updated_at|deadline|days)$"),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> ConferenceListResponse:
    items, total = list_conferences(
        db,
        query=q,
        research_field=research_field,
        ccf_rank=ccf_rank,
        year=year,
        sort=sort,
        order=order,
        limit=limit,
        offset=offset,
    )
    return ConferenceListResponse(
        items=items, total=total, limit=limit, offset=offset
    )


@router.post(
    "/conferences",
    response_model=ConferenceResponse,
    status_code=status.HTTP_201_CREATED,
)
def conferences_create(
    payload: ConferenceCreate, db: Session = Depends(get_db)
) -> ConferenceResponse:
    return create_conference(db, payload)


@router.get("/conferences/facets", response_model=ConferenceFacetsResponse)
def conferences_facets(
    db: Session = Depends(get_db),
) -> ConferenceFacetsResponse:
    return get_conference_facets(db)


@router.get("/conferences/{conference_id}", response_model=ConferenceResponse)
def conferences_show(
    conference_id: str, db: Session = Depends(get_db)
) -> ConferenceResponse:
    return get_conference_response(db, conference_id)


@router.patch("/conferences/{conference_id}", response_model=ConferenceResponse)
def conferences_update(
    conference_id: str,
    payload: ConferenceUpdate,
    db: Session = Depends(get_db),
) -> ConferenceResponse:
    return update_conference(db, conference_id, payload)


@router.delete(
    "/conferences/{conference_id}", status_code=status.HTTP_204_NO_CONTENT
)
def conferences_archive(conference_id: str, db: Session = Depends(get_db)) -> Response:
    archive_conference(db, conference_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/journals", response_model=JournalListResponse)
def journals_index(
    q: str | None = Query(default=None, max_length=200),
    publisher: str | None = Query(default=None, max_length=240),
    research_field: str | None = Query(default=None, max_length=120),
    indexing: str | None = Query(default=None, max_length=80),
    ranking_system: str | None = Query(default=None, max_length=80),
    ranking_category: str | None = Query(default=None, max_length=80),
    ranking_year: int | None = Query(default=None, ge=1900, le=2200),
    subject_category: str | None = Query(default=None, max_length=240),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> JournalListResponse:
    items, total = list_journals(
        db,
        query=q,
        publisher=publisher,
        research_field=research_field,
        indexing=indexing,
        ranking_system=ranking_system,
        ranking_category=ranking_category,
        ranking_year=ranking_year,
        subject_category=subject_category,
        limit=limit,
        offset=offset,
    )
    return JournalListResponse(items=items, total=total, limit=limit, offset=offset)


@router.post(
    "/journals",
    response_model=JournalResponse,
    status_code=status.HTTP_201_CREATED,
)
def journals_create(
    payload: JournalCreate, db: Session = Depends(get_db)
) -> JournalResponse:
    return create_journal(db, payload)


@router.get("/journals/facets", response_model=JournalFacetsResponse)
def journals_facets(db: Session = Depends(get_db)) -> JournalFacetsResponse:
    return get_journal_facets(db)


@router.get("/journals/{journal_id}", response_model=JournalResponse)
def journals_show(
    journal_id: str, db: Session = Depends(get_db)
) -> JournalResponse:
    return get_journal_response(db, journal_id)


@router.patch("/journals/{journal_id}", response_model=JournalResponse)
def journals_update(
    journal_id: str,
    payload: JournalUpdate,
    db: Session = Depends(get_db),
) -> JournalResponse:
    return update_journal(db, journal_id, payload)


@router.delete("/journals/{journal_id}", status_code=status.HTTP_204_NO_CONTENT)
def journals_archive(journal_id: str, db: Session = Depends(get_db)) -> Response:
    archive_journal(db, journal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/journals/{journal_id}/enrich/crossref",
    response_model=JournalResponse,
)
def journals_enrich_crossref(
    journal_id: str,
    db: Session = Depends(get_db),
) -> JournalResponse:
    return enrich_journal_with_crossref(db, journal_id)


@router.get(
    "/journals/{journal_id}/evaluations",
    response_model=JournalEvaluationListResponse,
)
def journal_evaluations_index(
    journal_id: str,
    db: Session = Depends(get_db),
) -> JournalEvaluationListResponse:
    return JournalEvaluationListResponse(
        items=list_journal_evaluations(db, journal_id)
    )


@router.post(
    "/journals/{journal_id}/evaluations",
    response_model=JournalEvaluationResponse,
    status_code=status.HTTP_201_CREATED,
)
def journal_evaluations_create(
    journal_id: str,
    payload: JournalEvaluationCreate,
    db: Session = Depends(get_db),
) -> JournalEvaluationResponse:
    return create_journal_evaluation(db, journal_id, payload)


@router.patch(
    "/journal-evaluations/{evaluation_id}",
    response_model=JournalEvaluationResponse,
)
def journal_evaluations_update(
    evaluation_id: str,
    payload: JournalEvaluationUpdate,
    db: Session = Depends(get_db),
) -> JournalEvaluationResponse:
    return update_journal_evaluation(db, evaluation_id, payload)


@router.delete(
    "/journal-evaluations/{evaluation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def journal_evaluations_archive(
    evaluation_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_journal_evaluation(db, evaluation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/ranking-systems",
    response_model=list[JournalRankingSystemResponse],
)
def ranking_systems_index(
    db: Session = Depends(get_db),
) -> list[JournalRankingSystemResponse]:
    return list_ranking_systems(db)


@router.post(
    "/ranking-systems",
    response_model=JournalRankingSystemResponse,
    status_code=status.HTTP_201_CREATED,
)
def ranking_systems_create(
    payload: JournalRankingSystemCreate,
    db: Session = Depends(get_db),
) -> JournalRankingSystemResponse:
    return create_ranking_system(db, payload)


@router.get("/special-issues", response_model=SpecialIssueListResponse)
def special_issues_index(
    q: str | None = Query(default=None, max_length=200),
    journal_id: str | None = Query(default=None),
    submission_status: str | None = Query(default=None, max_length=32),
    publisher: str | None = Query(default=None, max_length=240),
    research_field: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> SpecialIssueListResponse:
    items, total = list_special_issues(
        db,
        query=q,
        journal_id=journal_id,
        status_filter=submission_status,
        publisher=publisher,
        research_field=research_field,
        limit=limit,
        offset=offset,
    )
    return SpecialIssueListResponse(
        items=items, total=total, limit=limit, offset=offset
    )


@router.post(
    "/special-issues",
    response_model=SpecialIssueResponse,
    status_code=status.HTTP_201_CREATED,
)
def special_issues_create(
    payload: SpecialIssueCreate, db: Session = Depends(get_db)
) -> SpecialIssueResponse:
    return create_special_issue(db, payload)


@router.get("/special-issues/{issue_id}", response_model=SpecialIssueResponse)
def special_issues_show(
    issue_id: str, db: Session = Depends(get_db)
) -> SpecialIssueResponse:
    return get_special_issue_response(db, issue_id)


@router.patch("/special-issues/{issue_id}", response_model=SpecialIssueResponse)
def special_issues_update(
    issue_id: str,
    payload: SpecialIssueUpdate,
    db: Session = Depends(get_db),
) -> SpecialIssueResponse:
    return update_special_issue(db, issue_id, payload)


@router.delete(
    "/special-issues/{issue_id}", status_code=status.HTTP_204_NO_CONTENT
)
def special_issues_archive(
    issue_id: str, db: Session = Depends(get_db)
) -> Response:
    archive_special_issue(db, issue_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/deadlines", response_model=VenueDeadlineResponse)
def deadlines_index(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    include_expired: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> VenueDeadlineResponse:
    return VenueDeadlineResponse(
        items=list_deadlines(
            db, start=start, end=end, include_expired=include_expired
        )
    )


@router.get("/watchlist", response_model=WatchListResponse)
def watchlist_index(db: Session = Depends(get_db)) -> WatchListResponse:
    return WatchListResponse(items=list_watchlist(db))


@router.post(
    "/watchlist",
    response_model=WatchResponse,
    status_code=status.HTTP_201_CREATED,
)
def watchlist_create(
    payload: WatchCreate, db: Session = Depends(get_db)
) -> WatchResponse:
    return create_watch(db, payload)


@router.patch("/watchlist/{watch_id}", response_model=WatchResponse)
def watchlist_update(
    watch_id: str, payload: WatchUpdate, db: Session = Depends(get_db)
) -> WatchResponse:
    return update_watch(db, watch_id, payload)


@router.delete("/watchlist/{watch_id}", status_code=status.HTTP_204_NO_CONTENT)
def watchlist_delete(watch_id: str, db: Session = Depends(get_db)) -> Response:
    remove_watch(db, watch_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/projects/{project_id}", response_model=ProjectVenuesResponse)
def venues_for_project(
    project_id: str, db: Session = Depends(get_db)
) -> ProjectVenuesResponse:
    return ProjectVenuesResponse(items=project_venues(db, project_id))


@router.get("/sources", response_model=list[VenueSourceResponse])
def sources_index(db: Session = Depends(get_db)) -> list[VenueSourceResponse]:
    return list_sources(db)


@router.patch("/sources/{source_id}", response_model=VenueSourceResponse)
def sources_update(
    source_id: str,
    payload: VenueSourceUpdate,
    db: Session = Depends(get_db),
) -> VenueSourceResponse:
    return update_source(db, source_id, payload)


@router.post("/sources/{source_id}/refresh", response_model=RefreshResponse)
def source_refresh(
    source_id: str,
    trigger: str = Query(default="manual", max_length=32),
    db: Session = Depends(get_db),
) -> RefreshResponse:
    source = db.get(VenueSource, source_id)
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Source not found", "code": "SOURCE_NOT_FOUND"},
        )
    return refresh_venues(db, source.source_key)


@router.post("/refresh", response_model=RefreshResponse)
def venues_refresh(
    source_key: str | None = Query(default=None, max_length=80),
    db: Session = Depends(get_db),
) -> RefreshResponse:
    return refresh_venues(db, source_key)


@router.get("/sync-status", response_model=VenueSyncStatus)
def venue_sync_status(db: Session = Depends(get_db)) -> VenueSyncStatus:
    return get_sync_status(db)


@router.get("/update-logs", response_model=list[VenueUpdateLogResponse])
def update_logs_index(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[VenueUpdateLogResponse]:
    return list_update_logs(db, limit)


@router.post("/import/csv", response_model=CsvImportResponse)
async def venues_csv_import(
    kind: str = Query(
        pattern="^(conferences|journals|special_issues|journal_evaluations)$"
    ),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> CsvImportResponse:
    content = await file.read(2 * 1024 * 1024 + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "CSV file is empty", "code": "CSV_EMPTY"},
        )
    return import_venues_csv(db, kind, file, content)

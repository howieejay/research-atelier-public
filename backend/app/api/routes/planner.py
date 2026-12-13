from typing import Literal

from datetime import date, timedelta
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.planner import (
    AnalyticsAttachmentItem,
    AnalyticsOverview,
    AnalyticsProjectItem,
    AnalyticsTrendPoint,
    ResearchHeatmapPoint,
    DailyPlannerResponse,
    PlannerOverviewResponse,
    ReportGenerateDaily,
    ReportGenerateWeekly,
    WeeklyGoalCreate,
    WeeklyGoalResponse,
    WeeklyGoalUpdate,
    WeeklyPlannerResponse,
    WorkLogCounts,
    WorkLogCreate,
    WorkLogListResponse,
    WorkLogResponse,
    WorkLogUpdate,
    WorkReportListResponse,
    WorkReportResponse,
    WorkReportUpdate,
    WorkReportVersionResponse,
)
from app.schemas.task import TaskResponse
from app.services.planner import (
    archive_weekly_goal,
    archive_work_log,
    create_weekly_goal,
    create_work_log,
    daily_planner,
    get_goal,
    get_work_log,
    goal_to_response,
    list_weekly_goals,
    list_work_logs,
    count_work_logs,
    planner_overview,
    update_weekly_goal,
    update_work_log,
    weekly_planner,
    work_log_to_response,
)
from app.services.report_exports import export_report
from app.services.reports import (
    archive_report,
    confirm_report,
    generate_report,
    get_report,
    list_report_versions,
    list_reports,
    report_to_response,
    update_report,
)
from app.services.tasks import task_to_response
from app.services.work_analytics import (
    AnalyticsTaskGroup,
    analytics_attachments,
    analytics_overview,
    analytics_projects,
    analytics_tasks,
    analytics_trends,
    research_heatmap,
)


router = APIRouter()


@router.get("/overview", response_model=PlannerOverviewResponse)
def work_overview(
    selected_date: date = Query(default_factory=date.today, alias="date"),
    db: Session = Depends(get_db),
) -> PlannerOverviewResponse:
    return planner_overview(db, selected_date)


@router.get("/daily", response_model=DailyPlannerResponse)
def work_daily(
    selected_date: date = Query(default_factory=date.today, alias="date"),
    db: Session = Depends(get_db),
) -> DailyPlannerResponse:
    return daily_planner(db, selected_date)


@router.get("/weekly", response_model=WeeklyPlannerResponse)
def work_weekly(
    week_start: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> WeeklyPlannerResponse:
    return weekly_planner(db, week_start or date.today())


@router.get("/weekly-goals", response_model=list[WeeklyGoalResponse])
def weekly_goals_index(
    week_start: date | None = Query(default=None),
    project_id: str | None = Query(default=None),
    goal_status: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> list[WeeklyGoalResponse]:
    return list_weekly_goals(
        db,
        week_start=week_start,
        project_id=project_id,
        status_value=goal_status,
    )


@router.post(
    "/weekly-goals",
    response_model=WeeklyGoalResponse,
    status_code=status.HTTP_201_CREATED,
)
def weekly_goals_create(
    payload: WeeklyGoalCreate,
    db: Session = Depends(get_db),
) -> WeeklyGoalResponse:
    return create_weekly_goal(db, payload)


@router.get("/weekly-goals/{goal_id}", response_model=WeeklyGoalResponse)
def weekly_goals_show(
    goal_id: str,
    db: Session = Depends(get_db),
) -> WeeklyGoalResponse:
    return goal_to_response(db, get_goal(db, goal_id))


@router.patch("/weekly-goals/{goal_id}", response_model=WeeklyGoalResponse)
def weekly_goals_update(
    goal_id: str,
    payload: WeeklyGoalUpdate,
    db: Session = Depends(get_db),
) -> WeeklyGoalResponse:
    return update_weekly_goal(db, goal_id, payload)


@router.delete("/weekly-goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def weekly_goals_delete(
    goal_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_weekly_goal(db, goal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/logs", response_model=WorkLogListResponse)
def work_logs_index(
    selected_date: date | None = Query(default=None, alias="date"),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    project_id: str | None = Query(default=None),
    task_id: str | None = Query(default=None),
    work_type: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=300),
    scope: Literal["active", "archived"] = "active",
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> WorkLogListResponse:
    return list_work_logs(
        db,
        date_value=selected_date,
        date_from=date_from,
        date_to=date_to,
        project_id=project_id,
        task_id=task_id,
        work_type=work_type,
        tag=tag,
        query=q,
        archived=scope == "archived",
        limit=limit,
        offset=offset,
    )


@router.post("/logs", response_model=WorkLogResponse, status_code=status.HTTP_201_CREATED)
def work_logs_create(
    payload: WorkLogCreate,
    db: Session = Depends(get_db),
) -> WorkLogResponse:
    return create_work_log(db, payload)


@router.get("/logs/counts", response_model=WorkLogCounts)
def work_logs_counts(db: Session = Depends(get_db)) -> WorkLogCounts:
    return count_work_logs(db)


@router.get("/logs/{log_id}", response_model=WorkLogResponse)
def work_logs_show(
    log_id: str,
    db: Session = Depends(get_db),
) -> WorkLogResponse:
    return work_log_to_response(db, get_work_log(db, log_id))


@router.patch("/logs/{log_id}", response_model=WorkLogResponse)
def work_logs_update(
    log_id: str,
    payload: WorkLogUpdate,
    db: Session = Depends(get_db),
) -> WorkLogResponse:
    return update_work_log(db, log_id, payload)


@router.delete("/logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def work_logs_delete(
    log_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_work_log(db, log_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/reports", response_model=WorkReportListResponse)
def work_reports_index(
    report_type: str | None = Query(default=None),
    report_status: str | None = Query(default=None, alias="status"),
    project_id: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> WorkReportListResponse:
    rows, total = list_reports(
        db,
        report_type=report_type,
        report_status=report_status,
        project_id=project_id,
        limit=limit,
        offset=offset,
    )
    return WorkReportListResponse(
        items=[report_to_response(db, row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/reports/daily/generate",
    response_model=WorkReportResponse,
    status_code=status.HTTP_201_CREATED,
)
def work_reports_generate_daily(
    payload: ReportGenerateDaily,
    db: Session = Depends(get_db),
) -> WorkReportResponse:
    row = generate_report(
        db,
        report_type="daily",
        selected=payload.date,
        language=payload.language,
    )
    return report_to_response(db, row)


@router.post(
    "/reports/weekly/generate",
    response_model=WorkReportResponse,
    status_code=status.HTTP_201_CREATED,
)
def work_reports_generate_weekly(
    payload: ReportGenerateWeekly,
    db: Session = Depends(get_db),
) -> WorkReportResponse:
    row = generate_report(
        db,
        report_type="weekly",
        selected=payload.week_start or date.today(),
        language=payload.language,
    )
    return report_to_response(db, row)


@router.get("/reports/{report_id}", response_model=WorkReportResponse)
def work_reports_show(
    report_id: str,
    db: Session = Depends(get_db),
) -> WorkReportResponse:
    return report_to_response(db, get_report(db, report_id))


@router.patch("/reports/{report_id}", response_model=WorkReportResponse)
def work_reports_update(
    report_id: str,
    payload: WorkReportUpdate,
    db: Session = Depends(get_db),
) -> WorkReportResponse:
    return report_to_response(db, update_report(db, report_id, payload))


@router.post("/reports/{report_id}/confirm", response_model=WorkReportResponse)
def work_reports_confirm(
    report_id: str,
    db: Session = Depends(get_db),
) -> WorkReportResponse:
    return report_to_response(db, confirm_report(db, report_id))


@router.delete("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def work_reports_delete(
    report_id: str,
    db: Session = Depends(get_db),
) -> Response:
    archive_report(db, report_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/reports/{report_id}/versions",
    response_model=list[WorkReportVersionResponse],
)
def work_reports_versions(
    report_id: str,
    db: Session = Depends(get_db),
) -> list[WorkReportVersionResponse]:
    return [
        WorkReportVersionResponse.model_validate(row)
        for row in list_report_versions(db, report_id)
    ]


@router.get("/reports/{report_id}/export")
def work_reports_export(
    report_id: str,
    export_format: str = Query(default="markdown", alias="format"),
    db: Session = Depends(get_db),
) -> Response:
    report = get_report(db, report_id)
    content, media_type, filename = export_report(report, export_format)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"
        },
    )


@router.get("/analytics/heatmap", response_model=list[ResearchHeatmapPoint])
def work_analytics_heatmap(
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[ResearchHeatmapPoint]:
    range_end = end or date.today()
    if range_end < date.min + timedelta(days=83):
        raise HTTPException(status_code=422, detail="Heatmap date is outside the supported range")
    return research_heatmap(db, range_end)


@router.get("/analytics/overview", response_model=AnalyticsOverview)
def work_analytics_overview(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> AnalyticsOverview:
    range_end = end or date.today()
    range_start = start or range_end - timedelta(days=29)
    return analytics_overview(db, range_start, range_end)


@router.get("/analytics/tasks", response_model=list[TaskResponse])
def work_analytics_tasks(
    start: date,
    end: date,
    group: AnalyticsTaskGroup = "all",
    db: Session = Depends(get_db),
) -> list[TaskResponse]:
    return [task_to_response(task) for task in analytics_tasks(db, start, end, group)]


@router.get("/analytics/trends", response_model=list[AnalyticsTrendPoint])
def work_analytics_trends(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    granularity: str = Query(default="day", pattern="^(day|week)$"),
    db: Session = Depends(get_db),
) -> list[AnalyticsTrendPoint]:
    range_end = end or date.today()
    range_start = start or range_end - timedelta(days=29)
    return analytics_trends(db, range_start, range_end, granularity)


@router.get("/analytics/projects", response_model=list[AnalyticsProjectItem])
def work_analytics_projects(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[AnalyticsProjectItem]:
    range_end = end or date.today()
    range_start = start or range_end - timedelta(days=29)
    return analytics_projects(db, range_start, range_end)


@router.get("/analytics/attachments", response_model=AnalyticsAttachmentItem)
def work_analytics_attachments(
    db: Session = Depends(get_db),
) -> AnalyticsAttachmentItem:
    return analytics_attachments(db)

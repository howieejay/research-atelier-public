from fastapi import APIRouter

from app.api.routes import (
    backups,
    attachments,
    dashboard,
    demo_data,
    health,
    notes,
    operation_logs,
    planner,
    projects,
    python_environments,
    search,
    settings,
    storage,
    tasks,
    trash,
    venues,
)


api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(dashboard.router, tags=["dashboard"])
api_router.include_router(demo_data.router, prefix="/demo-data", tags=["demo"])
api_router.include_router(projects.router, prefix="/projects", tags=["projects"])
api_router.include_router(notes.router, prefix="/notes", tags=["notes"])
api_router.include_router(tasks.router, prefix="/tasks", tags=["tasks"])
api_router.include_router(trash.router, prefix="/trash", tags=["trash"])
api_router.include_router(planner.router, prefix="/work", tags=["work-planner"])
api_router.include_router(venues.router, prefix="/venues", tags=["venues"])
api_router.include_router(settings.router, prefix="/settings", tags=["settings"])
api_router.include_router(storage.router, prefix="/storage-locations", tags=["storage"])
api_router.include_router(
    python_environments.router,
    prefix="/python-environments",
    tags=["python"],
)
api_router.include_router(backups.router, prefix="/backups", tags=["backups"])
api_router.include_router(attachments.router, prefix="/attachments", tags=["attachments"])
api_router.include_router(operation_logs.router, prefix="/operation-logs", tags=["logs"])
api_router.include_router(search.router, prefix="/search", tags=["search"])


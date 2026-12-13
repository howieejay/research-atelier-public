import asyncio
import logging
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.core.config import PROJECT_ROOT, settings
from app.db.session import SessionLocal
from app.services.tasks import start_scheduled_tasks
from app.services.venue_sync import VenueSyncScheduler, venue_sync_service


logger = logging.getLogger("research_atelier")


def apply_task_schedule() -> None:
    with SessionLocal() as db:
        start_scheduled_tasks(db)


async def poll_task_schedule() -> None:
    while True:
        try:
            await asyncio.to_thread(apply_task_schedule)
        except Exception:
            logger.exception("Could not start scheduled tasks")
        await asyncio.sleep(15)


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI):
        scheduler: VenueSyncScheduler | None = None
        if settings.venue_sync_enabled:
            scheduler = VenueSyncScheduler(venue_sync_service)
            application.state.venue_sync_scheduler = scheduler
            scheduler.start()
        task_schedule = (
            asyncio.create_task(poll_task_schedule()) if settings.task_auto_start_enabled else None
        )
        try:
            yield
        finally:
            if task_schedule is not None:
                task_schedule.cancel()
                await asyncio.gather(task_schedule, return_exceptions=True)
            if scheduler is not None:
                await scheduler.stop()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="Local-first personal research workspace API.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Request-ID"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", str(uuid4()))
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            body = {
                "detail": exc.detail.get("detail", "Request failed"),
                "code": exc.detail.get("code", "REQUEST_FAILED"),
            }
        else:
            body = {"detail": str(exc.detail), "code": "REQUEST_FAILED"}
        return JSONResponse(status_code=exc.status_code, content=body)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content={
                "detail": "Request validation failed",
                "code": "VALIDATION_ERROR",
                "errors": jsonable_encoder(
                    exc.errors(),
                    custom_encoder={ValueError: str},
                ),
            },
        )

    @app.exception_handler(Exception)
    async def unexpected_exception_handler(request: Request, exc: Exception):
        request_id = request.headers.get("X-Request-ID", "unknown")
        logger.exception("Unhandled API error request_id=%s", request_id, exc_info=exc)
        return JSONResponse(
            status_code=500,
            content={
                "detail": "Unexpected server error",
                "code": "INTERNAL_ERROR",
                "request_id": request_id,
            },
        )

    app.include_router(api_router, prefix=settings.api_prefix)

    frontend_dist = PROJECT_ROOT / "dist"
    if frontend_dist.exists():
        assets_dir = frontend_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="frontend-assets")

        @app.get("/favicon.svg", include_in_schema=False)
        def favicon():
            return FileResponse(frontend_dist / "favicon.svg")

        @app.get("/{full_path:path}", include_in_schema=False)
        def frontend_fallback(full_path: str):
            if full_path.startswith(("api/", "docs", "openapi.json", "redoc")):
                raise HTTPException(status_code=404, detail="Not found")
            requested = (frontend_dist / full_path).resolve()
            index = frontend_dist / "index.html"
            if requested != index.resolve() and requested.is_file() and requested.is_relative_to(frontend_dist.resolve()):
                return FileResponse(requested)
            return FileResponse(index, headers={"Cache-Control": "no-cache"})

    return app


app = create_app()


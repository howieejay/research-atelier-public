from argparse import ArgumentParser
from pathlib import Path

import uvicorn
from alembic import command
from alembic.config import Config
from app.core.config import settings
from app.db.session import SessionLocal
from app.services.ieee_catalog import seed_ieee_journals


def main() -> None:
    parser = ArgumentParser(description="Run the Research Atelier local API")
    parser.add_argument("--host", default=settings.api_host)
    parser.add_argument("--port", default=settings.api_port, type=int)
    parser.add_argument("--reload", action="store_true")
    args = parser.parse_args()

    backend_root = Path(__file__).resolve().parent
    alembic_config = Config(str(backend_root / "alembic.ini"))
    alembic_config.set_main_option("script_location", str(backend_root / "alembic"))
    command.upgrade(alembic_config, "head")
    with SessionLocal() as db:
        seed_ieee_journals(db)

    settings.log_directory.mkdir(parents=True, exist_ok=True)
    log_config = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "default": {
                "format": "%(asctime)s %(levelname)s %(name)s %(message)s",
            },
            "access": {
                "()": "uvicorn.logging.AccessFormatter",
                "fmt": "%(asctime)s %(levelprefix)s %(client_addr)s - \"%(request_line)s\" %(status_code)s",
            },
        },
        "handlers": {
            "default": {
                "class": "logging.handlers.RotatingFileHandler",
                "filename": str(settings.log_directory / "server.log"),
                "maxBytes": settings.log_max_bytes,
                "backupCount": settings.log_backup_count,
                "encoding": "utf-8",
                "formatter": "default",
            },
            "access": {
                "class": "logging.handlers.RotatingFileHandler",
                "filename": str(settings.log_directory / "server-access.log"),
                "maxBytes": settings.log_max_bytes,
                "backupCount": settings.log_backup_count,
                "encoding": "utf-8",
                "formatter": "access",
            },
        },
        "loggers": {
            "uvicorn": {
                "handlers": ["default"],
                "level": "INFO",
                "propagate": False,
            },
            "uvicorn.error": {
                "handlers": ["default"],
                "level": "INFO",
                "propagate": False,
            },
            "uvicorn.access": {
                "handlers": ["access"],
                "level": "INFO",
                "propagate": False,
            },
        },
    }

    uvicorn.run(
        "app.main:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
        reload_dirs=[str(backend_root / "app")] if args.reload else None,
        log_config=log_config,
    )


if __name__ == "__main__":
    main()


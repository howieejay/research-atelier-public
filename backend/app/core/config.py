from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATA_ROOT = PROJECT_ROOT / "data"
DATA_ROOT.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    app_name: str = "Research Atelier"
    api_prefix: str = "/api/v1"
    environment: str = "development"
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    database_url: str = f"sqlite:///{(DATA_ROOT / 'research-atelier.db').as_posix()}"
    backup_directory: Path = DATA_ROOT / "backups"
    attachment_directory: Path = DATA_ROOT / "attachments"
    log_directory: Path = PROJECT_ROOT / "logs"
    log_max_bytes: int = 5 * 1024 * 1024
    log_backup_count: int = 5
    attachment_max_bytes: int = 500 * 1024 * 1024
    venue_cache_directory: Path = DATA_ROOT / "venue-cache"
    task_auto_start_enabled: bool = True
    venue_sync_enabled: bool = True
    venue_sync_first_delay_seconds: float = 3.0
    venue_sync_poll_seconds: int = 60
    venue_http_timeout_seconds: float = 30.0
    venue_openalex_bootstrap_limit: int = 500
    allowed_origins: list[str] = [
        "http://127.0.0.1:5173",
        "http://localhost:5173",
    ]

    model_config = SettingsConfigDict(
        env_prefix="RESEARCH_ATELIER_",
        case_sensitive=False,
        extra="ignore",
    )


settings = Settings()


import uuid
from collections.abc import Generator
from pathlib import Path
import shutil

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import PROJECT_ROOT, settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def test_database() -> Generator[tuple[object, sessionmaker[Session]], None, None]:
    test_data_dir = PROJECT_ROOT / "data" / "tests"
    test_data_dir.mkdir(parents=True, exist_ok=True)
    database_path = test_data_dir / f"research-atelier-{uuid.uuid4()}.db"
    engine = create_engine(
        f"sqlite:///{database_path.as_posix()}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    try:
        yield engine, testing_session
    finally:
        engine.dispose()
        for suffix in ("", "-shm", "-wal"):
            path = Path(f"{database_path}{suffix}")
            if path.exists():
                path.unlink()


@pytest.fixture()
def client(
    test_database: tuple[object, sessionmaker[Session]],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    _engine, testing_session = test_database
    monkeypatch.setattr(settings, "venue_sync_enabled", False)
    monkeypatch.setattr(settings, "task_auto_start_enabled", False)
    backup_directory = PROJECT_ROOT / "data" / "tests" / f"backups-{uuid.uuid4()}"
    attachment_directory = PROJECT_ROOT / "data" / "tests" / f"attachments-{uuid.uuid4()}"
    monkeypatch.setattr(settings, "backup_directory", backup_directory)
    monkeypatch.setattr(settings, "attachment_directory", attachment_directory)

    def override_get_db() -> Generator[Session, None, None]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    if backup_directory.exists():
        for backup in backup_directory.iterdir():
            backup.unlink()
        backup_directory.rmdir()
    if attachment_directory.exists():
        shutil.rmtree(attachment_directory)


@pytest.fixture()
def allowed_storage_dir() -> Generator[Path, None, None]:
    path = PROJECT_ROOT / "data" / "tests" / f"storage-{uuid.uuid4()}"
    path.mkdir(parents=True)
    try:
        yield path
    finally:
        path.rmdir()


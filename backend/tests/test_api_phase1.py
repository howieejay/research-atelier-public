from datetime import date
from pathlib import Path
import sys

from app.core.config import settings


def create_project(client, name: str = "Interdisciplinary research project") -> dict:
    response = client.post(
        "/api/v1/projects",
        json={
            "name": name,
            "description": "Build a reproducible workflow for a general research question.",
            "category": "Interdisciplinary research",
            "status": "active",
            "start_date": "2026-11-01",
            "deadline": "2027-01-15",
            "color": "#5B67D8",
            "progress": 25,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_health_and_empty_dashboard_are_real(client) -> None:
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["database"] == "ok"
    assert health.json()["storage"] == "ok"

    dashboard = client.get("/api/v1/dashboard")
    assert dashboard.status_code == 200
    payload = dashboard.json()
    assert payload["summary"]["active_projects"] == 0
    assert payload["summary"]["pending_tasks"] == 0
    assert payload["has_activity"] is False
    assert len(payload["activity"]) == 7
    assert payload["recent_projects"] == []


def test_health_reports_storage_failure_without_misreporting_database(
    client,
    monkeypatch,
    tmp_path: Path,
) -> None:
    invalid_storage = tmp_path / "storage-is-a-file"
    invalid_storage.write_text("not a directory", encoding="utf-8")
    monkeypatch.setattr(settings, "attachment_directory", invalid_storage)

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "degraded"
    assert health.json()["database"] == "ok"
    assert health.json()["storage"] == "error"


def test_built_frontend_is_served_when_dist_exists(client) -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "科研工作台" in response.text

    missing_api = client.get("/api/v1/does-not-exist")
    assert missing_api.status_code == 404


def test_project_defaults_to_light_sage_when_color_is_omitted(client) -> None:
    response = client.post("/api/v1/projects", json={"name": "Project with default color"})
    assert response.status_code == 201
    project = response.json()
    assert project["color"] == "#A8CBAF"
    assert client.get(f"/api/v1/projects/{project['id']}").json()["color"] == "#A8CBAF"


def test_project_crud_and_archive(client) -> None:
    project = create_project(client)
    assert project["created_at"].endswith(("Z", "+00:00"))
    assert project["updated_at"].endswith(("Z", "+00:00"))

    listed = client.get("/api/v1/projects?status=active")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["name"] == project["name"]

    updated = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"progress": 60, "status": "on_hold", "description": "Updated scope"},
    )
    assert updated.status_code == 200
    assert updated.json()["progress"] == 60
    assert updated.json()["status"] == "on_hold"

    archived = client.delete(f"/api/v1/projects/{project['id']}")
    assert archived.status_code == 204
    active = client.get("/api/v1/projects?status=active")
    assert active.json()["total"] == 0
    archived_list = client.get("/api/v1/projects?status=archived")
    assert archived_list.json()["total"] == 1


def test_task_completion_updates_dashboard_and_activity(client) -> None:
    project = create_project(client)
    today = date.today().isoformat()
    task = client.post(
        "/api/v1/tasks",
        json={
            "title": "Define research question and analysis plan",
            "description": "Document the hypothesis and validation approach.",
            "project_id": project["id"],
            "status": "todo",
            "priority": "high",
            "start_date": today,
            "due_date": today,
            "tags": ["analysis", "validation"],
        },
    )
    assert task.status_code == 201, task.text
    task_payload = task.json()

    before = client.get("/api/v1/dashboard").json()
    assert before["summary"]["pending_tasks"] == 1
    assert before["summary"]["due_today_count"] == 1
    assert before["today_tasks"][0]["title"] == "Define research question and analysis plan"

    completed = client.patch(
        f"/api/v1/tasks/{task_payload['id']}",
        json={"status": "completed"},
    )
    assert completed.status_code == 200
    assert completed.json()["completed_at"] is not None

    after = client.get("/api/v1/dashboard").json()
    assert after["summary"]["pending_tasks"] == 0
    assert after["summary"]["completed_tasks"] == 1
    assert after["has_activity"] is True
    assert sum(point["task_completed"] for point in after["activity"]) == 1


def test_task_date_validation_rejects_invalid_order(client) -> None:
    response = client.post(
        "/api/v1/tasks",
        json={
            "title": "Invalid dates",
            "start_date": "2026-11-10",
            "due_date": "2026-11-09",
            "status": "todo",
            "priority": "medium",
            "tags": [],
        },
    )
    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_task_archive_trash_restore_and_permanent_delete_lifecycle(client) -> None:
    project = create_project(client, name="Task lifecycle project")
    task = client.post(
        "/api/v1/tasks",
        json={
            "title": "Lifecycle checklist task",
            "description": "Verify archive, trash, restore, and purge.",
            "project_id": project["id"],
            "status": "todo",
            "priority": "medium",
            "start_date": date.today().isoformat(),
            "due_date": date.today().isoformat(),
            "tags": ["lifecycle"],
        },
    ).json()

    archived = client.post(f"/api/v1/tasks/{task['id']}/archive")
    assert archived.status_code == 200
    assert archived.json()["archived_at"] is not None
    assert client.get("/api/v1/tasks").json()["total"] == 0
    assert client.get("/api/v1/tasks?scope=archived").json()["total"] == 1

    restored_archive = client.post(f"/api/v1/tasks/{task['id']}/restore-archive")
    assert restored_archive.status_code == 200
    assert restored_archive.json()["archived_at"] is None
    assert client.get("/api/v1/tasks").json()["total"] == 1

    trashed = client.post(f"/api/v1/tasks/{task['id']}/trash")
    assert trashed.status_code == 200
    assert trashed.json()["deleted_at"] is not None
    assert client.get("/api/v1/tasks").json()["total"] == 0
    assert client.get("/api/v1/tasks?scope=archived").json()["total"] == 0
    assert client.get("/api/v1/tasks?scope=trash").json()["total"] == 1
    assert client.get("/api/v1/dashboard").json()["summary"]["pending_tasks"] == 0
    search = client.get("/api/v1/search?q=Lifecycle")
    assert all(item["type"] != "task" for item in search.json()["items"])

    restored = client.post(f"/api/v1/tasks/{task['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["deleted_at"] is None
    assert client.get("/api/v1/tasks").json()["total"] == 1
    assert client.get("/api/v1/tasks?scope=trash").json()["total"] == 0

    client.post(f"/api/v1/tasks/{task['id']}/trash")
    purged = client.delete(f"/api/v1/tasks/{task['id']}/permanent")
    assert purged.status_code == 204
    assert client.get(f"/api/v1/tasks/{task['id']}").status_code == 404
    assert client.get("/api/v1/tasks?scope=trash").json()["total"] == 0
    assert client.get(f"/api/v1/projects/{project['id']}").json()["id"] == project["id"]


def test_permanent_delete_requires_task_to_be_in_trash(client) -> None:
    project = create_project(client, name="Active purge guard")
    task = client.post(
        "/api/v1/tasks",
        json={
            "title": "Still active",
            "project_id": project["id"],
            "status": "todo",
            "priority": "low",
            "tags": [],
        },
    ).json()
    response = client.delete(f"/api/v1/tasks/{task['id']}/permanent")
    assert response.status_code == 409
    assert response.json()["code"] == "TASK_NOT_TRASHED"


def test_clear_trash_only_purges_soft_deleted_tasks(client) -> None:
    project = create_project(client, name="Bulk trash guard")

    def create_task(title: str) -> dict:
        return client.post(
            "/api/v1/tasks",
            json={
                "title": title,
                "project_id": project["id"],
                "status": "todo",
                "priority": "medium",
                "tags": [],
            },
        ).json()

    active = create_task("Keep active")
    archived = create_task("Keep archived")
    trashed_one = create_task("Purge one")
    trashed_two = create_task("Purge two")
    client.post(f"/api/v1/tasks/{archived['id']}/archive")
    client.post(f"/api/v1/tasks/{trashed_one['id']}/trash")
    client.post(f"/api/v1/tasks/{trashed_two['id']}/trash")

    cleared = client.delete("/api/v1/tasks/trash")
    assert cleared.status_code == 200
    assert cleared.json()["deleted_count"] == 2
    assert client.get("/api/v1/tasks?scope=trash").json()["total"] == 0
    assert client.get("/api/v1/tasks").json()["items"][0]["id"] == active["id"]
    assert client.get("/api/v1/tasks?scope=archived").json()["items"][0]["id"] == archived["id"]
    assert client.get(f"/api/v1/projects/{project['id']}").status_code == 200


def test_storage_path_validation_and_registration(client, allowed_storage_dir: Path) -> None:
    invalid = client.post(
        "/api/v1/storage-locations/validate-path",
        json={"path": "C:\\"},
    )
    assert invalid.status_code == 422
    assert invalid.json()["code"] == "STORAGE_PATH_INVALID"

    created = client.post(
        "/api/v1/storage-locations",
        json={
            "name": "Phase 1 test data",
            "kind": "datasets",
            "path": str(allowed_storage_dir),
            "is_default": True,
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["is_accessible"] is True

    duplicate = client.post(
        "/api/v1/storage-locations",
        json={
            "name": "Duplicate",
            "kind": "datasets",
            "path": str(allowed_storage_dir),
            "is_default": False,
        },
    )
    assert duplicate.status_code == 409


def test_python_detection_uses_existing_interpreter(client) -> None:
    response = client.post(
        "/api/v1/python-environments/detect",
        json={"path": sys.executable},
    )
    assert response.status_code == 200, response.text
    assert response.json()["version"].startswith("3.")


def test_settings_are_persisted(client) -> None:
    saved = client.put(
        "/api/v1/settings/general.display_name",
        json={"value": "Researcher"},
    )
    assert saved.status_code == 200
    settings = client.get("/api/v1/settings")
    assert settings.status_code == 200
    assert settings.json()["general.display_name"] == "Researcher"

    language = client.put(
        "/api/v1/settings/appearance.language",
        json={"value": "en-US"},
    )
    assert language.status_code == 200
    assert client.get("/api/v1/settings").json()["appearance.language"] == "en-US"

    invalid_language = client.put(
        "/api/v1/settings/appearance.language",
        json={"value": "fr-FR"},
    )
    assert invalid_language.status_code == 422


def test_generic_demo_data_can_be_created_and_cleared(client) -> None:
    status = client.get("/api/v1/demo-data")
    assert status.status_code == 200
    assert status.json()["can_bootstrap"] is True

    created = client.post(
        "/api/v1/demo-data/bootstrap",
        json={
            "language": "en-US",
            "project": {
                "name": "Interdisciplinary research project",
                "description": "A domain-neutral research workflow example.",
                "category": "Interdisciplinary research",
            },
            "tasks": [
                {
                    "title": "Define research questions",
                    "description": "Document the questions and hypotheses.",
                    "status": "completed",
                    "priority": "high",
                    "due_in_days": 0,
                    "tags": ["planning"],
                },
                {
                    "title": "Review research progress",
                    "description": "Summarize relevant literature.",
                    "status": "in_progress",
                    "priority": "medium",
                    "due_in_days": 1,
                    "tags": ["literature"],
                },
            ],
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["state"] == "seeded"

    populated = client.get("/api/v1/demo-data").json()
    assert populated["demo_project_count"] == 1
    assert populated["demo_task_count"] == 2
    assert populated["user_project_count"] == 0
    assert client.get("/api/v1/dashboard").json()["has_activity"] is True

    cleared = client.delete("/api/v1/demo-data")
    assert cleared.status_code == 204
    after = client.get("/api/v1/demo-data").json()
    assert after["state"] == "cleared"
    assert after["demo_project_count"] == 0
    assert after["demo_task_count"] == 0
    assert client.get("/api/v1/dashboard").json()["recent_projects"] == []


def test_clearing_demo_data_preserves_user_records(client) -> None:
    user_project = create_project(client, name="User research record")
    unavailable = client.post(
        "/api/v1/demo-data/bootstrap",
        json={
            "language": "en-US",
            "project": {"name": "Demo", "description": "", "category": ""},
            "tasks": [{"title": "Demo task", "description": "", "status": "todo"}],
        },
    )
    assert unavailable.status_code == 409

    created = client.post(
        "/api/v1/demo-data",
        json={
            "language": "en-US",
            "project": {"name": "Demo", "description": "", "category": ""},
            "tasks": [{"title": "Demo task", "description": "", "status": "todo"}],
        },
    )
    assert created.status_code == 201

    cleared = client.delete("/api/v1/demo-data")
    assert cleared.status_code == 204
    projects = client.get("/api/v1/projects").json()
    assert projects["total"] == 1
    assert projects["items"][0]["id"] == user_project["id"]


def test_backup_and_operation_log(client) -> None:
    create_project(client, name="Backup coverage")
    backup = client.post("/api/v1/backups")
    assert backup.status_code == 201, backup.text
    assert backup.json()["size_bytes"] > 0

    listed = client.get("/api/v1/backups")
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    logs = client.get("/api/v1/operation-logs")
    assert logs.status_code == 200
    actions = {item["action"] for item in logs.json()}
    assert "project.create" in actions
    assert "backup.create" in actions
    project_log = next(item for item in logs.json() if item["action"] == "project.create")
    assert project_log["entity_id"] is not None


def test_database_restore_recovers_backup_snapshot(client) -> None:
    original = create_project(client, name="Snapshot baseline")
    backup = client.post("/api/v1/backups")
    assert backup.status_code == 201
    backup_id = backup.json()["id"]

    create_project(client, name="Created after backup")
    before_restore = client.get("/api/v1/projects").json()
    assert before_restore["total"] == 2

    restored = client.post(
        f"/api/v1/backups/{backup_id}/restore",
        json={"confirm": True},
    )
    assert restored.status_code == 200, restored.text

    after_restore = client.get("/api/v1/projects").json()
    assert after_restore["total"] == 1
    assert after_restore["items"][0]["id"] == original["id"]


def test_pending_task_filter_matches_dashboard(client) -> None:
    def make_task(title: str, status: str = "todo") -> str:
        response = client.post("/api/v1/tasks", json={"title": title, "status": status})
        assert response.status_code == 201, response.text
        return response.json()["id"]

    todo = make_task("Waiting")
    in_progress = make_task("Underway", "in_progress")
    make_task("Finished", "completed")
    make_task("Cancelled", "cancelled")
    archived = make_task("Archived")
    deleted = make_task("Deleted")
    client.post(f"/api/v1/tasks/{archived}/archive").raise_for_status()
    client.post(f"/api/v1/tasks/{deleted}/trash").raise_for_status()

    dashboard = client.get("/api/v1/dashboard").json()["summary"]
    pending = client.get("/api/v1/tasks", params={"status": "pending"}).json()
    assert pending["total"] == dashboard["pending_tasks"] == 2
    assert {task["id"] for task in pending["items"]} == {todo, in_progress}

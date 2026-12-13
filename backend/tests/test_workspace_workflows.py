from datetime import date, datetime, timedelta

from app.models import Task
from app.services.tasks import start_scheduled_tasks


def test_start_schedule_and_manual_override(client, test_database):
    def task(title, **schedule):
        response = client.post("/api/v1/tasks", json={"title": title, **schedule})
        assert response.status_code == 201, response.text
        return response.json()["id"]

    date_only = task("Scheduled day", start_date="2026-12-04")
    timed = task("Scheduled time", due_date="2026-12-04", start_time="14:00")
    due_only = task("Deadline", due_date="2026-12-04")
    archived = task("Archived", start_date="2026-12-04")
    deleted = task("Deleted", start_date="2026-12-04")
    cancelled = task("Cancelled", start_date="2026-12-04", status="cancelled")
    client.post(f"/api/v1/tasks/{archived}/archive").raise_for_status()
    client.post(f"/api/v1/tasks/{deleted}/trash").raise_for_status()

    _, sessions = test_database
    with sessions() as db:
        start_scheduled_tasks(db, datetime(2026, 12, 4, 13, 59))
        assert db.get(Task, date_only).status == "in_progress"
        assert db.get(Task, timed).status == "todo"
    with sessions() as db:
        start_scheduled_tasks(db, datetime(2026, 12, 4, 14))
        assert db.get(Task, timed).status == "in_progress"
        assert db.get(Task, timed).priority == "high"
        assert all(db.get(Task, key).status == "todo" for key in (due_only, archived, deleted))
        assert db.get(Task, cancelled).status == "cancelled"

    client.patch(f"/api/v1/tasks/{timed}", json={"status": "todo"}).raise_for_status()
    with sessions() as db:
        start_scheduled_tasks(db, datetime(2026, 12, 4, 15))
        assert db.get(Task, timed).status == "todo"
    client.patch(f"/api/v1/tasks/{timed}", json={"start_time": "14:30"}).raise_for_status()
    with sessions() as db:
        start_scheduled_tasks(db, datetime(2026, 12, 4, 15))
        assert db.get(Task, timed).status == "in_progress"
        assert db.get(Task, timed).priority == "high"


def test_reorder_tasks_keeps_hidden_tasks_and_edit_timestamps(client):
    day = "2026-12-04"

    def create(title):
        response = client.post("/api/v1/tasks", json={"title": title, "due_date": day})
        assert response.status_code == 201, response.text
        return response.json()

    first = create("Match A")
    hidden = create("Hidden")
    second = create("Match B")
    response = client.patch(
        f"/api/v1/tasks/{first['id']}/order",
        json={"target_id": second["id"], "placement": "before"},
    )
    assert response.status_code == 200, response.text
    tasks = client.get("/api/v1/tasks").json()["items"]
    assert [task["id"] for task in tasks] == [first["id"], second["id"], hidden["id"]]
    assert {task["updated_at"] for task in tasks} == {
        task["updated_at"] for task in (first, hidden, second)
    }
    daily = client.get(f"/api/v1/work/daily?date={day}").json()["tasks"]
    assert [task["id"] for task in daily] == [task["id"] for task in tasks]
    response = client.patch(
        f"/api/v1/tasks/{second['id']}/order",
        json={"target_id": None, "status": "completed"},
    )
    assert response.json()["completed_at"]
    response = client.patch(
        f"/api/v1/tasks/{first['id']}/order",
        json={"target_id": second["id"], "status": "todo"},
    )
    assert response.status_code == 409


def test_notes_heatmap_and_draft_removal(client):
    day = date.today()
    previous = day - timedelta(days=1)
    api = "/api/v1"
    task_response = client.post(f"{api}/tasks", json={"title": "Finished", "status": "completed"})
    assert task_response.status_code == 201, task_response.text
    log_response = client.post(f"{api}/work/logs", json={
        "title": "Lab work", "log_date": previous.isoformat(), "work_type": "research"
    })
    assert log_response.status_code == 201, log_response.text
    payload = {
        "content": "  Idea for a control experiment  ",
        "note_date": previous.isoformat(),
        "research_field": "Optical sensing",
    }
    response = client.post(f"{api}/notes", json=payload)
    assert response.status_code == 201, response.text
    note = response.json()
    assert note["content"] == payload["content"].strip()
    assert client.get(f"{api}/notes?q=optical").json()["total"] == 1
    assert client.post(f"{api}/notes", json=payload | {"content": " "}).status_code == 422
    response = client.get(f"{api}/work/analytics/heatmap?end={day}")
    assert response.status_code == 200, response.text
    points = response.json()
    assert len(points) == 84
    assert points[-1]["tasks_completed"] == 1
    assert points[-2] == {"date": previous.isoformat(), "tasks_completed": 0, "work_logs": 1, "notes": 1}
    assert client.patch(f"{api}/notes/{note['id']}", json=payload | {
        "note_date": day.isoformat()
    }).json()["note_date"] == day.isoformat()
    assert client.delete(f"{api}/notes/{note['id']}").status_code == 204
    assert client.get(f"{api}/notes?q=optical").json()["total"] == 0

    def draft():
        response = client.post(f"{api}/work/reports/daily/generate", json={
            "date": day.isoformat(), "language": "en-US"
        })
        assert response.status_code == 201, response.text
        return response.json()["id"]

    first = draft()
    assert client.delete(f"{api}/work/reports/{first}").status_code == 204
    assert client.get(f"{api}/work/reports/{first}").status_code == 404
    confirmed = draft()
    client.post(f"{api}/work/reports/{confirmed}/confirm").raise_for_status()
    assert client.delete(f"{api}/work/reports/{confirmed}").status_code == 409
    assert client.get(f"{api}/work/reports/{confirmed}").json()["status"] == "confirmed"


def test_note_accepts_empty_body_with_a_title_and_linked_file(client):
    api = "/api/v1"
    payload = {"title": "Measurement file", "content": "", "note_date": date.today().isoformat()}
    created = client.post(f"{api}/notes", json=payload)
    assert created.status_code == 201, created.text
    note = created.json()
    assert note["content"] == ""
    assert client.patch(f"{api}/notes/{note['id']}", json=payload | {"title": " "}).status_code == 422

    upload = client.post(
        f"{api}/attachments/upload",
        files={"file": ("measurement.csv", b"x,y\n1,2\n", "text/csv")},
        data={"resource_type": "note", "resource_id": note["id"]},
    )
    assert upload.status_code == 201, upload.text
    linked = client.get(f"{api}/attachments", params={"resource_type": "note", "resource_id": note["id"]})
    assert [item["id"] for item in linked.json()["items"]] == [upload.json()["id"]]
    assert client.get(f"{api}/notes/{note['id']}").json()["title"] == payload["title"]


def test_venue_filters_use_secondary_fields_and_system_categories(client):
    api = "/api/v1/venues"
    conference = client.post(f"{api}/conferences", json={
        "full_name": "Research Conference", "short_name": "ResCon",
        "primary_field": "Engineering", "research_fields": ["Optics", "Signal Processing"],
    })
    assert conference.status_code == 201, conference.text
    assert "Optics" in client.get(f"{api}/conferences/facets").json()["research_fields"]
    assert client.get(f"{api}/conferences?research_field=Optics").json()["total"] == 1
    assert client.get(f"{api}/conferences?research_field=Opt").json()["total"] == 0
    journal = client.post(f"{api}/journals", json={
        "journal_name": "Journal of Research", "primary_field": "Physics",
        "research_fields": ["Optics", "Photonics"],
    })
    assert journal.status_code == 201, journal.text
    response = client.post(f"{api}/journals/{journal.json()['id']}/evaluations", json={
        "ranking_system": "cas", "ranking_category": "一区", "ranking_year": 2025
    })
    assert response.status_code == 201, response.text
    facets = client.get(f"{api}/journals/facets").json()
    assert "Photonics" in facets["research_fields"]
    assert facets["ranking_categories_by_system"]["cas"] == ["1区", "2区", "3区", "4区"]
    query = {"research_field": "Photonics", "ranking_system": "cas", "ranking_category": "1区"}
    assert client.get(f"{api}/journals", params=query).json()["total"] == 1


def test_completed_task_recovery_time_and_calendar(client):
    day = date.today()
    start = datetime.now() - timedelta(minutes=42)
    task = client.post("/api/v1/tasks", json={
        "title": "Calendar history", "start_date": start.date().isoformat(),
        "start_time": start.strftime("%H:%M"), "due_date": (day + timedelta(days=1)).isoformat()
    }).json()
    url = f"/api/v1/tasks/{task['id']}"
    completed = client.patch(url, json={"status": "completed"}).json()
    assert completed["archived_at"] and completed["completed_at"]
    assert completed["actual_minutes"] in (42, 43)
    params = {"scope": "calendar", "date_from": day.isoformat(), "date_to": day.isoformat()}
    assert client.get("/api/v1/tasks", params=params).json()["total"] == 1
    assert client.get("/api/v1/tasks").json()["total"] == 0
    client.post(url + "/trash").raise_for_status()
    assert client.get("/api/v1/tasks", params=params).json()["total"] == 0
    assert client.get("/api/v1/trash").json()["items"][0]["resource"] == "tasks"
    client.post(f"/api/v1/trash/recovery/tasks/{task['id']}").raise_for_status()
    assert client.get(url).json()["archived_at"] == completed["archived_at"]
    client.patch(url, json={"status": "todo"}).raise_for_status()
    client.put("/api/v1/settings/general.auto_archive_completed", json={"value": False}).raise_for_status()
    completed = client.patch(url, json={"status": "completed", "actual_minutes": 8}).json()
    assert completed["archived_at"] is None and completed["actual_minutes"] == 8


def test_unified_trash_restores_note_and_attachment_bytes(client):
    note = client.post("/api/v1/notes", json={"content": "Recover note", "note_date": date.today().isoformat()}).json()
    url = "/api/v1/attachments/upload"
    response = client.post(url, files={"file": ("evidence.txt", b"sample", "text/plain")})
    response.raise_for_status()
    file_id = response.json()["id"]
    client.delete(f"/api/v1/attachments/{file_id}").raise_for_status()
    client.delete(f"/api/v1/notes/{note['id']}").raise_for_status()
    page = client.get("/api/v1/trash").json()
    assert {item["resource"] for item in page["items"]} == {"notes", "attachments"}
    for item in page["items"]:
        client.post(f"/api/v1/trash/recovery/{item['resource']}/{item['id']}").raise_for_status()
    assert client.get(f"/api/v1/notes/{note['id']}").json()["content"] == "Recover note"
    assert client.get(f"/api/v1/attachments/{file_id}/download").content == b"sample"

import hashlib
from datetime import date, timedelta


def create_project(client, name: str = "Planner project") -> dict:
    response = client.post(
        "/api/v1/projects",
        json={
            "name": name,
            "description": "General research workflow",
            "category": "Research",
            "status": "active",
            "start_date": "2026-11-10",
            "deadline": "2026-12-20",
            "color": "#5B67D8",
            "progress": 10,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_task(client, project_id: str, **overrides) -> dict:
    payload = {
        "title": "Prepare experimental analysis",
        "description": "Use persisted planning data.",
        "project_id": project_id,
        "status": "todo",
        "priority": "high",
        "start_date": "2026-11-12",
        "due_date": "2026-11-12",
        "start_time": "09:30",
        "end_time": "11:00",
        "planned_minutes": 90,
        "tags": ["analysis"],
    }
    payload.update(overrides)
    response = client.post("/api/v1/tasks", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_planner_task_goal_log_and_report_flow(client) -> None:
    project = create_project(client)
    task = create_task(client, project["id"])
    assert task["start_time"] == "09:30"
    assert task["planned_minutes"] == 90

    rescheduled = client.post(
        f"/api/v1/tasks/{task['id']}/reschedule",
        json={"new_date": "2026-11-13", "reason": "Waiting for calibration data"},
    )
    assert rescheduled.status_code == 200, rescheduled.text
    assert rescheduled.json()["due_date"] == "2026-11-13"
    assert rescheduled.json()["original_due_date"] == "2026-11-12"
    history = client.get(f"/api/v1/tasks/{task['id']}/history")
    assert history.status_code == 200
    assert history.json()[0]["reason"] == "Waiting for calibration data"

    goal_response = client.post(
        "/api/v1/work/weekly-goals",
        json={
            "title": "Complete analysis preparation",
            "description": "Finish the first reproducible analysis pass.",
            "project_id": project["id"],
            "week_start": "2026-11-09",
            "due_date": "2026-11-15",
            "priority": "high",
            "status": "in_progress",
            "task_ids": [task["id"], task["id"]],
        },
    )
    assert goal_response.status_code == 201, goal_response.text
    goal = goal_response.json()
    assert goal["task_ids"] == [task["id"]]
    assert goal["task_count"] == 1

    completed = client.patch(
        f"/api/v1/tasks/{task['id']}",
        json={"status": "completed", "actual_minutes": 80},
    )
    assert completed.status_code == 200
    goal_after = client.get(f"/api/v1/work/weekly-goals/{goal['id']}").json()
    assert goal_after["completed_task_count"] == 1
    assert goal_after["progress_percent"] == 100

    log_response = client.post(
        "/api/v1/work/logs",
        json={
            "title": "Analysis preparation session",
            "log_date": "2026-11-12",
            "content": "Validated the input schema and prepared the analysis notebook.",
            "work_type": "data_processing",
            "project_id": project["id"],
            "duration_minutes": 80,
            "achievements": "A reproducible preprocessing notebook was completed.",
            "problems": "One input field had inconsistent null encoding.",
            "solutions": "Normalized nulls before analysis.",
            "unfinished_items": "Run the full validation pass.",
            "next_plan": "Run the validation pass tomorrow.",
            "task_ids": [task["id"]],
            "tags": ["preprocessing"],
        },
    )
    assert log_response.status_code == 201, log_response.text
    log = log_response.json()
    assert log["task_ids"] == [task["id"]]
    assert log["duration_minutes"] == 80

    daily = client.get("/api/v1/work/daily?date=2026-11-12")
    assert daily.status_code == 200
    assert daily.json()["summary"]["recorded_minutes"] == 80
    assert daily.json()["logs"][0]["title"] == "Analysis preparation session"

    report_response = client.post(
        "/api/v1/work/reports/daily/generate",
        json={"date": "2026-11-12", "language": "en-US"},
    )
    assert report_response.status_code == 201, report_response.text
    report = report_response.json()
    assert report["status"] == "draft"
    assert "A reproducible preprocessing notebook was completed." in report["body_markdown"]
    assert "Analysis preparation session" in report["body_markdown"]

    client.patch(
        f"/api/v1/work/logs/{log['id']}",
        json={"content": "Updated source content after report generation."},
    )
    stale_report = client.get(f"/api/v1/work/reports/{report['id']}")
    assert stale_report.status_code == 200
    assert stale_report.json()["is_stale"] is True

    confirmed = client.post(f"/api/v1/work/reports/{report['id']}/confirm")
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "confirmed"

    edited = client.patch(
        f"/api/v1/work/reports/{report['id']}",
        json={
            "title": "Reviewed daily report",
            "body_markdown": report["body_markdown"] + "\nReviewed by the researcher.\n",
        },
    )
    assert edited.status_code == 200
    assert edited.json()["status"] == "draft"
    assert edited.json()["confirmed_at"] is None
    versions = client.get(f"/api/v1/work/reports/{report['id']}/versions")
    assert versions.status_code == 200
    assert len(versions.json()) == 2

    markdown_export = client.get(
        f"/api/v1/work/reports/{report['id']}/export?format=markdown"
    )
    assert markdown_export.status_code == 200
    assert b"Reviewed by the researcher." in markdown_export.content
    docx_export = client.get(f"/api/v1/work/reports/{report['id']}/export?format=docx")
    assert docx_export.status_code == 200
    assert docx_export.content.startswith(b"PK")


def test_attachment_optional_multi_link_version_and_report_protection(client) -> None:
    project = create_project(client, "Attachment project")
    task = create_task(client, project["id"])
    content = "alpha,beta\n1,2\n".encode("utf-8")
    upload = client.post(
        "/api/v1/attachments/upload",
        files={"file": ("研究 结果.unknown", content, "application/octet-stream")},
        data={
            "category": "processed_data",
            "stage": "in_progress",
            "project_id": project["id"],
            "resource_type": "task",
            "resource_id": task["id"],
        },
    )
    assert upload.status_code == 201, upload.text
    attachment = upload.json()
    assert attachment["original_filename"] == "研究 结果.unknown"
    assert attachment["sha256"] == hashlib.sha256(content).hexdigest()
    assert {link["resource_type"] for link in attachment["links"]} == {
        "project",
        "task",
    }

    log = client.post(
        "/api/v1/work/logs",
        json={
            "title": "Attachment-backed session",
            "log_date": "2026-11-12",
            "work_type": "experiment",
            "project_id": project["id"],
            "task_ids": [task["id"]],
        },
    ).json()
    linked = client.post(
        f"/api/v1/attachments/{attachment['id']}/links",
        json={"resource_type": "work_log", "resource_id": log["id"]},
    )
    assert linked.status_code == 201

    download = client.get(f"/api/v1/attachments/{attachment['id']}/download")
    assert download.status_code == 200
    assert hashlib.sha256(download.content).hexdigest() == attachment["sha256"]

    version_content = b"alpha,beta\n1,3\n"
    version = client.post(
        f"/api/v1/attachments/{attachment['id']}/versions",
        files={"file": ("processed-v2.csv", version_content, "text/csv")},
        data={"version_note": "Corrected validation row"},
    )
    assert version.status_code == 200, version.text
    assert version.json()["current_version"] == 2
    assert len(version.json()["versions"]) == 2

    rejected_delete = client.delete(f"/api/v1/attachments/{attachment['id']}")
    assert rejected_delete.status_code == 409
    assert rejected_delete.json()["code"] == "ATTACHMENT_HAS_LINKS"

    report = client.post(
        "/api/v1/work/reports/daily/generate",
        json={"date": "2026-11-12", "language": "zh-CN"},
    ).json()
    assert any(
        item["id"] == attachment["id"] for item in report["attachments"]
    )
    client.post(
        f"/api/v1/attachments/{attachment['id']}/versions",
        files={"file": ("processed-v3.csv", b"alpha,beta\n1,4\n", "text/csv")},
        data={"version_note": "Post-report correction"},
    )
    stale = client.get(f"/api/v1/work/reports/{report['id']}")
    assert stale.status_code == 200
    assert stale.json()["is_stale"] is True
    report_delete = client.delete(f"/api/v1/attachments/{attachment['id']}?force=true")
    assert report_delete.status_code == 409
    assert report_delete.json()["code"] == "ATTACHMENT_REPORT_REFERENCE"


def test_attachment_blocks_path_traversal_and_redirects_unknown_type(client) -> None:
    content = b"unknown payload"
    response = client.post(
        "/api/v1/attachments/upload",
        files={"file": ("../../special.$$$", content, "application/octet-stream")},
    )
    assert response.status_code == 201, response.text
    item = response.json()
    assert "/" not in item["original_filename"]
    assert item["category"] == "research_materials"
    download = client.get(item["download_url"])
    assert download.status_code == 200
    assert download.content == content


def test_work_analytics_use_only_persisted_records(client) -> None:
    project = create_project(client, "Analytics project")
    task = create_task(
        client,
        project["id"],
        due_date=date.today().isoformat(),
        start_date=date.today().isoformat(),
    )
    client.patch(f"/api/v1/tasks/{task['id']}", json={"status": "completed"})
    client.post(
        "/api/v1/work/logs",
        json={
            "title": "Measured work",
            "log_date": date.today().isoformat(),
            "work_type": "research",
            "duration_minutes": 45,
            "project_id": project["id"],
        },
    )
    overview = client.get("/api/v1/work/analytics/overview")
    assert overview.status_code == 200
    payload = overview.json()
    assert payload["task_total"] == 1
    assert payload["task_completed"] == 1
    assert payload["recorded_minutes"] == 45

    trends = client.get("/api/v1/work/analytics/trends?granularity=day")
    assert trends.status_code == 200
    assert any(
        point["tasks_completed"] == 1 and point["recorded_minutes"] == 45
        for point in trends.json()
    )


def test_analytics_task_details_match_summary_groups(client) -> None:
    project = create_project(client)
    today = date.today()
    yesterday = today - timedelta(days=1)
    overdue = create_task(client, project["id"], start_date=None, due_date=yesterday.isoformat())
    cancelled = create_task(
        client, project["id"], status="cancelled", start_date=None, due_date=yesterday.isoformat()
    )
    completed = create_task(
        client, project["id"], start_date=None, due_date=(today - timedelta(days=7)).isoformat()
    )
    response = client.patch(f"/api/v1/tasks/{completed['id']}", json={"status": "completed"})
    assert response.status_code == 200
    outside = create_task(
        client, project["id"], start_date=None, due_date=(today + timedelta(days=7)).isoformat()
    )
    params = {"start": yesterday.isoformat(), "end": today.isoformat()}
    summary = client.get("/api/v1/work/analytics/overview", params=params).json()

    expected = {
        "all": {overdue["id"], cancelled["id"], completed["id"]},
        "completed": {completed["id"]},
        "incomplete": {overdue["id"], cancelled["id"]},
        "overdue": {overdue["id"]},
    }
    for group, task_ids in expected.items():
        response = client.get("/api/v1/work/analytics/tasks", params={**params, "group": group})
        assert response.status_code == 200
        rows = {task["id"] for task in response.json()}
        assert rows == task_ids
        assert outside["id"] not in rows
        assert len(rows) == summary["task_total" if group == "all" else f"task_{group}"]


def test_venue_deadline_can_create_planner_task_with_source(client) -> None:
    project = create_project(client, "Venue-linked project")
    conference = client.post(
        "/api/v1/venues/conferences",
        json={
            "full_name": "Interdisciplinary Research Conference",
            "short_name": "IRC",
            "acronym": "IRC",
            "research_fields": ["Interdisciplinary research"],
            "paper_deadline": "2026-12-01",
            "official_website": "https://example.org/irc",
            "source_name": "Manual entry",
            "verification_status": "verified",
        },
    )
    assert conference.status_code == 201, conference.text
    response = client.post(
        "/api/v1/tasks/from-venue-deadline",
        json={
            "source_type": "conference",
            "source_id": conference.json()["id"],
            "deadline_kind": "paper",
            "deadline_date": "2026-12-01",
            "project_id": project["id"],
        },
    )
    assert response.status_code == 201, response.text
    task = response.json()
    assert task["due_date"] == "2026-12-01"
    assert task["venue_source_type"] == "conference"
    assert task["venue_source_id"] == conference.json()["id"]

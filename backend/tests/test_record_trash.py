from datetime import date, timedelta


API = "/api/v1"


def create(client, path, payload):
    response = client.post(API + path, json=payload)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_project_trash_preserves_archive_state_tasks_and_attachment(client):
    project_id = create(client, "/projects", {"name": "Deletion candidate", "status": "active"})
    project_url = f"{API}/projects/{project_id}"
    trash_url = f"{API}/trash/projects/{project_id}"
    task_id = create(client, "/tasks", {"title": "Independent task", "project_id": project_id})
    upload = client.post(
        f"{API}/attachments/upload",
        files={"file": ("evidence.txt", b"measurement", "text/plain")},
        data={"project_id": project_id, "resource_type": "task", "resource_id": task_id},
    )
    assert upload.status_code == 201, upload.text
    attachment_url = f"{API}/attachments/{upload.json()['id']}"

    assert client.delete(trash_url).json()["code"] == "RECORD_NOT_TRASHED"
    assert client.post(trash_url).status_code == 204
    assert client.get(project_url).status_code == 404
    assert client.get(f"{API}/projects").json()["total"] == 0
    assert client.get(f"{API}/search", params={"q": "Deletion candidate"}).json()["items"] == []
    assert client.post(f"{API}/tasks", json={"title": "New task", "project_id": project_id}).status_code == 422
    assert client.get(attachment_url).status_code == 200
    first_entry = client.get(f"{API}/trash/projects").json()["items"][0]
    assert first_entry["id"] == project_id
    assert client.post(trash_url).status_code == 204
    assert client.get(f"{API}/trash/projects").json()["items"] == [first_entry]

    assert client.post(f"{trash_url}/restore").status_code == 204
    assert client.get(project_url).json()["status"] == "active"
    assert client.delete(project_url).status_code == 204
    assert client.post(trash_url).status_code == 204
    assert client.get(f"{API}/projects?status=archived").json()["total"] == 0
    assert client.post(f"{trash_url}/restore").status_code == 204
    assert client.get(f"{API}/projects?status=archived").json()["total"] == 1
    assert client.post(trash_url).status_code == 204
    assert client.delete(trash_url).status_code == 204
    assert client.get(f"{API}/tasks/{task_id}").json()["project_id"] is None
    attachment = client.get(attachment_url).json()
    assert attachment["project_id"] is None
    assert [link["resource_type"] for link in attachment["links"]] == ["task"]
    assert client.get(f"{attachment_url}/download").content == b"measurement"
    assert client.post(f"{trash_url}/restore").status_code == 404


def test_archived_goal_can_be_deleted_and_restored(client):
    day = date.today()
    week = day - timedelta(days=day.weekday())
    task_id = create(client, "/tasks", {"title": "Goal task"})
    goal_id = create(
        client, "/work/weekly-goals",
        {"title": "Weekly goal candidate", "week_start": str(week), "task_ids": [task_id]},
    )
    goal_url = f"{API}/work/weekly-goals/{goal_id}"
    trash_url = f"{API}/trash/weekly-goals/{goal_id}"
    assert client.delete(goal_url).status_code == 204
    scope_url = f"{API}/trash/weekly-goals?scope=archived"
    assert client.get(scope_url).json()["items"][0]["id"] == goal_id
    assert client.post(trash_url).status_code == 204
    assert client.get(scope_url).json()["total"] == 0
    assert client.get(f"{API}/work/weekly-goals").json() == []
    assert client.post(f"{trash_url}/restore").status_code == 204
    assert client.get(scope_url).json()["total"] == 1
    assert client.post(trash_url).status_code == 204
    assert client.delete(trash_url).status_code == 204
    assert client.get(f"{API}/tasks/{task_id}").status_code == 200


def test_trashed_work_log_is_hidden_and_report_source_cannot_be_purged(client):
    day = str(date.today())
    log_id = create(client, "/work/logs", {"title": "Report source", "log_date": day})
    generated = client.post(f"{API}/work/reports/daily/generate", json={"date": day})
    assert generated.status_code == 201, generated.text
    report_url = f"{API}/work/reports/{generated.json()['id']}"
    assert client.post(f"{report_url}/confirm").status_code == 200
    trash_url = f"{API}/trash/work-logs/{log_id}"
    assert client.post(trash_url).status_code == 204
    assert client.get(f"{API}/work/logs").json()["total"] == 0
    assert client.get(f"{API}/search", params={"q": "Report source"}).json()["items"] == []
    selected_day = next(
        point for point in client.get(f"{API}/work/analytics/heatmap?end={day}").json()
        if point["date"] == day
    )
    assert selected_day["work_logs"] == 0
    rejected = client.delete(trash_url)
    assert rejected.status_code == 409
    assert rejected.json()["code"] == "WORK_LOG_REPORT_LINKED"
    assert log_id in client.get(report_url).json()["source_log_ids"]
    assert client.post(f"{trash_url}/restore").status_code == 204
    assert client.get(f"{API}/work/logs").json()["items"][0]["id"] == log_id

    standalone = create(client, "/work/logs", {"title": "Standalone log", "log_date": day})
    standalone_url = f"{API}/trash/work-logs/{standalone}"
    assert client.post(standalone_url).status_code == 204
    assert client.delete(standalone_url).status_code == 204
    assert client.get(f"{API}/trash/work-logs").json()["total"] == 0


def test_project_archive_counts_and_restore_status(client):
    client.put(f"{API}/settings/general.auto_archive_completed", json={"value": False}).raise_for_status()
    current = create(client, "/projects", {"name": "New", "status": "completed"})
    legacy = create(client, "/projects", {"name": "Old", "status": "archived"})
    current_path = f"{API}/projects/{current}"
    legacy_path = f"{API}/projects/{legacy}"
    assert client.get(f"{API}/projects/counts").json() == {"unarchived": 1, "archived": 1}
    assert client.delete(current_path).status_code == 204
    assert client.delete(current_path).status_code == 204
    assert client.get(current_path).json()["archive_previous_status"] == "completed"
    assert client.get(f"{API}/projects?status=all").json()["items"] == []
    assert client.get(f"{API}/projects/counts").json() == {"unarchived": 0, "archived": 2}
    assert client.get(f"{API}/demo-data").json()["can_bootstrap"] is False
    assert client.post(f"{API}/trash/projects/{current}").status_code == 204
    assert client.post(f"{current_path}/restore-archive").status_code == 404
    assert client.get(f"{API}/projects/counts").json()["archived"] == 1
    assert client.post(f"{API}/trash/projects/{current}/restore").status_code == 204
    restored = client.post(f"{current_path}/restore-archive", json={"status": "planning"})
    assert restored.status_code == 200
    assert restored.json()["status"] == "completed"
    assert restored.json()["archived_at"] is None
    assert restored.json()["archive_previous_status"] is None
    assert client.post(f"{current_path}/restore-archive").status_code == 409

    no_selection = client.post(f"{legacy_path}/restore-archive")
    assert no_selection.json()["code"] == "PROJECT_RESTORE_STATUS_REQUIRED"
    assert client.post(f"{legacy_path}/restore-archive", json={"status": "archived"}).status_code == 422
    restored = client.post(f"{legacy_path}/restore-archive", json={"status": "on_hold"})
    assert restored.status_code == 200
    assert restored.json()["status"] == "on_hold"
    assert client.get(f"{API}/projects/counts").json() == {"unarchived": 2, "archived": 0}

    edited_archive = client.patch(legacy_path, json={"status": "archived"})
    assert edited_archive.json()["archive_previous_status"] == "on_hold"
    assert client.post(f"{legacy_path}/restore-archive").json()["status"] == "on_hold"


def test_empty_project_trash_across_pages_preserves_newer_and_other_records(client):
    active = create(client, "/projects", {"name": "Active project"})
    archived = create(client, "/projects", {"name": "Archived project", "status": "archived"})
    for index in range(26):
        project = create(client, "/projects", {"name": f"Discarded project {index}"})
        assert client.post(f"{API}/trash/projects/{project}").status_code == 204
    upload = client.post(
        f"{API}/attachments/upload",
        files={"file": ("evidence.txt", b"retained", "text/plain")},
    )
    assert upload.status_code == 201, upload.text
    attachment = f"{API}/attachments/{upload.json()['id']}"
    trashed = client.get(f"{API}/trash/projects?limit=25").json()
    assert len(trashed["items"]) == 25
    assert trashed["total"] == 26
    recent = create(client, "/projects", {"name": "Discarded after confirmation opened"})
    assert client.post(f"{API}/trash/projects/{recent}").status_code == 204
    log = create(client, "/work/logs", {"title": "Other module", "log_date": str(date.today())})
    assert client.post(f"{API}/trash/work-logs/{log}").status_code == 204

    clear = client.delete(f"{API}/trash/projects", params={"through": trashed["snapshot_at"]})
    assert clear.status_code == 200, clear.text
    assert clear.json() == {"deleted_count": 26, "protected_count": 0}
    assert [row["id"] for row in client.get(f"{API}/trash/projects").json()["items"]] == [recent]
    assert client.get(f"{API}/projects/{active}").status_code == 200
    assert client.get(f"{API}/projects/{archived}").json()["status"] == "archived"
    assert client.get(f"{API}/trash/work-logs").json()["total"] == 1
    assert client.get(f"{attachment}/download").content == b"retained"


def test_empty_work_log_trash_keeps_report_sources(client):
    day = str(date.today())
    referenced = create(client, "/work/logs", {"title": "Report source", "log_date": day})
    report = client.post(f"{API}/work/reports/daily/generate", json={"date": day})
    assert report.status_code == 201
    unreferenced = create(client, "/work/logs", {"title": "Disposable log", "log_date": day})
    attachment = client.post(
        f"{API}/attachments/upload",
        files={"file": ("evidence.txt", b"log evidence", "text/plain")},
        data={"resource_type": "work_log", "resource_id": unreferenced},
    )
    assert attachment.status_code == 201
    for log in (referenced, unreferenced):
        assert client.post(f"{API}/trash/work-logs/{log}").status_code == 204
    trash_url = f"{API}/trash/work-logs"
    snapshot = client.get(trash_url).json()
    result = client.delete(trash_url, params={"through": snapshot["snapshot_at"]})
    assert result.status_code == 200, result.text
    assert result.json() == {"deleted_count": 1, "protected_count": 1}
    assert [item["id"] for item in client.get(trash_url).json()["items"]] == [referenced]
    attachment_url = f"{API}/attachments/{attachment.json()['id']}"
    assert client.get(attachment_url).json()["links"] == []
    assert client.get(f"{attachment_url}/download").content == b"log evidence"
    assert client.get(f"{API}/work/reports/{report.json()['id']}").json()["source_log_ids"] == [referenced]
    assert client.post(f"{trash_url}/{referenced}/restore").status_code == 204


def test_workspace_empty_trash_respects_snapshot_and_report_guard(client):
    day = date.today().isoformat()
    live = create(client, "/tasks", {"title": "Live task"})
    archived = create(client, "/tasks", {"title": "Archived task"})
    client.post(f"{API}/tasks/{archived}/archive").raise_for_status()
    task = create(client, "/tasks", {"title": "Deleted task"})
    client.post(f"{API}/tasks/{task}/trash").raise_for_status()
    log = create(client, "/work/logs", {"title": "Report source", "log_date": day})
    client.post(f"{API}/work/reports/daily/generate", json={"date": day}).raise_for_status()
    client.post(f"{API}/trash/work-logs/{log}").raise_for_status()
    note = create(client, "/notes", {"content": "Early deleted note", "note_date": day})
    client.delete(f"{API}/notes/{note}").raise_for_status()
    snapshot = client.get(f"{API}/trash?limit=1").json()
    assert snapshot["total"] == 3
    later = create(client, "/notes", {"content": "Later deleted note", "note_date": day})
    client.delete(f"{API}/notes/{later}").raise_for_status()

    clear = client.delete(f"{API}/trash", params={"through": snapshot["snapshot_at"]})
    assert clear.status_code == 200, clear.text
    assert clear.json() == {"deleted_count": 2, "protected_count": 1}
    assert {row["id"] for row in client.get(f"{API}/trash").json()["items"]} == {log, later}
    assert {row["id"] for row in client.get(f"{API}/tasks").json()["items"]} == {live}
    assert {row["id"] for row in client.get(f"{API}/tasks?scope=archived").json()["items"]} == {archived}


def test_workspace_permanent_delete_checks_same_deleted_version(client):
    note = create(client, "/notes", {"content": "Retry", "note_date": date.today().isoformat()})
    note_url = f"{API}/notes/{note}"
    purge = f"{API}/trash/recovery/notes/{note}"
    client.delete(note_url).raise_for_status()
    first = client.get(f"{API}/trash").json()["items"][0]["changed_at"]
    client.post(purge).raise_for_status()
    assert client.delete(purge, params={"changed_at": first}).json()["code"] == "TRASH_RECORD_CHANGED"
    client.delete(note_url).raise_for_status()
    second = client.get(f"{API}/trash").json()["items"][0]["changed_at"]
    assert client.delete(purge, params={"changed_at": first}).status_code == 409
    assert client.delete(purge, params={"changed_at": second}).status_code == 204
    assert client.post(purge).status_code == 404


def test_workspace_clear_does_not_cascade_to_a_live_special_issue(client):
    journal = create(client, "/venues/journals", {"journal_name": "Trash fixture journal"})
    issue = create(client, "/venues/special-issues", {
        "journal_id": journal, "special_issue_name": "Live research issue"
    })
    journal_url = f"{API}/venues/journals/{journal}"
    issue_url = f"{API}/venues/special-issues/{issue}"
    client.delete(journal_url).raise_for_status()
    first = client.get(f"{API}/trash").json()
    purge = client.delete(f"{API}/trash/recovery/journals/{journal}", params={
        "changed_at": first["items"][0]["changed_at"]
    })
    assert purge.status_code == 409
    assert purge.json()["code"] == "JOURNAL_HAS_RECORDS"
    assert client.delete(f"{API}/trash", params={"through": first["snapshot_at"]}).json() == {
        "deleted_count": 0, "protected_count": 1
    }
    client.post(f"{API}/trash/recovery/journals/{journal}").raise_for_status()
    assert client.get(issue_url).status_code == 200
    client.delete(issue_url).raise_for_status()
    client.delete(journal_url).raise_for_status()
    second = client.get(f"{API}/trash").json()
    assert client.delete(f"{API}/trash", params={"through": second["snapshot_at"]}).json() == {
        "deleted_count": 2, "protected_count": 0
    }


def test_today_task_category_and_bulk_restore_share_scope(client):
    today = date.today()
    yesterday = today - timedelta(days=1)
    current = create(client, "/tasks", {"title": "Due today", "due_date": today.isoformat()})
    yesterday_task = create(client, "/tasks", {"title": "Yesterday", "due_date": yesterday.isoformat()})
    log = create(client, "/work/logs", {"title": "Deleted log", "log_date": today.isoformat()})
    for task in (current, yesterday_task):
        client.post(f"{API}/tasks/{task}/trash").raise_for_status()
    client.post(f"{API}/trash/work-logs/{log}").raise_for_status()
    filters = {"resource": "tasks", "task_date": today.isoformat()}
    snapshot = client.get(f"{API}/trash", params=filters).json()
    assert [item["id"] for item in snapshot["items"]] == [current]
    later = create(client, "/tasks", {"title": "Started today", "start_date": today.isoformat()})
    client.post(f"{API}/tasks/{later}/trash").raise_for_status()
    result = client.post(f"{API}/trash/restore", params={**filters, "through": snapshot["snapshot_at"]})
    assert result.json() == {"restored_count": 1, "skipped_count": 0}
    assert {item["id"] for item in client.get(f"{API}/trash").json()["items"]} == {yesterday_task, later, log}
    remaining = client.get(f"{API}/trash", params=filters).json()
    assert client.delete(f"{API}/trash", params={**filters, "through": remaining["snapshot_at"]}).json() == {
        "deleted_count": 1, "protected_count": 0,
    }
    assert {item["id"] for item in client.get(f"{API}/trash").json()["items"]} == {yesterday_task, log}


def test_archive_batch_moves_snapshot_and_restores_archive_state(client):
    day = date.today().isoformat()
    completed = create(client, "/tasks", {"title": "Finished", "status": "completed", "due_date": day})
    completed_url = f"{API}/tasks/{completed}"
    original = client.get(completed_url).json()
    assert original["archived_at"] and original["completed_at"]
    active = create(client, "/tasks", {"title": "Unarchived"})
    batch_url = f"{API}/trash/archived/tasks"
    snapshot = client.get(batch_url).json()
    assert snapshot["total"] == 1
    late_archive = create(client, "/tasks", {"title": "Later archive", "status": "completed"})
    assert client.post(batch_url, params={"through": snapshot["snapshot_at"]}).json() == {"moved_count": 1}
    assert client.get(completed_url).status_code == 404
    assert client.get(f"{API}/tasks/{active}").status_code == 200
    assert client.get(f"{API}/tasks/{late_archive}").status_code == 200
    trash = client.get(f"{API}/trash?resource=tasks").json()
    assert client.post(f"{API}/trash/restore", params={"through": trash["snapshot_at"], "resource": "tasks"}).json() == {
        "restored_count": 1, "skipped_count": 0,
    }
    assert client.get(completed_url).json()["archived_at"] == original["archived_at"]
    assert completed in {task["id"] for task in client.get(
        f"{API}/tasks", params={"scope": "calendar", "date_from": day, "date_to": day}
    ).json()["items"]}


def test_work_log_archive_scope_and_counts_preserve_lifecycle(client):
    day = date.today().isoformat()
    active_id = create(client, "/work/logs", {"title": "Active optics log", "log_date": day})
    archived_id = create(client, "/work/logs", {"title": "Archived optics log", "log_date": day})
    archived_url = f"{API}/work/logs/{archived_id}"
    client.delete(archived_url).raise_for_status()

    assert client.get(f"{API}/work/logs/counts").json() == {"active": 1, "archived": 1}
    assert [row["id"] for row in client.get(f"{API}/work/logs").json()["items"]] == [active_id]
    archived = client.get(f"{API}/work/logs", params={"scope": "archived", "q": "optics", "limit": 1}).json()
    assert archived["total"] == 1
    assert [row["id"] for row in archived["items"]] == [archived_id]
    assert client.get(archived_url).status_code == 404

    trash_url = f"{API}/trash/work-logs/{archived_id}"
    client.post(trash_url).raise_for_status()
    assert client.get(f"{API}/work/logs/counts").json() == {"active": 1, "archived": 0}
    client.post(f"{trash_url}/restore").raise_for_status()
    assert client.get(f"{API}/work/logs/counts").json() == {"active": 1, "archived": 1}
    assert client.get(f"{API}/work/logs?scope=invalid").status_code == 422


def test_board_keeps_completed_archived_tasks_and_allows_reopen(client):
    finished = create(client, "/tasks", {"title": "Done on board", "status": "completed"})
    manual_archive = create(client, "/tasks", {"title": "Archived without completing"})
    client.post(f"{API}/tasks/{manual_archive}/archive").raise_for_status()
    board_url = f"{API}/tasks?scope=board"
    assert [row["id"] for row in client.get(board_url).json()["items"]] == [finished]
    assert not client.get(f"{API}/tasks?scope=active").json()["items"]

    finished_url = f"{API}/tasks/{finished}"
    before = client.get(finished_url).json()
    restored = client.post(finished_url + "/restore-archive").json()
    assert restored["status"] == "completed" and restored["archived_at"] is None
    assert restored["completed_at"] == before["completed_at"]
    assert restored["actual_minutes"] == before["actual_minutes"]
    saved = client.patch(finished_url, json={"status": "completed", "description": "Kept complete"}).json()
    assert saved["archived_at"] is None and saved["completed_at"] == before["completed_at"]

    reopened = client.patch(finished_url, json={"status": "todo"}).json()
    assert reopened["status"] == "todo" and reopened["archived_at"] is None
    client.patch(finished_url, json={"status": "completed"}).raise_for_status()
    client.post(finished_url + "/trash").raise_for_status()
    assert not client.get(board_url).json()["items"]


def test_project_completion_archive_and_completed_filter(client):
    project = create(client, "/projects", {"name": "Ready to complete", "status": "active"})
    incomplete = create(client, "/projects", {"name": "Still active", "status": "active"})
    direct = create(client, "/projects", {"name": "Created complete", "status": "completed"})
    client.delete(f"{API}/projects/{incomplete}").raise_for_status()

    url = f"{API}/projects/{project}"
    completed = client.patch(url, json={"status": "completed"}).json()
    assert completed["status"] == "archived"
    assert completed["archive_previous_status"] == "completed" and completed["archived_at"]
    completed_url = f"{API}/projects?status=completed"
    assert {row["id"] for row in client.get(completed_url).json()["items"]} == {project, direct}
    assert not client.get(f"{API}/projects?status=all").json()["items"]

    repeated = client.patch(url, json={"status": "completed"}).json()
    assert repeated["archived_at"] == completed["archived_at"]
    restored = client.post(url + "/restore-archive").json()
    assert restored["status"] == "completed" and restored["archived_at"] is None
    saved = client.patch(url, json={"status": "completed", "description": "Final notes"}).json()
    assert saved["status"] == "completed" and saved["archived_at"] is None
    assert {row["id"] for row in client.get(completed_url).json()["items"]} == {project, direct}

    client.patch(url, json={"status": "active"}).raise_for_status()
    recompleted = client.patch(url, json={"status": "completed"}).json()
    assert recompleted["archive_previous_status"] == "completed" and recompleted["archived_at"]
    client.post(f"{API}/trash/projects/{project}").raise_for_status()
    assert {row["id"] for row in client.get(completed_url).json()["items"]} == {direct}

    client.put(f"{API}/settings/general.auto_archive_completed", json={"value": False}).raise_for_status()
    client.post(f"{API}/projects/{incomplete}/restore-archive").raise_for_status()
    unarchived = client.patch(f"{API}/projects/{incomplete}", json={"status": "completed"}).json()
    assert unarchived["status"] == "completed" and unarchived["archived_at"] is None

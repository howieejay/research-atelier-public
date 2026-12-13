# API Contract

Base path: `/api/v1`

## Health

### `GET /health`

Returns additive service, database, and attachment-storage status:

```json
{
  "status": "ok",
  "database": "ok",
  "storage": "ok",
  "version": "0.1.0",
  "app_name": "Research Atelier"
}
```

HTTP `200` is returned for both `ok` and `degraded` so the frontend can distinguish a database or storage failure from an unreachable backend.

## Dashboard

### `GET /dashboard`

Returns:

- `summary`: active projects, pending tasks, literature count, experiment count.
- `recent_projects`: five recently updated projects.
- `today_tasks`: incomplete tasks due today.
- `upcoming_deadlines`: incomplete tasks due in the next seven days.
- `recent_experiments`: five recently updated experiments.
- `recent_literature`: four recently updated literature records.
- `recent_datasets`: four recently updated dataset records.
- `activity`: seven dated entries derived from persisted creation/completion timestamps.
- `has_activity`: `false` only when every activity count is zero.

## Projects

- `GET /projects?q=&status=&sort=&order=&limit=&offset=`
- `POST /projects`
- `GET /projects/{project_id}`
- `PATCH /projects/{project_id}`
- `DELETE /projects/{project_id}` — archives by default.
- `GET /projects/counts` returns `{unarchived,archived}` excluding Trash. The default list and `status=all` return the unarchived scope. `status=archived` returns the separate archive.
- `POST /projects/{project_id}/restore-archive` returns the restored project. The saved `archive_previous_status` takes precedence. If it is null, supply a working `status` of `planning`, `active`, `on_hold`, or `completed`. Returns 409 when the project is outside Archived or the legacy status selection is missing.

### Recoverable deletion

- `GET /trash/{resource}?scope=trash&limit=50&offset=0` returns `{items,total,limit,offset,snapshot_at}`. Rows contain `id`, `title`, and `changed_at`. Use `scope=archived` to list archived records still outside Trash.
- `POST /trash/{resource}/{id}` moves a current or archived record to Trash. `POST /trash/{resource}/{id}/restore` clears its deletion timestamp and retains its prior archive state. Both return 204.
- `DELETE /trash/{resource}/{id}` permanently removes a trashed record after explicit user confirmation. It returns 409 for a live record or a work log linked to a report, and 404 when the record does not exist.
- `DELETE /trash/{resource}?through={snapshot_at}` permanently clears eligible records across all pages of that resource's Trash. Records moved to Trash after the snapshot and report-linked work logs remain. Returns `{deleted_count,protected_count}`.
- Supported resources are `projects`, `weekly-goals`, and `work-logs`. Archive endpoints keep their existing semantics. Normal lists, search, and live aggregate sources exclude trashed records. Permanent removal cleans the record's associations. Related records and physical attachments remain available.

Project create fields:

```json
{
  "name": "Interdisciplinary research project",
  "description": "Build a reproducible workflow for a general research question.",
  "category": "Interdisciplinary research",
  "status": "active",
  "start_date": "2026-11-10",
  "deadline": "2027-01-15",
  "color": "#5B67D8",
  "progress": 20
}
```

Validation: name is 1-160 characters; progress is 0-100; deadline cannot precede start date; color must be a six-digit hex value.

## Tasks

- `GET /tasks?q=&project_id=&status=&priority=&view=&limit=&offset=`
- `status=pending` matches `todo` and `in_progress` using the same status group as the Dashboard pending count. The default task scope remains active.
- `POST /tasks`
- `GET /tasks/{task_id}`
- `PATCH /tasks/{task_id}`
- `DELETE /tasks/{task_id}` — archives by default.
- `POST /tasks/{task_id}/archive` — explicitly archives a task.
- `POST /tasks/{task_id}/restore-archive` — restores an archived task to active tasks.
- `POST /tasks/{task_id}/trash` — soft-deletes a task into Trash.
- `POST /tasks/{task_id}/restore` — restores a task from Trash.
- `DELETE /tasks/{task_id}/permanent` — permanently removes a task from Trash.
- `DELETE /tasks/trash` — permanently removes all tasks currently in Trash and returns `deleted_count`.

Task list scope:

- `scope=active` returns non-archived, non-deleted tasks.
- `scope=archived` returns archived tasks that are not deleted.
- `scope=trash` returns soft-deleted tasks.

Task create fields:

```json
{
  "title": "Define research question and analysis plan",
  "description": "Document the hypothesis and validation approach.",
  "project_id": "uuid-or-null",
  "status": "todo",
  "priority": "high",
  "start_date": "2026-11-10",
  "due_date": "2026-11-12",
  "tags": ["analysis", "validation"]
}
```

Status transitions are explicit. Entering `completed` sets `completed_at`; leaving it clears the timestamp. `archived_at` set means the record is excluded by default.
`deleted_at` is an independent soft-delete timestamp. Physical deletion is only allowed after a task is in Trash.
Bulk Trash clearing affects only records with a non-null `deleted_at`; active and archived tasks are preserved.

Planner-compatible task fields are additive and optional:

```json
{
  "start_time": "09:30",
  "end_time": "11:00",
  "planned_minutes": 90,
  "actual_minutes": 75,
  "original_due_date": "2026-11-12",
  "reschedule_count": 1,
  "reschedule_reason": "Waiting for instrument access"
}
```

Task lists additionally accept `date`, `date_from`, and `date_to` for local calendar-date filtering.

### Planner Task Endpoints

- `POST /tasks/{task_id}/reschedule` with `new_date` and optional `reason`
- `GET /tasks/{task_id}/history`
- `POST /tasks/from-venue-deadline`

Rescheduling preserves the original planned date and appends an immutable task-history record.

## Research Planner

- `GET /work/overview?date=&week_start=`
- `GET /work/daily?date=`
- `GET /work/weekly?week_start=`
- `GET /work/weekly-goals?week_start=&project_id=`
- `POST /work/weekly-goals`
- `PATCH /work/weekly-goals/{goal_id}`
- `DELETE /work/weekly-goals/{goal_id}` — archives the goal and preserves linked tasks.
- `GET /work/logs?date=&date_from=&date_to=&project_id=&task_id=&work_type=&tag=&q=`
- `POST /work/logs`
- `GET /work/logs/{log_id}`
- `PATCH /work/logs/{log_id}`
- `DELETE /work/logs/{log_id}` — archives the log and removes only its resource links.

Weekly goals link existing task IDs. A task can belong to more than one goal, but goal progress counts its distinct linked task IDs once.

Work Logs accept `title`, `log_date`, `content`, `work_type`, `project_id`, `duration_minutes`, `achievements`, `problems`, `solutions`, `unfinished_items`, `next_plan`, `task_ids`, `note_ids`, and `tags`.

## Work Reports

- `GET /work/reports?report_type=&status=&limit=&offset=`
- `POST /work/reports/daily/generate` with `date`
- `POST /work/reports/weekly/generate` with `week_start`
- `GET /work/reports/{report_id}`
- `PATCH /work/reports/{report_id}` with `title`, `body_markdown`, or `notes`
- `POST /work/reports/{report_id}/confirm`
- `GET /work/reports/{report_id}/versions`
- `GET /work/reports/{report_id}/export?format=markdown|docx|pdf`

Statuses are `draft`, `reviewed`, `confirmed`, and `archived`. A response includes `is_stale` when source tasks, goals, logs, projects, or attachment links changed after generation. An edit to a confirmed report creates a version and returns it to `draft`.

## Work Analytics

- `GET /work/analytics/overview?start=&end=`
- `GET /work/analytics/trends?start=&end=&granularity=day|week`
- `GET /work/analytics/projects?start=&end=`
- `GET /work/analytics/attachments`

## Research Attachments

- `GET /attachments?q=&project_id=&category=&stage=&extension=&date_from=&date_to=&limit=&offset=`
- `GET /attachments/statistics`
- `POST /attachments/upload` — multipart fields `file`, optional `category`, `stage`, `description`, `notes`, `project_id`
- `GET /attachments/{attachment_id}`
- `PATCH /attachments/{attachment_id}`
- `DELETE /attachments/{attachment_id}?force=false`
- `GET /attachments/{attachment_id}/download`
- `GET /attachments/{attachment_id}/versions`
- `POST /attachments/{attachment_id}/versions` — multipart `file`, optional `version_note`
- `GET /attachments/{attachment_id}/versions/{version_id}/download`
- `GET /attachments/{attachment_id}/links`
- `POST /attachments/{attachment_id}/links` with `resource_type` and `resource_id`
- `DELETE /attachments/{attachment_id}/links/{link_id}`

Attachment responses expose original and display metadata, category, stage, type, size, hash, project, versions, and typed resource links. They never expose the absolute storage path. Deleting a linked report or a confirmed-report attachment must be resolved explicitly; physical deletion is not silently cascaded from another resource.

## Settings

- `GET /settings` — returns grouped system settings.
- `PUT /settings/{key}` — validates and upserts a setting.
- `GET /settings/path-info` — returns managed database and default project root paths.

Allowed Phase 1 keys:

- `general.display_name`
- `general.default_project_root`
- `appearance.theme`
- `ide.vscode_path`
- `ide.pycharm_path`
- `ide.default_ide`

## Storage Locations

- `GET /storage-locations`
- `POST /storage-locations`
- `PATCH /storage-locations/{location_id}`
- `DELETE /storage-locations/{location_id}`
- `POST /storage-locations/{location_id}/validate`
- `POST /storage-locations/validate-path`
- `POST /storage-locations/pick-directory`

Storage types: `projects`, `literature`, `datasets`, `experiments`, `notes`, `backups`.

## Python Environments

- `GET /python-environments`
- `POST /python-environments`
- `PATCH /python-environments/{environment_id}`
- `DELETE /python-environments/{environment_id}`
- `POST /python-environments/detect`

Detection runs only the selected interpreter with fixed arguments. It does not install packages or mutate the environment.

## Backup and Logs

- `GET /backups`
- `POST /backups`
- `POST /backups/{backup_id}/restore` — requires `confirm: true`.
- `GET /operation-logs?limit=`

Backup applies only to the SQLite database. Research files are not included.

## Search

### `GET /search?q=...`

Searches projects, tasks, literature, datasets, experiments, and notes. Empty Phase 1 tables contribute no results.

## Demo Data

- `GET /demo-data` — returns whether generic onboarding data can be created, is active, or was cleared.
- `POST /demo-data/bootstrap` — creates localized generic demo data only for a fresh empty workspace.
- `POST /demo-data` — explicitly creates demo data after the user requests it in Settings.
- `DELETE /demo-data` — archives only projects and tasks marked `is_demo`.

Demo data never includes scientific files and clearing it never touches user records.

## Academic Venues

All routes are under `/api/v1/venues`. The detailed scope and CSV formats are documented in `docs/ACADEMIC-VENUES.md`.

- `GET /venues/overview`
- `GET /venues/conferences?q=&research_field=&ccf_rank=&year=&sort=&order=&limit=&offset=`
- `GET /venues/conferences/facets` — available fields, CCF ranks, and edition years.
- `POST /venues/conferences`
- `GET /venues/conferences/{conference_id}`
- `PATCH /venues/conferences/{conference_id}`
- `DELETE /venues/conferences/{conference_id}` — archives.
- `GET /venues/journals?q=&publisher=&research_field=&indexing=&ranking_system=&ranking_category=&ranking_year=&subject_category=&limit=&offset=`
- `GET /venues/journals/facets` — publishers, fields, evaluation systems, categories, and evaluation years.
- `POST /venues/journals`
- `GET /venues/journals/{journal_id}`
- `PATCH /venues/journals/{journal_id}`
- `DELETE /venues/journals/{journal_id}` — archives.
- `POST /venues/journals/{journal_id}/enrich/crossref` — optional Crossref metadata enrichment by ISSN.
- `GET /venues/journals/{journal_id}/evaluations`
- `POST /venues/journals/{journal_id}/evaluations`
- `PATCH /venues/journal-evaluations/{evaluation_id}`
- `DELETE /venues/journal-evaluations/{evaluation_id}` — archives the evaluation only.
- `GET /venues/ranking-systems`
- `POST /venues/ranking-systems` — register an extensible custom system.
- `GET /venues/special-issues?q=&journal_id=&submission_status=&publisher=&research_field=&limit=&offset=`
- `POST /venues/special-issues`
- `GET /venues/special-issues/{issue_id}`
- `PATCH /venues/special-issues/{issue_id}`
- `DELETE /venues/special-issues/{issue_id}` — archives.
- `GET /venues/deadlines?start=&end=&include_expired=`
- `GET /venues/watchlist`
- `POST /venues/watchlist`
- `PATCH /venues/watchlist/{watch_id}`
- `DELETE /venues/watchlist/{watch_id}`
- `GET /venues/projects/{project_id}`
- `GET /venues/sources`
- `PATCH /venues/sources/{source_id}`
- `POST /venues/sources/{source_id}/refresh`
- `POST /venues/refresh?source_key=`
- `GET /venues/sync-status`
- `GET /venues/update-logs?limit=`
- `POST /venues/import/csv?kind=conferences|journals|special_issues|journal_evaluations` — multipart field `file`.

Deadline responses expose:

- `deadline_state`: `expired`, `today`, `within_3_days`, `within_7_days`, `within_30_days`, `later`, or `unconfirmed`.
- `days_remaining`: signed local-calendar-day difference; `null` when no date exists.
- `verification_status`: `pending`, `verified`, `source_error`, `expired`, or `inactive`.
- `due_at`: exact UTC instant when the source supplied a timestamp.
- `timezone_name`: original source timezone such as `AoE`, `UTC-12`, or `PT`.

Conference responses additionally expose:

- `external_source`, `is_managed`, and `last_synced_at`
- `current_edition_year`, `edition_years`, and `edition_count`
- `next_deadline_at`, `next_deadline_kind`, and `next_deadline_timezone`

Journal responses expose OpenAlex works count, h-index, external source identity, and last successful synchronization time.

Journal responses also include `evaluations`. Each evaluation contains `ranking_system`, `ranking_category`, optional `ranking_year`, subject, source metadata, verification timestamp/status, confidence, notes, and archive state.

Evaluation systems are not a database enum. The initial system registry contains SCI, SCIE, SSCI, EI, JCR, CAS, CCF, Peking University Core, CSCD, CSSCI, Scopus, and DOAJ. Unknown systems are registered as custom records when used.

`GET /venues/sync-status` returns source states, running source keys, conference/edition/journal/Special Issue counts, last success, and next scheduled run.

`POST /venues/refresh` refreshes all configured external sources. `source_key` can target one source. Responses contain per-source created, updated, skipped, and failed counts.

Configured automatic sources:

- `ccfddl-conferences` — every 6 hours
- `openalex-journals` — weekly

The publisher Special Issue source remains `configured=false` and returns `not_configured`; no external Special Issue data is simulated.

## Errors

```json
{
  "detail": "Project not found",
  "code": "PROJECT_NOT_FOUND"
}
```

HTTP statuses: `400` invalid operation, `404` missing record, `409` conflict, `422` invalid input, `500` unexpected server failure.


## Workspace workflow additions

- `PATCH /tasks/{task_id}/order` accepts `{target_id, placement: "before" | "after", status?}`. A null target appends the task. A successful write returns the updated task. Invalid or unavailable targets are rejected. Active task lists and the Daily list share this persisted order.
- `DELETE /work/reports/{id}` archives drafts and returns 204. Non-drafts return 409.
- `GET /notes?q=&limit=&offset=`, `POST /notes`, `PATCH /notes/{id}`, `GET /notes/{id}`, and `DELETE /notes/{id}` manage quick notes. Writes accept `title`, `content`, `note_date`, and `research_field`. Deletion archives the note.
- `GET /work/analytics/heatmap?end=YYYY-MM-DD` returns 84 consecutive local dates ending on `end`. Each point contains `date`, `tasks_completed`, `work_logs`, and `notes`.
- `GET /venues/journals/facets` includes `ranking_categories_by_system`. Both venue field facets combine stored primary and secondary fields and filter using exact membership.

- `GET /work/analytics/tasks?start=&end=&group=all|completed|incomplete|overdue` returns task rows using the same criteria and date range as Work Analytics.

## Workspace recovery and task scheduling (2026-12-13)

GET /trash returns a paginated, newest-first workspace list with resource, id, title and changed_at. POST /trash/recovery/{resource}/{id} restores the original record. Ordinary attachment deletion preserves all versions and links. Existing module-scoped permanent removal remains explicitly confirmed.

GET /tasks?scope=calendar includes live and completed archived tasks, excludes Trash and accepts calendar bounds for the start, due and local completion dates. Completing a task records its completion instant and derives missing actual minutes from a dated start time. The boolean setting general.auto_archive_completed defaults to true for new completions. Scheduled starts promote priority to high and preserve urgent priority.

### Unified Trash removal

`DELETE /trash/recovery/{resource}/{id}` permanently removes one trashed record. `DELETE /trash?through={snapshot_at}` clears eligible deleted records across all pages and returns `{deleted_count,protected_count}`. The bulk operation runs in one SQLite transaction. Live records and deletions made after the confirmed snapshot are outside its scope. Work logs and attachments linked to a retained report, journals with remaining issues or evaluations, and storage registrations with retained attachments are protected. Permanently deleting an attachment removes its metadata and versions from the application while retaining the physical research files.

### Trash filters and archive batches

`GET /trash`, `DELETE /trash`, and `POST /trash/restore` accept `resource` and optional `task_date` for task records. The date matches a local start, due, or completion date. Batch restore accepts `through` and returns `restored_count` and `skipped_count`. Active duplicate registrations are skipped. Batch operations use the selected filter and a server-issued snapshot timestamp.

`GET /trash/archived/tasks` returns the count and snapshot time for all archived non-deleted tasks. `POST /trash/archived/tasks?through=...` moves only that archive snapshot to recoverable Trash and returns `moved_count`. Restoring retains the original archive time.

### Work Log archive views

`GET /work/logs?scope=active|archived` returns the same paginated log records and supports the same search and filters in both views. The default is `active`. Both scopes exclude deleted records. `GET /work/logs/counts` returns workspace-wide `active` and `archived` counts. Archiving, soft deletion, and recovery retain their existing contracts.

### Task board scope

`GET /tasks?scope=board` includes active tasks and completed archived tasks. It excludes Trash and archived tasks in other statuses. The `active` and `archived` scopes retain their existing behavior.

### Completion and archive

A task unarchive via `POST /tasks/{id}/restore-archive` clears only the archive timestamp. Its status, completion instant and actual minutes remain intact. A new completion transition still observes `general.auto_archive_completed`.

Project creation in Completed or a transition from a different working status into Completed uses the same setting and saves Completed as its pre-archive working status. Existing project responses retain the legacy `status=archived` representation and expose the saved working status in `archive_previous_status`. `GET /projects?status=completed` returns current and archived completed projects outside Trash. The default project list remains unarchived. Restoring a completed project returns Completed, and saving that status again does not rearchive it.

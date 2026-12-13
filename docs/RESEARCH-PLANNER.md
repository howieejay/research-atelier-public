# Research Planner

## Status

Implementation specification for the Research Planner and Research Attachments release.

## Product Direction

Research Planner is a cross-disciplinary planning and evidence workspace. The daily view is the visual and interaction anchor: planned tasks on the left, their schedule in the center, and the user's actual work record below. The interface reuses the existing Premium Minimalist Scientific Workspace tokens, controls, overlays, themes, and localization. No new visual language or discipline-specific decoration is introduced.

The primary action depends on the page:

- Daily: create or complete a planned task.
- Weekly: create a goal and connect existing tasks.
- Work Log: record what actually happened and link evidence.
- Reports: generate a draft from persisted records, then review and confirm it.
- Attachments: upload or locate a research file and connect it to real work.
- Analytics: read real task, log, and attachment data.

The overview breadcrumb displays Research Planner / Work Overview. Research Planner links to the overview from its child pages. On the overview itself, the group name is a label, and Work Overview is the current page.

## Audit Results

Existing and reusable:

- `tasks` already provides plan dates, status, priority, project association, soft deletion, and completion timestamps.
- `projects`, `notes`, `literature`, `datasets`, `experiments`, and venue records are existing entities.
- `StorageLocation` already stores validated local storage roots.
- FastAPI service/route patterns, SQLAlchemy records, Alembic migrations, operation logs, TanStack Query, shared dialogs, form controls, ECharts, i18n, and themes are reusable.
- The application is currently a single-user loopback workspace with no authentication or per-user ownership boundary.

Missing:

- Weekly goals and task-goal associations.
- Structured work logs and resource links.
- Report generation, review, versions, stale detection, and export.
- Attachment metadata, versions, links, downloads, storage adapter, and management UI.
- Work analytics and Planner route/navigation entries.
- Task scheduling time, planned/actual duration, reschedule history, and venue deadline source links.

Compatibility risks:

- Existing tasks must remain in the same table and API.
- Adding task fields must use additive nullable columns with defaults.
- Attachment deletion must preserve files referenced by reports.
- Existing storage-location validation excludes the user home and protected system directories; managed attachment storage defaults to the project's `data/attachments` directory.
- Notes are stored in the database but no Notes UI exists yet; attachment and work-log note links therefore support existing Note rows without claiming a Notes product flow.

## Data Model

Existing `tasks` receives:

- `start_time`, `end_time`, `planned_minutes`, `actual_minutes`
- `original_due_date`, `reschedule_count`, `reschedule_reason`
- `venue_source_type`, `venue_source_id`, `venue_source_url`

New tables:

- `weekly_goals`
- `weekly_goal_tasks`
- `work_logs`
- `work_log_task_links`
- `work_log_note_links`
- `work_task_history`
- `work_reports`
- `work_report_versions`
- `work_report_task_links`
- `work_report_log_links`
- `attachments`
- `attachment_versions`
- `attachment_links`

Tasks, goals, logs, and reports retain project references through existing foreign keys. Generic attachment links validate a typed resource (`project`, `task`, `weekly_goal`, `work_log`, `report`, or `note`) before insertion. The database unique constraint prevents duplicate links. Attachment versions each own a distinct physical file; an attachment group can link to multiple resources without duplicating its current physical file.

## Storage

The first implementation uses `LocalStorageAdapter`.

- Default root: `data/attachments`.
- Optional custom root: an active `StorageLocation` with `kind=attachments`.
- Physical name: UUID plus a sanitized short extension.
- Database stores a relative path only; absolute paths are never returned to the browser.
- Uploads stream to a temporary file in the destination directory, enforce a 500 MB default limit, calculate SHA-256 while writing, and atomically rename on success.
- MIME type is advisory. Extensions are not rejected merely for being unknown.
- Files are never executed, extracted, or modified.
- Downloads resolve the stored relative path below the configured root and return `FileResponse`.
- `CloudStorageAdapter` is a documented interface only; no cloud upload is claimed.

## Reports

Daily and weekly reports are generated only from persisted tasks, weekly goals, work logs, project metadata, and attachment links in the selected local-date range.

- New reports start as `draft`.
- Generated text separates planned work, recorded work, explicit outcomes, problems, unfinished work, next plans, and attachments.
- Task status never becomes an experimental result.
- Editing a draft creates version history when content is saved again.
- Confirming stores `confirmed_at`.
- Editing a confirmed report creates a new version and returns the report to `draft` for review.
- Each report stores a source signature. Reads compare it with current source records and expose `is_stale=true` when the underlying data changed.
- Exports: Markdown, minimal OpenXML DOCX generated with the Python standard library, and PDF through installed Edge/Chrome headless printing. If no supported browser is available, the PDF request returns an explicit source-unavailable error.

## API Surface

All routes use `/api/v1`.

Planner:

- `GET /work/overview`
- `GET /work/daily?date=`
- `GET /work/weekly?week_start=`
- `GET/POST/PATCH/DELETE /work/weekly-goals`
- `GET/POST/PATCH/DELETE /work/logs`
- `POST /work/tasks/{task_id}/reschedule`
- `GET /work/tasks/{task_id}/history`
- `POST /work/tasks/from-venue-deadline`

Reports and analytics:

- `GET /work/reports`
- `POST /work/reports/daily/generate`
- `POST /work/reports/weekly/generate`
- `GET/PATCH /work/reports/{report_id}`
- `POST /work/reports/{report_id}/confirm`
- `GET /work/reports/{report_id}/versions`
- `GET /work/reports/{report_id}/export?format=markdown|docx|pdf`
- `GET /work/analytics/overview`
- `GET /work/analytics/trends`
- `GET /work/analytics/projects`
- `GET /work/analytics/attachments`

Attachments:

- `GET /attachments`
- `GET /attachments/statistics`
- `POST /attachments/upload`
- `GET/PATCH/DELETE /attachments/{attachment_id}`
- `GET /attachments/{attachment_id}/download`
- `GET /attachments/{attachment_id}/versions`
- `POST /attachments/{attachment_id}/versions`
- `GET /attachments/{attachment_id}/versions/{version_id}/download`
- `GET/POST /attachments/{attachment_id}/links`
- `DELETE /attachments/{attachment_id}/links/{link_id}`

## Frontend Routes

- `/planner`
- `/planner/daily`
- `/planner/weekly`
- `/planner/logs`
- `/planner/reports`
- `/planner/analytics`
- `/attachments`

The Sidebar adds one Research Planner group and an Attachments entry under Research Resources. Existing navigation stays in place.

## Acceptance Criteria

- Tasks can be created without attachments and extended later.
- Daily tasks can be loaded by planned date, scheduled by optional time, completed, and rescheduled with history.
- Weekly goals can link multiple existing tasks; progress deduplicates tasks by ID.
- Work logs support multiple records per day, project/task/note links, real duration, and optional attachments.
- Daily/weekly report drafts use persisted records only, preserve explicit outcomes, support edit/confirm/version/stale state, and export Markdown/DOCX/PDF.
- Attachments support unknown extensions, multiple resources, versions, safe download, metadata editing, and guarded deletion.
- Dashboard, Project Detail, Tasks, and Academic Venues expose real Planner data or real conversion actions.
- Chinese/English, Light/Dark, keyboard behavior, 1280/1440/1920 layouts, database migration, backend tests, frontend checks, and real browser flows pass.

## Deferred

- Multi-user authorization because the current application has no user account boundary.
- Cloud storage provider integration.
- Email/OS notification delivery.
- Full Notes product UI.
- Drag reordering of Daily task rows beyond the existing status Kanban interaction.
- Publisher Special Issue automation remains governed by the existing Honest Data Source policy.

## Delivered Files

Backend models, schemas, services, routes, and migration:

- `backend/app/models/task.py`, `backend/app/models/planner.py`, `backend/app/models/__init__.py`
- `backend/app/schemas/task.py`, `backend/app/schemas/planner.py`, `backend/app/schemas/common.py`, `backend/app/schemas/settings.py`
- `backend/app/services/tasks.py`, `backend/app/services/planner.py`, `backend/app/services/attachments.py`, `backend/app/services/reports.py`, `backend/app/services/report_exports.py`, `backend/app/services/work_analytics.py`, `backend/app/services/search.py`
- `backend/app/api/routes/tasks.py`, `backend/app/api/routes/planner.py`, `backend/app/api/routes/attachments.py`, `backend/app/api/router.py`
- `backend/app/core/config.py`
- `backend/alembic/versions/9a7c2e4d1b33_add_research_planner.py`
- `backend/tests/conftest.py`, `backend/tests/test_research_planner.py`

Frontend pages, components, and foundation changes:

- `src/features/planner/planner-overview-page.tsx`, `src/features/planner/daily-planner-page.tsx`, `src/features/planner/weekly-planner-page.tsx`, `src/features/planner/work-log-page.tsx`, `src/features/planner/work-log-form.tsx`, `src/features/planner/reports-page.tsx`, `src/features/planner/work-analytics-page.tsx`, `src/features/planner/planner-shared.tsx`, `src/features/planner/planner-dashboard-card.tsx`
- `src/features/attachments/attachments-page.tsx`, `src/features/attachments/attachment-composer.tsx`, `src/features/attachments/attachment-upload.ts`, `src/features/attachments/attachment-utils.tsx`
- `src/components/charts/planner-analytics-chart.tsx`
- `src/features/tasks/task-modal.tsx`, `src/features/tasks/tasks-page.tsx`
- `src/features/projects/project-modal.tsx`, `src/features/projects/project-detail-page.tsx`
- `src/features/dashboard/dashboard-page.tsx`, `src/features/venues/venues-page.tsx`, `src/features/settings/storage-settings.tsx`
- `src/components/layout/nav-config.tsx`, `src/components/layout/global-search.tsx`, `src/components/feature/status.tsx`, `src/components/ui/combobox.tsx`, `src/components/ui/form.tsx`
- `src/app/app.tsx`, `src/lib/api.ts`, `src/lib/types.ts`, `src/i18n/index.ts`
- `src/i18n/locales/zh-CN/planner.json`, `src/i18n/locales/en-US/planner.json`, and the corresponding `common`, `projects`, `tasks`, `settings`, and `venues` locale updates
- `package.json`
- `scripts/planner-check.mjs`, `scripts/route-theme-check.mjs`, `scripts/task-delete-check.mjs`

Documentation and evidence:

- `PRD.md`, `ARCHITECTURE.md`, `API-CONTRACT.md`, `README.md`, `DEVELOPMENT.md`, `UI_GUIDE.md`, `CHANGELOG.md`, `MEMORY.md`, `PROJECT-LOG.md`
- `docs/RESEARCH-PLANNER.md`
- `outputs/pre-research-planner/research-atelier-before-research-planner.db`
- `outputs/planner-qa/` screenshots and `planner-report-export.pdf`

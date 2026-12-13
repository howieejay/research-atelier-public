# Research Atelier Architecture

## 1. System Shape

```text
Browser (127.0.0.1:5173 in development)
    |
    | /api JSON + same-origin production fallback
    v
FastAPI (127.0.0.1:8000)
    |
    +-- service layer
    +-- SQLAlchemy repositories
    +-- SQLite metadata database
    +-- validated local storage locations
    +-- future bounded file-analysis adapters
```

The architecture is local-first and modular. The browser never receives a general-purpose filesystem API. Every file action will be represented by a narrow backend operation.

## 2. Frontend

- React 19 + TypeScript with strict mode.
- Vite for development and production bundling.
- Tailwind CSS for design tokens and responsive layout.
- shadcn-style composite components backed by Radix primitives where behavior warrants it.
- Lucide for the single icon family.
- TanStack Query for server state and cache invalidation.
- Zustand for local UI preferences such as navigation and display mode.
- React Router for deep-linked modules.
- ECharts for real-data research activity and later analytics.
- i18next and react-i18next for complete Chinese/English localization.

Frontend modules:

```text
src/
  app/          application shell and providers
  components/   reusable UI and feature components
  features/     dashboard, projects, tasks, venues, settings, planned modules
  lib/          API client, formatting, validation
  i18n/         initialization, language persistence, locale resources
  stores/       local UI state
```

The UI primitives are centralized in `src/components/ui`. Business pages consume their controlled APIs rather than styling native controls directly. Radix supplies focus management, portal behavior, keyboard navigation, and collision-aware positioning for Select, Popover, Dialog, Dropdown, and Tooltip. See `docs/COMPONENTS.md`.

The shell toolbar owns the route breadcrumb and global actions, including one search icon. The breadcrumb reuses sidebar destination metadata and links to actual parent routes. Route content owns its primary heading and the sidebar indicates the active destination. The research heatmap uses a page heading on its standalone route and a section heading when embedded.

Every sidebar group declares its default in the navigation group definition. Resource Overview is a sibling of Academic Venues and uses the existing venue and attachment query caches. The former Research Tools directory URL redirects to Analysis.

## 3. Backend

- FastAPI application factory under `backend/app`.
- Pydantic request/response models at the API boundary.
- SQLAlchemy 2 typed ORM models.
- Business rules stay in service functions instead of route handlers.
- SQLite foreign keys and WAL mode are enabled.
- Alembic owns schema versioning.
- Operation logs record meaningful data changes without credentials.

## 4. Database

SQLite stores IDs, metadata, relationships, settings, and activity. Scientific files remain external.

Phase 0 models:

- Project, Task, CalendarEvent
- Literature, Dataset, Experiment
- PythonEnvironment, Script, Run
- Model, Note, KnowledgeItem
- AIConversation, AIMessage
- StorageLocation, SystemSetting, OperationLog

Shared fields include UUID string ID, created/updated timestamps, and `archived_at` for archive state. Tasks, projects, weekly goals, and work logs use a separate `deleted_at` field for recoverable deletion. Literature and datasets use project association tables. Projects and tasks also carry an `is_demo` marker so generic onboarding data can be cleared without affecting user records.

Tasks additionally use `deleted_at` for a recoverable Trash lifecycle. Active, archived, and trash views are separate query scopes; permanent deletion is allowed only from Trash.

Academic Venues adds conference series, multi-year conference editions, journal, special-issue, deadline, source, watchlist, project-link, update-history, and update-log tables. `VenueWatch.project_id` and `VenueProjectLink.project_id` reference the existing `projects` table; no second project model exists.

Journal evaluations use `journal_ranking_systems` plus `journal_evaluations`. Systems are registry rows rather than a database enum, and a journal can retain multiple systems, years, subject categories, and sources. Existing JCR, CAS, and indexing fields are retained for API compatibility while Alembic migrates them into history records.

Automatic venue synchronization is coordinated by `VenueSyncService`. CCFDDL conference data and OpenAlex journal metadata are normalized by backend adapters, deduplicated by external IDs, and upserted into SQLite. `VenueSyncScheduler` starts in the FastAPI lifespan, performs the first pass after a short delay, checks due sources once per minute, and cancels its loop during application shutdown.

Per-source process locks prevent scheduler and manual refreshes from overlapping. Successful CCFDDL YAML and normalized OpenAlex JSON snapshots are written atomically under `data/venue-cache/`. Page reads never require network access. A failed fetch leaves the previous successful database records unchanged and records failure/backoff state.

Automatic records retain source identity and a list of user-edited fields. Synchronization skips those user-protected fields while updating other metadata. Publisher Special Issue discovery remains unconfigured because no reviewed vendor source exposes the full required schema through a stable public feed.

Dashboard aggregation returns real recent experiments, literature, and datasets plus seven-day activity. The recent operation timeline is read from the existing operation-log API and filtered to research entities.

## 5. API Contract

The executable contract is documented in `docs/API-CONTRACT.md`. All application endpoints live under `/api/v1`. Errors use one shape:

```json
{
  "detail": "Human-readable message",
  "code": "MACHINE_READABLE_CODE"
}
```

Pydantic validation may additionally return structured field errors.

## 5.1 Research Planner and Attachments

Research Planner extends the existing Task table with optional scheduling, duration, rescheduling, and venue-source fields. Weekly goals, structured work logs, report versions, task history, attachments, attachment versions, and typed attachment links are additive tables. Existing Projects and Tasks remain the canonical entities.

Deleting a project, goal, or log leaves its existing references available for restoration. A permanent delete removes the row and its association links in one database transaction. Foreign keys detach independent project records, the attachment files remain available, and a work log referenced by a report is protected from permanent deletion.

Project archive transitions remember the previous working status independently of Trash. Legacy archive rows have no recorded previous status and require an explicit restore choice. Bulk Trash clearing takes a server-issued timestamp from the list response and applies the same resource and report guards inside its deletion transaction.

Report generation is deterministic and occurs in the backend service layer. It persists source links, a Markdown snapshot, and a source signature. Reads compare the signature against current source records to expose stale state without silently updating a confirmed report.

The local attachment adapter stores files under a configured `attachments` storage location or the managed `data/attachments` fallback. Upload streams, size limits, hashing, relative-path validation, atomic file replacement, short physical names, and typed link validation live in the attachment service. Cloud storage is represented only by an adapter contract until a provider is configured.

## 6. Security Boundaries

- Bind to loopback by default.
- Restrict CORS to local development URLs.
- Validate UUIDs, enums, date ordering, and text lengths.
- Treat paths as server-validated values.
- Reject filesystem roots, protected OS directories, and sensitive user configuration directories.
- Do not expose a shell execution endpoint.
- Do not store or log secrets.
- Future subprocess execution must use argument arrays, explicit executable paths, working-directory checks, process IDs, cancellation, and output redaction. That is defense-in-depth, not sandboxing.

## 7. Data Integrity

- SQLite writes use transactions.
- Project and task deletion is archival.
- Task completion timestamps are maintained server-side.
- Dashboard activity is derived from persisted timestamps.
- Database backup uses SQLite's online backup API, not a live file copy.
- Original research files are outside Phase 1 mutation paths.

## 8. Module Expansion

Future scientific adapters implement narrow interfaces:

- `inspect_dataset(path) -> bounded metadata`
- `preview_dataset(path, variable, offset, limit) -> typed page`
- `run_analysis(dataset, operation, parameters) -> artifact metadata`
- `start_python_run(structured_config) -> process record`
- `stream_ai_response(provider_config, scoped_context) -> streamed tokens`

Each adapter must enforce bounds, cancellation, redaction, and explicit user consent before external transfer.

## 8.1 Local Process Lifecycle

The Windows lifecycle layer is isolated under `scripts/` and does not become a business dependency:

- `run-research-atelier-supervisor.ps1` is the persistent per-user supervisor.
- A named mutex prevents duplicate supervisors; port and process identity checks prevent duplicate backends.
- A verified backend is restarted after process exit or repeated health failure with bounded exponential backoff.
- The single scheduled task runs `pythonw.exe` directly at user sign-in and has no periodic trigger.
- User-initiated stop disables the task; explicit start re-enables it.
- Unknown port owners are never terminated.
- Uvicorn uses process-owned rotating file handlers, while supervisor and bootstrap logs use bounded rotation.

`backend/app/main.py:app` remains the standard ASGI application. `backend/run.py` remains the migration-and-Uvicorn entry and now reads host/port, database, storage, and log locations from environment-backed settings. Windows supervision is replaceable by another process manager for a future production deployment.

## 9. Localization

- Translation resources are split by product domain under `src/i18n/locales/{zh-CN,en-US}`.
- i18next initializes synchronously from localStorage, defaulting to `zh-CN`.
- Switching language updates React immediately and writes `appearance.language` through the existing settings API.
- Backend records remain language-neutral. Translation is applied at the browser boundary.
- Calendar-day keys use local `yyyy-MM-dd`; persisted timestamps remain UTC.
- Product-provided source names and frequencies are translated at the browser boundary instead of appearing as hardcoded English in the Chinese interface.

## 10. Domain Extension Boundary

The core product workflow is domain-agnostic. Scientific algorithms and discipline-specific defaults are optional adapters, not mandatory core features. The planned template contract is documented in `docs/DOMAIN-TEMPLATES.md`; template installation and UI are not implemented in the current release.

## 11. Theme System

- `ThemeProvider` is the single runtime source for `light`, `dark`, and `system`.
- `index.html` contains a small pre-render script that applies the stored theme before CSS and React load, preventing theme flash.
- Resolved mode is written to `document.documentElement.dataset.theme`; Tailwind and component states read the same semantic CSS variables.
- The green palette is defined in `src/styles.css` for both modes. Keep the browser theme color in `index.html` and `ThemeProvider` in sync with the canvas.
- System mode listens to `prefers-color-scheme` changes without changing the user's stored mode.
- Theme changes are mirrored to `appearance.theme`; localStorage remains the immediate startup source.
- ECharts reads semantic token values and remounts with the resolved theme while retaining the same data.



## Workspace Workflows

- The FastAPI lifespan starts a task schedule worker that reconciles eligible active tasks every 15 seconds in the server's local time. SQLite guards the transition from To Do; a manual return to To Do pauses the rule until the start schedule changes.
- Task reordering uses a single SQLite write transaction and a relative target to keep persisted ordering consistent even when the user sees a filtered list. Reordering alone does not change task edit timestamps.
- Quick Notes extend the existing notes table. Research heatmap buckets are independent of Work Analytics date filters and are derived from dated notes, work logs, and non-demo task completions.
- Research Analytics derives the four period totals from the same daily buckets used by the heatmap and its selected-day detail.
- A note write requires a nonblank title or body. The editor saves the note first, then uploads queued recordings and files as note-linked attachments through the existing multipart API. Known successful uploads leave the queue before a retry. Browser object URLs are released when the audio preview unmounts.

## Workspace Recovery and Timer

Workspace Trash queries the original records using their lifecycle timestamps. Recovery clears the appropriate timestamp and restores a deleted draft report to draft status. Attachment versions and links remain in place during recoverable deletion. The shared Trash overlay confirms permanent removal of individual deleted records or a timestamped workspace snapshot. The transaction keeps records protected by dependencies and retains research files on disk. Completed tasks can leave the active queue while read paths retain their calendar and metrics history.

The Pomodoro workflow uses an end timestamp and browser persistence. A shell-level effect settles the current session and emits reminders while any workspace route is open.

Trash list, bulk restore, and bulk clear share a typed resource scope and optional local task date. Archive-to-Trash uses a task archive snapshot, preserves archived timestamps, and updates deletion state in one transaction. Restoring a batch keeps active registrations with the same path and reports skipped rows.

Completed focus sessions append their subject and timestamps to the persisted timer store along with the daily counter. The focus card lazy-loads the statistics dialog, which groups sessions by local completion date and uses the existing chart module. The Work Log archive list uses the same filters and pagination as the active scope. Both scopes and their counts exclude Trash.

The completion-archive preference applies to new task and project completion transitions. Projects retain the legacy archived status and save Completed in their pre-archive working state. The Completed filter includes that history, while its unarchive flow restores Completed. Task unarchive clears only the archive timestamp, preserving completion metadata.

Date navigation UI shares the previous, next and reset controls while the owning feature retains its own period, calendar bounds, and pagination rules. Work log examples and project date formatting are presentation only. Focus statistics continues to derive its chart and session totals from the local persisted Pomodoro state.

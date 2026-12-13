# Research Atelier Development

## 1. Prerequisites

- Windows 10 or later.
- Node.js 22 or newer, with Node.js 24 recommended, and pnpm 11.25.0 as pinned in `package.json`. From Node.js 24, run `npm.cmd install --global pnpm@11.25.0` to install the pinned version.
- Python 3.11+.
- Existing Python or Conda environments remain user-owned. The app does not mutate them automatically.

## 2. Project Commands

From the Research Atelier project root:

```powershell
# Backend environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Apply schema
Set-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
Set-Location ..

# Backend
.\.venv\Scripts\python.exe backend\run.py --reload

# Frontend dependencies
pnpm install

# Frontend
pnpm dev
```

The browser entry is `http://127.0.0.1:5173`. The API documentation is `http://127.0.0.1:8000/docs`.

`backend/run.py` applies Alembic migrations before starting Uvicorn. Direct Uvicorn startup is supported only after `alembic upgrade head`.

## Production-Style Local Run

```powershell
pnpm build
.\.venv\Scripts\python.exe backend\run.py
```

FastAPI serves `dist/` at `http://127.0.0.1:8000` when the production bundle exists. The API remains under `/api/v1`.

The FastAPI lifespan starts `VenueSyncScheduler`. On first startup it refreshes CCFDDL conferences after a short delay and initializes journal metadata from OpenAlex. CCFDDL then runs every six hours; OpenAlex runs weekly. The last successful raw snapshots are stored in `data/venue-cache/`.

## Automatic Startup on Windows Sign-in

Start or reuse the production-style local backend; no browser is opened:

```powershell
.\scripts\start-research-atelier.ps1
```

Start or update the current user's sign-in task:

```powershell
.\scripts\install-autostart.ps1
```

The single task `Research Atelier Local Server` runs `pythonw.exe scripts/service_supervisor.py` ten seconds after the current user signs in. It does not open a browser and does not launch PowerShell, CMD, or Windows Terminal. The supervisor checks `/api/v1/health`, starts `backend/run.py` only when no healthy instance is running, and restarts verified unexpected exits with bounded backoff. There is no periodic watchdog task.

Remove the sign-in task:

```powershell
.\scripts\install-autostart.ps1 -Remove
```

The managed task runs a persistent supervisor and does not open a browser. Start, stop, restart, status, and log commands are documented in `docs/local-service-management.md`.

If the site does not open, check the scheduled task, port listener, and logs before investigating application code:

```powershell
Get-ScheduledTask -TaskName 'Research Atelier Local Server'
Get-ScheduledTaskInfo -TaskName 'Research Atelier Local Server'
Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
Get-Content .\logs\server.err.log -Tail 100
Get-Content .\logs\server.out.log -Tail 100
```

Venue sync environment options:

```powershell
$env:RESEARCH_ATELIER_VENUE_SYNC_ENABLED = "true"
$env:RESEARCH_ATELIER_VENUE_SYNC_FIRST_DELAY_SECONDS = "3"
$env:RESEARCH_ATELIER_VENUE_HTTP_TIMEOUT_SECONDS = "30"
$env:RESEARCH_ATELIER_VENUE_OPENALEX_BOOTSTRAP_LIMIT = "500"
```

Set `RESEARCH_ATELIER_VENUE_SYNC_ENABLED=false` for offline-only development or tests. Collection APIs remain readable from SQLite even when synchronization is disabled or a later refresh fails.

## 3. Verification

```powershell
pnpm typecheck
pnpm test
pnpm build
.\.venv\Scripts\python.exe -m pytest backend\tests
pnpm visual
pnpm test:shortcut
pnpm test:theme
pnpm test:routes
pnpm test:components
pnpm test:dashboard
pnpm test:tasks
pnpm test:venues
pnpm test:planner
pnpm capture:final
```

Visual QA uses installed Edge or Chrome through `playwright-core`. It verifies at least 1440, 1024, 768, and 390 pixel widths, checks overflow and console errors, and produces inspected screenshots.

The redesign visual suite also switches between Chinese and English, verifies route/input preservation, reload persistence, project/task CRUD, Board/List/Calendar views, and screenshots at 1920, 1440, 1280, 768, and 390 widths. Current generic screenshots are stored in `outputs/visual-qa-generic/`.

Theme QA verifies direct Light/Dark switching, the Light/Dark/System menu in both languages, backend and localStorage persistence, browser-restart persistence, system color-scheme changes, text contrast, dialogs, search, and responsive dark layouts. Results are stored in `outputs/theme-qa/`.

Route/theme QA checks 34 routes in Chinese and English across Light and Dark modes for untranslated resource keys, breadcrumb destinations, dark-mode white-panel regressions, page overflow, and browser console errors. It follows every sidebar child breadcrumb to the group's default page, including Resource Overview, verifies the default-page breadcrumb, and checks the former Research Tools directory redirect. It checks all planned-module capability panels and opens the report generator from each empty filter.

Academic Venues QA waits for real automatic CCFDDL/OpenAlex initialization, verifies real conference editions and next deadlines, conference creation/deletion, journal catalog display, deadline calendar, watchlist/project links, Sync Center statuses, Chinese/English, Light/Dark, and 1280/1440/1920 overflow. Screenshots are stored in `outputs/venues-qa/`.

Journal evaluation QA additionally covers year filtering on conference editions, multi-system filters, historical records, source/verification metadata, manual evaluation CRUD, and journal-evaluation CSV import.

Component QA checks custom Select, searchable Combobox, DatePicker, TagInput, Checkbox/Switch, Dialog-contained overlays, dark overlay surfaces, Settings forms, and keyboard execution in the command palette. Results are stored in `outputs/components-qa/`.

Dashboard QA checks 1744, 1440, 1280, and 1920 widths, AI-panel width, horizontal overflow, a single toolbar search icon and shortcut, Light/Dark and Chinese/English layouts, equal Activity/Calendar bounds, and seven-column calendar alignment. Results are stored in `outputs/dashboard-v2/`.

Task lifecycle QA checks archive, recovery from archive, soft delete, Trash restore, permanent deletion safeguards, and deletion from the command palette. The script requires `VISUAL_BASE_URL` and `VISUAL_TEST_DATABASE` matching the isolated database. Results are stored in `outputs/task-delete-qa/`.

Project and planner trash coverage in `backend/tests/test_record_trash.py` exercises preserved archive state, independent attachments and tasks, and guards for report-linked logs. Verify migration and browser flows with a disposable SQLite database before upgrading the local service.

The same suite covers legacy and new project unarchive, cross-page clearing, module isolation, and preservation of records moved to Trash after the confirmed snapshot. Test completion-to-archive with the setting enabled and disabled. Verify that unarchive and a subsequent save preserve completion without rearchiving. In the browser, check compact Home pagination, Pomodoro hover states, and the archive labels and actions on the completed task and project views.

Planner QA uses an isolated SQLite database and attachment directory. It creates a task and attachment through the UI, records work, generates and confirms a daily report, exports a real PDF, checks the attachment manager and analytics, and verifies Chinese/English plus Light/Dark. Results are stored in `outputs/planner-qa/`.

Final production captures are stored in `outputs/final-production/`.

## 7. Internationalization

- Source dictionaries: `src/i18n/locales/zh-CN` and `en-US`.
- Default language: `zh-CN`.
- Language preference: localStorage key `research-atelier-language` plus `appearance.language`.
- Add new UI text to both locale trees and keep key parity enforced by `src/i18n/i18n.test.ts`.

## 8. Theming

- `ThemeProvider` is the runtime source of truth for `light`, `dark`, and `system`.
- `data-theme="dark"` is applied to the document element; Tailwind and component colors use semantic CSS variables.
- Theme preference is stored in `research-atelier-theme` and synchronized to `appearance.theme`.
- Chart components must consume the theme context and read colors from CSS tokens.
- Do not add page-specific background or text palettes; add semantic tokens instead.

On this Windows host, FastAPI `TestClient` may require running pytest outside the Codex filesystem/socket sandbox. The application itself is unaffected.

## 4. Code Rules

- TypeScript strict mode; no `any` at API boundaries.
- API types use explicit interfaces.
- Server state belongs to TanStack Query; local UI preferences belong to Zustand.
- Reuse shared components before adding a new variant.
- English identifiers, comments, API messages, and technical UI copy.
- Comments explain non-obvious reasons and constraints.
- Backend routes validate input and delegate business logic to services.
- Data-changing services write an operation log entry when relevant.
- New schema changes require an Alembic migration.

## 5. File Security

- Accept only validated absolute paths for registered locations.
- Reject filesystem roots, Windows system directories, and sensitive credential directories.
- Never accept shell command strings from the browser.
- Never expose arbitrary file reads through the API.
- Never log API keys or authorization headers.

## 6. Documentation

Update `PRD.md`, `ARCHITECTURE.md`, `UI_GUIDE.md`, `DEVELOPMENT.md`, and `CHANGELOG.md` when behavior, architecture, tokens, commands, or milestones change. Record verification evidence in `PROJECT-LOG.md`.



## Workspace Workflow Browser Regression

Build the frontend and run the local backend against an isolated SQLite file. Set
`VISUAL_BASE_URL` to its loopback URL and run `node scripts/workspace-workflows-check.mjs`.
The workflow test creates representative task, report, note, and venue records and writes screenshots under `outputs/workspace-workflows-qa/`.

Verify Quick Notes recording with a disposable database and attachment directory. Edge can use a simulated microphone via Chromium's `--use-fake-device-for-media-stream` and `--use-fake-ui-for-media-stream` flags. Exercise an interrupted second upload, confirm the retry keeps the same note and successful attachment IDs, then reopen the saved note and play the clip.

## Local Sharing Preview

The preview listens on `127.0.0.1:8014` and uses sample records. Its SQLite database, attachments, backups, and runtime logs are under `data/demo-preview/`. Venue synchronization is disabled for the preview.

To start a fresh preview from the project root in PowerShell, use the existing launcher with preview-specific environment variables.

```powershell
$preview = Join-Path (Get-Location).Path 'data/demo-preview'
$env:RESEARCH_ATELIER_ENVIRONMENT = 'demo'
$env:RESEARCH_ATELIER_DATABASE_URL = 'sqlite:///' + (Join-Path $preview 'demo.db').Replace('\','/')
$env:RESEARCH_ATELIER_ATTACHMENT_DIRECTORY = Join-Path $preview 'attachments'
$env:RESEARCH_ATELIER_BACKUP_DIRECTORY = Join-Path $preview 'backups'
$env:RESEARCH_ATELIER_LOG_DIRECTORY = Join-Path $preview 'logs'
$env:RESEARCH_ATELIER_VENUE_CACHE_DIRECTORY = Join-Path $preview 'venue-cache'
$env:RESEARCH_ATELIER_VENUE_SYNC_ENABLED = 'false'
.\scripts\start-research-atelier.ps1 -Port 8014
```

The preview is intended for local verification. Before sharing it outside the machine, restrict host-management endpoints and confirm who may access the preview.

## Daily Workflow Browser QA

Build with `pnpm exec vite build --outDir outputs/workspace-polish-final`. Run `node scripts/workflow-check.mjs --routes --tasks` from the project root. The runner starts a disposable backend on 18741, a preview on 18742 and Edge. It verifies both API paths point to the disposable fixture before creating records. See `outputs/workspace-polish-qa/` for screenshots.

For date, work-entry and progress UI changes, run the isolated `scripts/workflow-check.mjs` with the completed preview build. It covers all shared date controls, the reschedule limit and shortcut, work log examples and validation, focus trends and their empty state, the top-level AI breadcrumb, and projects with dates inside and outside the current year. Verify screenshots at desktop and compact widths before activating the build.

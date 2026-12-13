# Research Atelier / 科研工作台

[简体中文](README.md)

[Share your feedback](https://v.wjx.cn/vm/t1nQkEd.aspx) about your experience, issues, or feature suggestions.

Research Atelier is a local-first research workspace for organizing projects, tasks, literature, research data, Python workflows, AI collaboration, notes, and writing across disciplines.

## Current Status

- Status: active
- Current milestone: Research Planner, work logs, reports, analytics, and unified research attachments added to the verified workspace
- UI direction: a neutral research workspace using Lenso UI design principles, with Light, Dark, and System modes
- Interaction system: Component System 2.0 with shared form, overlay, feedback, and command-palette primitives
- Runtime: Windows local browser app
- Quick Notes opens a body-first composer from the bottom-right launcher. Record audio, preview a clip, and attach local files before saving. Writing starters and metadata are optional, and capture drafts survive dismissal during the workspace session. Saved notes remain searchable. Research Analytics shows 12 weeks of activity totals and the same heatmap used in the Dashboard and Work Analytics.

## Implemented Now

- Shared three-column research workspace shell with responsive navigation.
- Collapsible sidebar with Workspace, Research Planner, Research Resources, Research Tools, and Personal groups, 13px headings, a fixed user area, shared command search, and 248px/68px desktop states.
- Database-backed Dashboard with real project/task counts, today's tasks, deadlines, and persisted seven-day activity.
- Projects Grid/List with a separate archive view, unarchive, recoverable deletion, search, status filter, sorting, and Project Detail tabs.
- Tasks Kanban/List/Calendar, drag-and-drop with a keyboard-accessible move menu, completion, create/edit/archive, and filters.
- Settings for General, Appearance, Storage, Python Environments, IDE paths, AI status, Data Security, database Backup/Restore, and operation logs.
- Domain-neutral Dashboard with a welcome banner, five working quick actions, four live statistic cards, project progress, weekly tasks, research calendar, and an honest AI availability panel.
- Dashboard puts actionable daily tasks and near-term deadlines before shortcuts and statistics. The activity timeline and recent research summaries are backed by stored records.
- Global search lives only in the top toolbar and preserves Ctrl+K; project and task pages keep separate local search fields.
- Live research calendar with month, week, and day views backed by task deadline data.
- Simplified Chinese and English localization using i18next, persisted in localStorage and `appearance.language`.
- Full Light / Dark / System theme support with green-gray surfaces and muted green interaction states.
- Optional generic demo project and tasks for a fresh workspace. Demo records are separately marked and can be archived from Settings.
- SQLite metadata schema for all later modules and Alembic schema migrations.
- Secure loopback defaults, validated local storage paths, request IDs, sanitized errors, and local audit records.
- Accessible custom Select, Combobox, DatePicker, MultiSelect, Checkbox, Switch, Dialog, Popover, Dropdown, Tooltip, and Command Palette components.
- Academic Venues with automatic CCFDDL conference synchronization, multi-year editions, exact deadline timezones, a 6-hour lifecycle scheduler, local cache, failure protection, real OpenAlex journal initialization, Special Issue records, watchlist, CSV import, Sync Center, and project associations.
- Cross-disciplinary journal evaluations with extensible systems, multi-year history, subject/source verification, SCI/SCIE/SSCI/EI/JCR/CAS/CCF/北大核心/CSCD/CSSCI support, and CSV/manual maintenance.
- On-demand Crossref enrichment for journal metadata by ISSN; Crossref is not represented as a ranking or deadline source.
- Conference year filters now query `conference_editions`; explicit filter labels distinguish research field, CCF rank, and conference year.
- Research Planner adds Overview, Daily, Weekly, Work Log, Reports, and Work Analytics on the existing Task and Project records.
- Daily work supports optional schedule time, planned/actual duration, completion, recoverable deletion, and user-confirmed rescheduling with immutable history.
- Weekly goals link existing tasks and calculate distinct-task progress without duplicate counting.
- Work Logs record actual work separately from plans, including explicit outcomes, problems, solutions, unfinished items, next plans, project/task/note links, tags, duration, and optional attachments.
- Daily and weekly report drafts are generated from persisted records, remain editable, preserve versions, expose stale-source state, and require explicit confirmation.
- Reports export to Markdown, DOCX, and PDF without modifying research attachments.
- Research Attachments provide one local file system for projects, tasks, weekly goals, work logs, reports, and notes, with versions, SHA-256 verification, searchable metadata, typed multi-resource links, guarded deletion, and optional uploads.
- Dashboard, Project Detail, global search, and Academic Venues surface Planner data or create Planner tasks from verified venue deadlines.

## Scope

- Phase 0 is complete.
- Phase 1 is complete for the implemented workspace flows listed above.
- Later phases: literature, data library, analysis lab, Python lab, AI lab, knowledge base, and writing.
- CCFDDL and OpenAlex are connected and verified. Publisher Special Issue automation remains intentionally `not_configured` because no reviewed vendor source provides a stable, legally automatable common feed; the UI reports this state explicitly.
- Domain templates: extension contract documented in `docs/DOMAIN-TEMPLATES.md`; template selection is not implemented yet.

## Out of Scope

- Exposing the application to the public internet by default.
- Uploading research data to cloud AI services without explicit user action.
- Storing large research files in SQLite.
- Claiming that normal subprocess execution is a security sandbox.

## Local Development

Use Python 3.11 or newer, Node.js 24 (minimum 22), and pnpm 11.25.0. From PowerShell, install the pinned pnpm version with `npm.cmd install --global pnpm@11.25.0`.

```powershell
# One-time install
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
pnpm install

# Development servers
.\.venv\Scripts\python.exe backend\run.py --reload
pnpm dev
```

Open `http://127.0.0.1:5173`.

Production-style local serving:

```powershell
pnpm build
.\.venv\Scripts\python.exe backend\run.py
```

Open `http://127.0.0.1:8000`. Detailed commands are maintained in `DEVELOPMENT.md`.

The production-style local backend can also be started or reused with:

```powershell
.\scripts\start-research-atelier.ps1
```

Use `-OpenBrowser` only when that behavior is explicitly wanted.

Windows sign-in auto-start is available through:

```powershell
.\scripts\install-autostart.ps1
```

The single scheduled supervisor starts ten seconds after the current Windows user signs in. No periodic watchdog task is used and no background shell window is opened. The supervisor reuses a healthy instance and restarts a verified backend after an unexpected exit. Open `http://127.0.0.1:8000` when needed. See `docs/local-service-management.md` for start, stop, restart, status, log, and removal commands.

The first visit defaults to Simplified Chinese. Use the `中 / EN` control in the top toolbar to switch languages without changing routes, losing filter input, or reloading the application.

Use the Sun/Moon control beside the language switch to toggle Light and Dark immediately. Its adjacent menu selects Light, Dark, or System, with the active mode visibly marked.

The first empty workspace receives one domain-neutral demo project and several tasks. Settings → General can create or clear demo data. Clearing demo data only archives records marked as demo data; user projects, tasks, and research files are unaffected.

## Verification

See [DEVELOPMENT.md](DEVELOPMENT.md) for verification commands and [CHANGELOG.md](CHANGELOG.md) for release history.

The project code is licensed under the [MIT License](LICENSE). The IEEE title catalog is an [optional local import](docs/ACADEMIC-VENUES.md#ieee-journal-title-metadata).


## Daily Workspace

Home includes a persistent Pomodoro timer with a quick duration input, optional task or free-text focus subject, and local focus statistics. Daily Work and the sidebar open the same categorized Workspace Trash dialog with batch restore. The archived task list can move its snapshot to Trash. General settings control automatic archiving on task and project completion. Completed archives are labeled, and canceling archive preserves completion. Calendar history retains completed tasks on their relevant dates.

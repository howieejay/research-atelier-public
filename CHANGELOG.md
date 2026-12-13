# Changelog

All notable changes are recorded here. Research Atelier follows semantic versioning once it reaches a packaged release.

## [Unreleased]

- Make Today reset deadline pagination, restore the schematic Appearance preview, and polish shared tooltips with a theme-aware sage surface.
- Center month task previews and attachment drop zones. Add larger Daily Work actions with tooltips, use the compact shared task-delete confirmation, and list RGB first.
- Balance and align Dashboard cards, center global search, and restore the live Appearance preview. Show the absolute-path prompt inside the empty project directory field.
- Improve project list readability, use borderless theme-aware color dots, default the color editor to RGB, and simplify the command palette, calendar copy, and confirmation dialogs.
- Compact the task board, statistic drilldowns, and attachment drop areas. Improve task card, timeline, and menu legibility, and allow creating tasks with blank schedule times.
- Add a project color eyedropper, a light sage default, and HEX, RGB, and HSL editing. Align the Quick Notes toolbar, attachment controls, and Dashboard card headers. Remove redundant attachment instructions and let necessary empty-state text use the available width.
- Align the Planner overview cards, increase date-bar typography, and return This Week to Monday. Use a themed project color popover with swatches, hex entry, and RGB controls.
- Improve deadline and planner typography, add themed task time pickers, and revalidate the frontend entry document on navigation.
- Simplify planned modules to a compact availability card with a direct settings link where relevant. The card adjusts to its available width.
- Add Resource Overview as the Research Resources landing page, with live catalog and attachment totals.
- Improve text readability in planned-module side panels, settings explanations, task linking, and attachment upload controls.
- Fill the available heatmap card width in all three placements and label all seven weekdays.
- Improve the readability of the Dashboard's activity timeline, work overview, calendar details, and related card text.
- Compact the Quick Notes header, editor, action rows, and footer.
- Return from sidebar child pages to existing group defaults. Expand Research Analytics with period totals and a full-width heatmap on desktop.
- Record, preview, and save audio and local file attachments in Quick Notes.
- Tighten the space below Quick Notes details and simplify the Work Log content label.
- Improve date legibility in the Dashboard, Research Calendar, Task Board, and Academic Venues month grids and the shared date picker.
- Increase text size for dashboard, Planner, and project section navigation actions.
- Add navigable landing pages for Research Resources and Research Tools. Match the report empty-state action and date guidance to the selected report filter.
- Add toolbar breadcrumbs that follow sidebar groups and link to their landing pages. Use one global search icon and visually hide body headings duplicated in the breadcrumb. Increase Week View text size and consolidate its empty state.
- Add 192 titles from the IEEE September 2026 catalog, with publisher filtering, ISSN search, and IEEE Xplore links.

- Separate archived projects from the working list, restore archived projects to the saved status, and offer confirmed module-scoped Trash clearing across pages.

- Add recoverable deletion and Trash for projects, weekly goals, and work logs. Preserve archive state on restore and protect reports and physical attachments.

- Apply the approved five-group sidebar with larger headings and a muted green Light and Dark theme across the workspace.

- Replace the sidebar and favicon with the approved Observation mark and its light and dark colorways.

- Pair the Dashboard heatmap with the Planner on wide screens and stack the cards on narrower screens.

- Align paired Dashboard cards and reduce the height of empty task, deadline, and project states.

- Show the interactive 12-week research heatmap on the Dashboard after the summary metrics.

- Put actionable daily tasks and upcoming deadlines at the top of the Dashboard. Expand completed tasks to undo a completion.
- Improve Quick Notes with a body-first composer, optional writing starters, collapsed metadata, and draft retention across dismissals.

- Standardize Dashboard card spacing between headings and their content, including empty and populated deadline cards.
- Make summary cards clickable across the Dashboard, planner, Work Analytics, Attachments, and Academic Venues. The full card opens its filtered records or related settings.
- Start scheduled tasks automatically, persist task ordering, and add confirmed draft-report removal.
- Add Quick Notes and the 12-week Research Heatmap. Move Quick Notes capture to a labeled bottom-right button that opens directly into the note body.
- Simplify the sidebar branding and use a warm charcoal, ivory, and muted brass logo.
- Scope journal category options to the selected evaluation system and include secondary research fields in catalog filters.
- Add official website actions, improve filter and switch states, and enlarge Work Analytics priority labels.

### Changed

- Repositioned Research Atelier as an open-source, domain-agnostic research workspace for researchers across disciplines.
- Replaced the ocean-specific visual direction with a neutral Premium Minimalist Scientific Workspace system in Light, Dark, and System modes.
- Removed ocean, lighthouse, wave, boat, and discipline-specific default illustrations and copy from the active interface.
- Added first-run generic demo data with explicit `is_demo` markers and safe create/clear controls in Settings.
- Added a documented, optional domain-template extension contract without installing any discipline template by default.
- Added full route/theme regression coverage for 24 routes in Chinese and English across Light and Dark modes.
- Added Component System 2.0 with shared control tokens, accessible custom Select, Combobox, DatePicker, TagInput, Checkbox, Switch, Alert, Toast, Status, and command palette interactions.
- Replaced every visible native select, date input, checkbox, and settings boolean control with shared application components.
- Upgraded Dashboard to a wide 12-column workspace with a 288-300px assistant column, compact controls, real operation timeline, and recent research record summaries.
- Added explicit task archive/restore and recoverable Trash lifecycle with soft deletion and permanent-delete confirmation.
- Added an Empty Trash action with a destructive confirmation and a bulk soft-delete-only purge API.
- Fixed Command Palette search icon spacing by reserving a 40px text gutter independently from the right-side clear action.
- Refined Dashboard global search ownership and aligned Research Activity with a full-height calendar card.
- Rebuilt the desktop Sidebar into four product groups with 248px/68px persisted states, fixed brand/user regions, independent navigation scrolling, tooltips, and a Command Palette trigger.
- Added Academic Venues V1 with conference, journal, special-issue, deadline, watchlist, source, CSV import, and project-association workflows.
- Added local-calendar deadline states and bilingual verification/source labels without fabricating external synchronization.
- Connected the real CCFDDL aggregate catalog with multi-year editions, timezone-aware deadlines, local cache, six-hour background refresh, and failure preservation.
- Connected OpenAlex journal metadata and automatic top-500 catalog initialization without claiming JCR, CAS, or submission-deadline coverage.
- Added a FastAPI lifespan scheduler, process-wide refresh locks, bounded retry/backoff, source health, sync logs, and a bilingual Sync Center.
- Added user-edit field protection so future automatic synchronization cannot overwrite manual corrections.
- Kept publisher Special Issue discovery explicitly unconfigured after verifying that the reviewed publisher sources do not expose a stable common public feed.
- Added an extensible journal-ranking system registry and independent multi-year `journal_evaluations`.
- Added SCI/SCIE/SSCI/EI/JCR/CAS/CCF/Peking University Core/CSCD/CSSCI/Scopus/DOAJ support with source, subject, verification, confidence, and notes.
- Added journal evaluation filters, multiple evaluation tags, complete history details, manual CRUD, and CSV import.
- Migrated existing JCR, CAS, and indexing fields into evaluation history without deleting journals, favorites, notes, or project links.
- Fixed conference year filters to use `conference_editions` rather than the empty summary start date.
- Added independent conference and journal facets APIs so selected filters do not erase their own available options.
- Replaced repeated ambiguous “All” labels with field-specific filter labels.
- Added on-demand Crossref journal metadata enrichment by ISSN while keeping ranking history source-separated.
- Added Calendar View All, equal seven-column date alignment, selected-day status/due details, and internal task scrolling.

### Added

- Added Research Planner Overview, Daily, Weekly, Work Log, Reports, and Work Analytics routes on existing Project and Task records.
- Added optional task scheduling times, planned/actual duration, rescheduling history, and Academic Venue deadline conversion.
- Added weekly goals, structured work logs, report review/version/stale-state handling, and Markdown/DOCX/PDF export.
- Added unified local Research Attachments with multi-file progress, unknown extensions, versions, SHA-256, typed multi-resource links, guarded deletion, and storage settings.
- Added a Dashboard planner summary, Project Detail Planner/Files tabs, global search coverage, and optional attachments in creation and editing flows.
- Added Alembic migration `9a7c2e4d1b33` without rewriting existing project, task, note, or venue data.
- Added isolated Planner browser QA and report export evidence under `outputs/planner-qa/`.
- Phase 0 project foundation documents and local-first architecture.
- React/Vite frontend shell and shared UI design system.
- FastAPI/SQLite backend with health, dashboard, project, task, settings, storage, backup, and log APIs.
- Phase 1 dashboard, project CRUD, project detail, task Kanban/list, and settings foundation.
- Task calendar, global search, Python interpreter registration, IDE path settings, and database backup/restore.
- Production bundle serving through FastAPI at loopback.
- End-to-end verification, responsive screenshots, and real UI interaction tests.
- Historical: Soft Ocean Blue global UI redesign based on an earlier reference image; superseded by the neutral product direction.
- Complete Simplified Chinese and English resources with i18next and persisted language preference.
- Live research calendar page with month, week, and day task views.
- Historical: Ocean welcome banner and local SVG product illustrations; superseded and removed from the active interface.

### Fixed

- Replaced the one-shot Windows login launcher with a persistent per-user backend supervisor that does not open a browser.
- Added verified process identity, duplicate-start prevention, bounded backend restart backoff, one hidden `pythonw.exe` supervisor, and safe stop behavior without a periodic watchdog.
- Added separate health reporting for database and attachment storage.
- Added bounded Uvicorn application/access log rotation and supervisor/bootstrap log rotation.
- Added environment-configurable API host/port and Vite development proxy while preserving the standard FastAPI ASGI entry.
- Prevented dialog entrance animation from overriding modal centering.
- Made project cards reliably clickable without intercepting their action menus.
- Preserved UTC timestamps as timezone-aware values through SQLite.
- Corrected local calendar date keys so task deadlines do not shift across UTC boundaries.
- Closed SQLite backup connections explicitly to avoid Windows file locks.
- Replaced hardcoded interface strings with locale resources and localized dates/numbers.
- Kept language switching independent from route and in-progress search state.
- Corrected the global search shortcut label to `Ctrl + K` for Windows and guaranteed focus moves to the search input.
- Added complete Light, Dark, and System theme support with a unified ThemeProvider and pre-render persistence.
- Added theme-aware shadows/scrims and full component adaptation.
- Added theme-aware ECharts rendering and bilingual theme controls.
- Added Academic Venues schema migration `8535bc2328c5` without rebuilding or deleting existing user data.
- Added schema migration `0b333b1f9fab` for conference editions and synchronization metadata without deleting existing venue, project, or task records.
- Added schema migration `35d3bdbd6201` for journal ranking systems and evaluation history, including legacy field migration.
- Added isolated browser regression coverage for Sidebar state, Academic Venues CRUD/deadlines/watchlist, project associations, bilingual UI, and Light/Dark layouts.


## 2026-12-13

- Unified recoverable deletions under Workspace Trash, including attachments with their saved versions and resource links.
- Added an adjustable Pomodoro cycle to Home with persistence, long breaks, completion counts, and optional automatic transitions and desktop notifications.
- Added automatic completion archive and elapsed minutes. Retained completed history in calendar and daily views and promoted scheduled starts to high priority.
- Improved expired deadline links, project controls, date picker layout, next-day rescheduling, and task schedule readability.

- Compact the Home work cards and expose per-session timer duration, a pending-task picker, and free-form focus subjects.
- Open Workspace Trash in a shared modal, preserve separate archive entry points, and restore confirmed single and bulk permanent removal with dependency protection.

- Add Trash categories, snapshot-scoped batch restore, batch movement from the task archive to Trash, and tighter list spacing.
- Align the Home preview cards, enrich project details, simplify the Pomodoro footer, and enlarge Work Log text.

- Tighten Pomodoro settings, project progress, and the Trash toolbar. Add a paged task preview to Home and an inline Work Log archive scope.
- Show break prompts and the active focus subject. Record completed focus sessions and show a date-range chart with their event history.

- Compact Home project and task previews to a single entry per page. Standardize Pomodoro action hover feedback. Label completed archives and allow unarchive while preserving the completed state for tasks and projects.

- Standardize Today navigation, align the reschedule shortcut with its date field, and provide examples in work log inputs.
- Refresh focus statistics and its chart, correct the AI Assistant breadcrumb, and align project overview tiles with larger progress and cross-year date labels. Widen the project grid progress bars and enlarge weekly work log previews.

- Use the shared calendar in Work Log filters, widen Project list progress, and enlarge table headings. Place Pomodoro statistics next to the title and remove the extra Trash separator below its filters.
- Increase month-calendar task text and contrast, and contain the wide Task Board calendar inside its own scroll area on phones.
- Show the recorded completion time and formatted total duration in completed task cards and list rows.

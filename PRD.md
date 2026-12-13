# Research Atelier Product Requirements

## 1. Product

Research Atelier is an open-source, domain-agnostic, local-first research workspace for managing the full research loop: projects, tasks, literature, datasets, Python analysis, AI experiments, notes, writing, and review.

The first release runs as a browser application served from the user's Windows computer. Research files remain in user-selected local directories unless the user explicitly chooses an external action.

## 2. Users and Jobs

Primary users include computer science and AI researchers, physical and engineering researchers, earth and environmental scientists, biomedical and life scientists, materials and chemistry researchers, and any researcher who needs to organize projects, literature, data, code, and experiments. No discipline is treated as the default.

Core jobs:

1. See which projects and tasks need attention today.
2. Create and maintain research projects without losing context.
3. Move tasks through a research workflow and retain completion history.
4. Keep scientific files in known, user-controlled directories.
5. Later, connect those files to analysis, AI, notes, and writing workflows without silently uploading them.

## 3. Phase 0 Acceptance

- Frontend and backend start on Windows.
- Browser reaches the application through loopback.
- API health and database read/write work.
- Shared layout, navigation, design tokens, dialogs, menus, tooltips, toasts, loading, empty, error, and offline states exist.
- Initial SQLite schema and Alembic migration are present.
- Required project documents exist and agree with the implementation.

## 4. Phase 1 Acceptance

- Dashboard counts, recent projects, today's tasks, recent experiments, and 7-day activity come from the database. The pending-task metric opens active tasks filtered to pending statuses.
- Empty databases return zero counts and empty states, not fabricated values.
- A user can create, edit, archive, search, filter, sort, list, and open projects.
- Project detail has Overview, Tasks, Literature, Datasets, Experiments, Notes, and Files tabs; Phase 1 tabs label later-phase content honestly.
- A user can create, edit, delete/archive, complete, move, search, filter, and view tasks in Kanban or list mode.
- Project and task changes survive backend restart.
- Settings can save general preferences, manage storage locations, register Python interpreters, save IDE paths, create database backups, and read operation logs.
- Storage validation rejects nonexistent paths, files, Windows roots, and protected system locations.
- No scientific original file is overwritten or permanently deleted by Phase 1 actions.

## 4.1 UI Redesign and Internationalization

- Apply Premium Minimalist Scientific Workspace: neutral light surfaces, one restrained accent, 248px expanded navigation, 68px collapsed navigation, and a compact right-side context panel.
- Remove ocean, lighthouse, wave, coast, and other discipline-specific decorative defaults from the product shell.
- Dashboard structure: welcome banner, five quick actions, four real statistic cards, project progress, weekly tasks, research calendar, and AI assistant.
- The first visit defaults to Simplified Chinese.
- Users can switch between `zh-CN` and `en-US` from the top bar without changing routes or losing page input.
- Language preference persists in localStorage and the existing `appearance.language` setting.
- Every navigation label, page title, form label, status, dialog, toast, empty state, and placeholder is sourced from translation resources.
- The toolbar breadcrumb follows the sidebar hierarchy. Group labels link to their landing page when it differs from the current route. When the current breadcrumb already names the page, its main heading stays available to assistive technology and is visually hidden. Keep distinctive headings, descriptions, and actions in the body. Page headers omit sidebar group labels.
- Each sidebar group defines a default page among its sidebar destinations. Its breadcrumb links from sibling pages to that default and shows both labels as text on the default page. Research Resources opens Resource Overview, Research Tools opens Analysis, and Personal opens Quick Notes.
- Resource Overview reuses the catalog and attachment overview APIs to display actual counts for conferences, journals, upcoming deadlines, and attachments. Each summary links to its working module and can retry load errors independently. The overview uses the standard breadcrumb and keeps Academic Venues as its own child page.
- Present global search as one toolbar icon with Ctrl+K. Search fields inside a list remain scoped to that list.
- Dates use `Intl.DateTimeFormat`; numbers use locale-aware `Intl.NumberFormat`.
- Planned modules must remain honest about unavailable functionality and must not show fabricated data.

## 4.2 Theme System

- Support Light, Dark, and System modes from the global toolbar and Appearance Settings.
- Default to Light and preserve the user's previous mode.
- Apply theme before React renders to avoid a light flash when a dark preference is stored.
- Persist the mode to localStorage and the existing `appearance.theme` setting.
- Apply the approved muted green palette to shared surfaces, interactive accents, focus indicators, and the research heatmap in Light and Dark. Keep status and categorical colors distinct.
- Verify normal text, primary buttons, and current navigation labels against their respective backgrounds in both modes. Check the live controls at desktop and phone widths.
- Adapt navigation, cards, forms, dialogs, dropdowns, tooltips, toasts, tables, empty/error/loading states, calendars, and charts.
- A user-selected Light or Dark mode takes precedence over system appearance.

## 4.3 Generic Content and Demo Data

- Product defaults, sample projects, placeholders, assistant prompts, labs, and empty states must remain cross-disciplinary.
- A fresh empty workspace may create one generic project and several generic tasks.
- Demo records are identified by `is_demo`; clearing them archives only demo data and never touches user records or scientific files.
- Literature, dataset, and Python demos are not created while those modules remain planned and non-operational.
- Domain workflows such as machine learning, remote sensing, signal processing, simulation, biomedical analysis, materials science, or ocean science may be offered later as optional templates, never global defaults.

## 4.4 Interaction Design System 2.0

- All pages use shared control heights, radii, borders, focus rings, menu surfaces, and motion tokens.
- Project and task selects use a custom keyboard-accessible Select.
- Project assignment uses a searchable Combobox.
- Project and task dates use a localized custom DatePicker.
- Task tags use a token-based MultiSelect input.
- Forms expose required, error, disabled, loading, and helper states through one form-field contract.
- Dialogs, popovers, dropdowns, tooltips, command palette, alerts, empty/loading states, and toasts share one visual system.
- Native browser selects are not used as visible primary controls.
- Components without a real workflow are deferred rather than implemented as static demonstrations.

## 4.5 Sidebar and Academic Venues

- Sidebar groups are Workspace, Research Planner, Research Resources, Research Tools, and Personal.
- Match the approved sidebar proposal in `outputs/sidebar-navigation-proposal/sidebar-preview.html`: 13 px group headings and links, subtle dividers, and a green current-page highlight with a side marker. The Chinese tools heading is 科研工具.
- Sidebar expanded/collapsed widths are 248px/68px; state persists across reloads.
- Brand and user regions stay fixed while the navigation region scrolls independently.
- Collapsed navigation uses centered icons, active markers, accessible names, and right-side tooltips.
- The toolbar search icon and Ctrl+K open the same Command Palette.
- Academic Venues is linked under Research Resources and uses the same router, theme, translation, controls, overlays, and feedback system.
- Project Detail includes Submission Targets linked through Academic Venues without creating another Project model.

## 4.6 Research Planner and Research Attachments

- Research Planner is the integrated planning, actual-work logging, reporting, analytics, and evidence layer of the existing workspace.
- The existing `tasks` entity is extended for Planner data; a second parallel work-task entity is not introduced.
- Daily shows planned tasks for one local calendar date in list and schedule views, with optional start/end time, planned and actual duration, completion, and user-confirmed rescheduling.
- Weekly goals reuse Projects and link many existing Tasks. Goal progress counts distinct linked task IDs.
- Week View uses 14 px weekdays, dates, and task titles. An empty week shows the seven date headings and one compact empty message. Populated weeks keep the task cards readable on narrow screens.
- Work Logs record actual work separately from plans. Multiple logs per day are supported, including explicit outcomes, problems, solutions, unfinished items, next plans, work type, duration, project, task, note, and attachment links.
- Daily and weekly Reports are generated from persisted records into editable drafts. Generated reports separate plans from actual work, derive outcomes only from explicit Work Log fields, and never infer results from task completion.
- The report empty state opens the generator for the selected Daily or Weekly filter. All Reports defaults to Daily.
- Confirmed reports require explicit review. A later content edit creates a new version and returns the report to review; list/detail views flag reports whose source records changed after generation.
- Report exports support Markdown, DOCX, and PDF without modifying source attachments.
- Research Attachments are one shared system for Projects, Tasks, Weekly Goals, Work Logs, Reports, and existing Notes. One physical file can link to multiple resources.
- Attachment upload is always optional. Creating a Project, Task, Weekly Goal, or Work Log cannot be blocked by a missing attachment.
- Attachments support unknown extensions, multiple versions, searchable metadata, category/stage, project association, safe download, and guarded deletion.
- Files are stored outside SQLite in a validated local storage adapter. Absolute filesystem paths are not returned to the browser.
- Planner Analytics uses real database records. Missing elapsed-time data never becomes estimated work time.
- Academic Venue deadlines can create a Planner task while retaining a source reference.

## 4.7 Local Service Lifecycle

- The backend starts after the current Windows user signs in; it is not claimed to run before sign-in.
- A persistent per-user supervisor owns backend recovery and never opens a browser.
- Duplicate supervisors/backends are prevented with a mutex, health checks, port checks, and `IgnoreNew`.
- A verified backend is restarted after unexpected exit using bounded backoff.
- No periodic watchdog task or trigger exists. One hidden `pythonw.exe` supervisor owns backend recovery for the full user session.
- User stop disables automatic recovery until an explicit start.
- Unknown listeners on port 8000 are never terminated.
- Health reports service reachability, database, and attachment-storage status separately.
- Backend, supervisor, and access logs rotate at bounded size.
- Host, port, database, storage, and log locations are environment-configurable; the standard ASGI app entry remains available for future non-Windows deployment.

## 5. Functional Requirements

### Dashboard

- Four database-backed summary cards: active projects, pending tasks, literature, experiments.
- Dashboard uses the full desktop content width with a `1600-1680px` outer ceiling.
- Main content uses a 12-column grid; the desktop assistant column is `288-300px`.
- Welcome and quick-action areas stay compact so research content receives the primary visual weight.
- Projects and tasks use the first `7/5` grid row; real activity and calendar use the second `7/5` row.
- Keep one global search icon in the toolbar. Retain list-specific search and filters within each list.
- Research Activity and Research Calendar share one grid row and equal card height.
- Calendar day cells use seven equal-width columns; selected-day tasks expose status and due date.
- Recent literature, datasets, and experiments are summarized from persisted records.
- Recent activity timeline uses operation logs only and never invents events.
- Recent projects ordered by update time.
- Tasks due today with persistent completion behavior.
- Seven-day activity chart using event timestamps only.
- Recent experiment list with empty state.
- Assistant panel displays model configuration guidance until a model is configured.
- Upcoming deadlines cover the next seven days.
- Quick access routes only to implemented project, task, calendar, and settings workflows.
- AI remains visibly unconfigured until a real provider is connected; no fake chat or send behavior is allowed.

### Projects

- Separate the unarchived Project List and Archived views. Count both independently of search filters. An empty unarchived view links to Archived when archived projects exist.
- Restore newly archived projects to their saved pre-archive state. Legacy archives require the user to choose a working state.
- Offer separate Archive and Delete actions in the project list, grid, and details. Delete sends the project to Trash and supports restoration to its previous state. Permanent deletion is available from Trash after confirmation and preserves linked tasks, reports, and physical attachments.
- Allow confirmed module-scoped Empty Trash across all pages of Projects, Weekly Goals, and Work Logs. Report-linked logs remain in Trash and the result reports how many were retained.
- Weekly goals and work logs follow the same deletion workflow. Reports retain their source records when a work log is moved to Trash. A report-linked work log cannot be permanently deleted.
- Verify current and archived records, restore, permanent deletion, attachment preservation, report provenance, and search and analytics filtering with both existing and migrated SQLite data.

- Fields: name, description, category, status, start date, deadline, color, progress.
- Status: Planning, Active, On Hold, Completed, Archived.
- Grid and list displays.
- Search, status filter, sorting, pagination-compatible API, and empty/loading/error states.
- Archive is a soft delete. Opening an archived project is blocked by default.

### Tasks

- Fields: title, description, project, status, priority, start date, due date, tags.
- Status: To Do, In Progress, Completed, Cancelled.
- Priority: Low, Medium, High.
- Kanban drag changes status and persists. A move menu provides a keyboard-accessible alternative.
- Completion sets `completed_at`; reopening clears it.

### Academic Venues

- Conferences, journals, and special issues are independent database records.
- CCFDDL initializes and refreshes the conference series catalog automatically, including multiple editions, CCF ranks, official links, places, timezones, rounds, and deadlines.
- The CCFDDL refresh interval is six hours and runs through the FastAPI application lifespan scheduler.
- OpenAlex initializes the top 500 journal metadata records and refreshes them weekly.
- The last successful raw snapshots are cached locally; reads use SQLite and remain available offline.
- Manual entry and UTF-8 CSV import are real, persisted workflows.
- Conference and special-issue deadlines use a unified local-calendar-day countdown.
- Timed CCFDDL deadlines preserve the original timezone and expose the exact UTC instant.
- Journal metadata and Special Issue calls remain separate concepts.
- Journal evaluations are independent records supporting multiple systems, years, subjects, source URLs, and verification statuses.
- Initial evaluation systems include SCI, SCIE, SSCI, EI, JCR, CAS, CCF, Peking University Core, CSCD, CSSCI, Scopus, and DOAJ; custom systems can be registered without schema changes.
- Journal list and facets support system, category, year, subject, publisher, and text filtering.
- Journal details expose complete evaluation history and allow manual add/edit/archive while preserving all prior years.
- Existing JCR/CAS/indexing fields are migrated into evaluation history records without deleting journals, watches, notes, or project links.
- Watchlist entries support notes, reminder lead days, and an existing project association.
- Project Detail exposes linked conferences, journals, and special issues.
- User edits to synchronized fields are protected from later automatic overwrite.
- Sync Center reports source health, last success, next run, counts, failures, and manual/scheduled trigger history.
- Publisher Special Issue discovery remains `not_configured` until a stable, legally accessible common source is verified.
- Failed or unavailable sources never delete or truncate the last successful catalog.

### Settings

- General, Appearance, Storage, Python Environments, IDE Integration, AI Models, Data Security, Backup & Restore, System Logs.
- Phase 1 settings persist through API calls.
- Storage paths are validated by the backend. File migration and relinking are explicitly deferred.
- AI configuration is not claimed connected before Phase 6.

## 6. Non-Functional Requirements

- Local API binds to `127.0.0.1` by default.
- API validates all untrusted input and rejects path traversal.
- No secret values in source, frontend storage, operation logs, or documentation.
- SQLite stores metadata and structured records, not large scientific arrays.
- Main views support desktop widths from 1024 to 1440 and responsive fallback below 1024.
- Primary controls have visible keyboard focus; motion respects `prefers-reduced-motion`.
- Database backups are separate from future research-file backups.

## 7. Phase Boundaries

Phase 1 does not implement PDF extraction, scientific file parsing, Python subprocess execution, analysis computation, cloud/local AI calls, writing export, or full research analytics. Their routes use an honest planned-state page and do not offer fake actions.

## 8. Risks

- Python execution cannot be treated as safely sandboxed merely because paths are validated.
- Credential storage must move to Windows Credential Manager or an equivalent OS-backed secret store before API keys are accepted.
- Native folder selection depends on an interactive Windows desktop session.
- Large datasets require bounded server-side reads and pagination in later phases.

 
## 2026-12-04 Workspace workflow update

- Automatically start active To Do tasks at their local start date and time. A date without a time starts at midnight. A scheduled time with only a due date uses that date. A due date alone remains a deadline. An explicit move back to To Do pauses automatic starting until the schedule is edited.
- Persist relative task ordering across reloads in the active board, task list, and Daily list. The Daily timeline remains chronological. Dragging onto a board column can also change status. Provide keyboard reordering and preserve filtered-out tasks.
- Allow draft-only removal through an explicit confirmation. Preserve the archived draft, source links, versions, and physical attachments.
- Scope journal ranking categories to their evaluation system, expose all recorded research fields, and provide official-site actions only when a valid official URL is present.
- Implement Quick Notes on the existing notes table with required content, optional title and research field, and an editable calendar date. Provide a labeled quick-capture button fixed to the bottom-right of the app shell on desktop and touch screens, alongside the searchable Notes page. Open the note body on first focus. Saving or dismissing the dialog restores focus to the launcher and keeps the current route and scroll position.
- Show a 12-week research heatmap using actual completed tasks, work logs, and notes by local calendar day, with per-day counts and zero-activity days. Surface the same interactive card after the Dashboard statistics and in Work Analytics and Research Analytics. Dashboard task completion and undo refresh the heatmap.
- Show a weekday label for all seven heatmap rows. In any of the three placements, use the available card width for the chart and selected-day details. Place details beside the chart only when the card itself is wide enough. Explain a selected day with no activity.
- Research Analytics displays the date range and matching totals for active days, completed tasks, work logs, and quick notes above a full-width heatmap and selected-day detail. A day with at least one event counts once as an active day. Zero activity, loading, and failed loads each have their own state. Link to Work Analytics for more detailed work metrics. Verify populated and empty data at desktop and phone widths with the existing activity endpoint.
- Quick Notes can record microphone audio and queue multiple local files in the same editor. Start and stop are explicit. A recorded clip is playable before save. The user can save a note with media and an empty body, with a title derived from the recording or file when needed. Saved attachments can be downloaded, and saved audio can be played in the editor.
- Save note data before uploading its attachments through the existing local attachment API. Keep any failed files queued for retry against the saved note and avoid reuploading files already acknowledged by the server. Release microphone tracks after stopping, cancellation, or editor teardown. Verify recording, file-only saves, reopen, and upload recovery in a disposable workspace.
- Apply Lenso UI design principles through the existing shared components and token architecture. Use grayscale placeholders, recognizable switches, differentiated selection, and sparse copy. Validate desktop/mobile, both themes, user data compatibility, and the normal browser/API flows.

## Research Atelier brand mark

Use the approved Observation robot mark in the sidebar and browser tab. The chamfered housing, circular lens, and two signal bars retain the approved vector geometry. Use graphite on light surfaces, soft white on dark surfaces, and signal green in the lens. Verify the 40 px sidebar and 16 px favicon through the production entry. Deliver editable Illustrator files for both colorways and a design guide.

## Clickable Summary Cards

- Dashboard summary cards open active projects, pending tasks, recent literature, and recent experiment records. Use the existing persisted record sources.
- Other planner, attachment, analytics, and venue statistics open their corresponding lists, details, or settings. Use a shared arrow, whole-card interaction, keyboard access, and empty states.
- Work Analytics task details use the same date range and completion or overdue definitions as their summary. Verify desktop and touch activation, keyboard focus, and unchanged summary values.

## Daily Workspace and Quick Capture

- The Dashboard opens with today's actionable task list and the next seven days of deadlines. Keep the welcome compact. On narrow screens the reading order is today, deadlines, shortcuts, and statistics. Calendar and task records remain reachable through their existing routes.
- Use the existing daily planner date rules and task ordering. Show pending tasks first and show completed tasks in a collapsed group with undo. Upcoming deadlines start tomorrow. Toggling a task refreshes all affected views and failures remain retryable.
- Use the existing global Quick Notes button to open a body-first composer. Offer a small set of optional research prompts that preserve typed text. A compact metadata control exposes date, title, and research field. Save the note with the existing note API and provide a direct link to the existing Notes page.
- Dismissing quick capture preserves the unsaved draft for the current workspace session. A successful save clears it. A failed save retains all fields for retry. Restore launcher focus without scrolling after dismissal or save.
- Use Research Atelier's existing semantic tokens and shared components. The fixed-data layout preview is the visual baseline for the redesign. Integration adds persisted data and working controls. Verify 1440px desktop and 390px mobile in both themes, bilingual labels, task completion and undo, note creation and retry, and the established keyboard and link behavior.

## Daily workflow acceptance (2026-12-13)

- Recover deleted workspace records from Daily Work and a shared destination. Retain attachment bytes, associations and existing archive state. Verify with an isolated database.
- Keep completed tasks in historical calendars and summaries. Verify scheduling, manual duration overrides, rescheduling across weekends, and the completion-archive setting.
- Group project progress, current tasks and deadlines on Home. Add a persistent Pomodoro cycle with configurable focus, short break, long break, and cycle length. Verify pause, resume, reset, skip, elapsed-time recovery, optional auto-start, reminders, and local daily focus counts.
- Check the date picker footer, date navigation, Kanban metadata, expired deadline links, project hover tracks, detail type scale and touch targets at desktop and phone sizes.

### Home and Trash follow-up

- Keep Home work cards content-sized. Set an individual session duration on the timer, link an active task regardless of date, or name a free-form focus activity. Keep session choices through reload. Preserve defaults and task states.
- Open the same Trash modal from the sidebar and work pages without changing the current route. Keep archive access separate.
- Confirm individual permanent deletion and snapshot-based Empty Trash. Protect referenced records and independent research files. Verify mixed types, original records, newer deletions, and 320 px layout with disposable fixtures.

### Archive and dashboard refinement

- Filter the shared Trash by record type and show a Today’s Tasks filter using the same local start, due, and completion dates as the calendar. Restore and empty the selected filter across all pages after explicit confirmation.
- In the task archive, move the archived snapshot to Trash with one confirmed action. Preserve archived records created after that snapshot and leave active tasks alone. Verify automatic completion archive and calendar visibility.
- Increase work log readability and tighten Trash rows. Align the Home work preview and timer cards at desktop widths, show project status, completed task counts, and schedules, and simplify the timer footer.

### Compact workspace controls

- Put Restore defaults, Cancel, and Save in the same Pomodoro settings footer. Restore changes the draft until Save. Verify the buttons fit at 320 px in both languages.
- Use one compact project progress display in grid, table, and detail views. Preserve the numeric value at zero and keep a subdued, short track. Show Archive and Delete as labeled project detail actions.
- Put the selected Trash count beside the category selector. Match the Work Log list and archive switch to the Projects toolbar, including counts, filters and pagination. Keep archive and Trash distinct and preserve the ability to move an archived log to Trash.
- Show up to three pending tasks per Home project. Provide compact previous and next page controls when more tasks exist, without activating the project link.
- Add a brief, localized prompt for short and long Pomodoro breaks while preserving the countdown and focus layout.
- Show the current task or activity during an active focus session. Allow an initially empty focus session to be assigned a subject without interrupting the countdown.

- Record a completed focus round with its subject, start and end times, and active minutes. Exclude skipped and reset rounds and all breaks. Add a local 7/30-day statistics dialog with a daily duration line and a paged session list. Preserve prior timer preferences and aggregate counts.

- Keep fixed vertical gaps between Pomodoro mode, subject or break prompt, and countdown, even alongside a taller project card. Show completed archived tasks in the board and list while keeping unfinished archived tasks out of those views.

### Home density and independent completion archive

- Show one compact project and one single-line pending task on Home, with paging for the other recent projects and pending tasks. Preserve aligned desktop cards and readable mobile controls. Verify long titles, multiple projects and pending pages.
- Use the same hover surface for secondary Pomodoro controls and mode choices, and shared tooltips for the timer's accessible action labels. Retain a distinct primary start/pause button and check light and dark states.
- Apply the existing completion-archive setting when a project becomes Completed as well as when a task completes. Show Completed and Archived together for completed archived projects, and show Archived on completed task cards and rows. Project status filtering for Completed includes the completed archive history, while the default list and archive counts retain their existing scope. Existing archived projects with unknown prior status continue to require a status choice for unarchive.
- Offer Unarchive in the visible completed task and project flows. Preserve completion status, dates and actual minutes, and ensure saving unrelated fields after unarchive does not rearchive the record. Verify old archived data, both values of the preference, a fresh completion transition, and cancellation or continuation through the existing flows. Reuse the existing archive timestamps and restore endpoints.

### Date controls, work entry, and chart readability

- Use the compact borderless arrow-and-text group shown in the deadline calendar for date navigation in Home, Research Calendar, Task Calendar, Daily Work, Weekly Work, and Venue deadlines. Preserve Today and Back to today semantics, the weekly shortcut, deadline pagination reset, and the form date picker's footer shortcut.
- Place the next-day reschedule shortcut alongside its date field. Preserve the minimum date and schedule rules. Use non-persisted, localized examples in each work-log text or number field, with visible labels and submit-time validation.
- Redesign focus statistics within the existing theme. Keep the range switch, show total time and round count, and label minutes beside the trend heading. Ensure dates and integer ticks remain readable on mobile. Show an explicit empty state for a range with no completed sessions. Retain session details and chart hover values.
- Give the top-level AI Assistant its own breadcrumb. Align both project overview panels along the top and bottom on desktop. Use matching metric typography and a full-width progress track inside the progress tile. Project grid cards also use their available row width for research progress. Weekly work log previews use 16 px titles and 14 px metadata. Use the year for project dates outside the current local year.
- Verify a populated and empty chart, form examples, minimum-date selection, every Today entry point, narrow layouts and same-year/cross-year displays against an isolated browser fixture. No API or data migration is needed.

### Work-log filters and readable list tables

- Match both Work Log date filters to the shared date picker. Clicking anywhere on the date trigger or opening it from the keyboard should show the same calendar used in forms. Keep independent URL dates, page reset, Today, and Clear.
- Fill the available progress space in Projects grid and list, including the zero track, and use the available Home metric width for positive progress. Keep horizontal scrolling inside dense tables on phones.
- Keep the Pomodoro statistics action next to the card title. Leave the daily count and settings at the far end of the header. Use spacing alone below the Trash filter and preserve the row separators.
- Make Task Board month tasks readable at 14 px, including completed tasks. Keep weekday headings clear, allow two lines for task previews, and keep narrow horizontal scrolling inside the calendar.
- Give project, task, attachment, work analytics and operation log table column headings a readable 15 px weight and contrast. Verify Work Log range selection, URL reload and clearing plus desktop and narrow table layout with Edge.
- Show recorded completion time and actual total duration for completed tasks in the Task Board cards and list. Use minutes below one hour and hours with any remaining minutes thereafter. Retain the unknown state when no duration was recorded.

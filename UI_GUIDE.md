# Research Atelier UI Guide

## 1. Direction

Lenso UI–inspired research workspace.

- Soft green-gray canvas, white layered cards, and a muted green accent drawn from the approved sidebar proposal.
- Professional, calm, and information-dense without resembling a traditional ERP.
- The shared application controls use neutral content layers, restrained borders, and clear selection states.
- No discipline-specific illustration, mascot, coastline, lighthouse, wave, boat, or signal motif is part of the global product shell.

## 2. Tokens

Tailwind semantic roles resolve to the theme variables defined in `src/styles.css`.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#EDF0EE` | `#101411` |
| Sidebar | `#F8FAF8` | `#191E1B` |
| Surface | `#FFFFFF` | `#202722` |
| Border | `#E1E8E3` | `#303A34` |
| Primary | `#38644F` | `#A5CDB5` |
| Primary button text | `#FFFFFF` | `#15221A` |
| Selection background | `#E1EEE5` | `#273D32` |
| Sidebar current-page text | `#234736` | `#D0EDDC` |
| Focus and sidebar marker | `#47785F` | `#89B99D` |

- Cards, menus, dialogs, calendars, and charts share theme tokens. Keep warning, error, and categorical data colors distinct.
- Scrims and shadows use dark-theme variables rather than light-theme colors.
- Theme changes use a 180ms color-only transition and respect reduced motion.

## 3. Type and Geometry

- Chinese: Microsoft YaHei / Noto Sans SC. English: Inter. Code: Cascadia Code.
- Page title 24px/600; section 16px/600; card title 14px/600; body 14px/400; auxiliary 12px; buttons 13px/500.
- Sidebar 248px expanded and 68px collapsed on desktop; top bar 60px; content padding 20-24px.
- Card radius 16px, control radius 10px, menu radius 14px, dialog radius 20px.
- Cards use the theme surface, border, and shadow tokens.
- Hover lift is limited to 2px with a neutral shadow.

## 4. Layout

- Sidebar groups: Workspace, Research Planner, Research Resources, Research Tools, and Personal.
- Group headings are 13 px bold, with thin dividers between groups. Menu items are 13 px, with 36 px desktop rows and 44 px drawer targets. Show the current route with semibold text, a green tint, and a side marker.
- Brand and user regions are fixed; only the navigation region scrolls.
- The sidebar footer presents the display name and a service dot. Both avatar controls open the shared account menu for service status, recheck, and creation shortcuts. Keep AI Assistant and Settings in sidebar navigation.
- Project, weekly goal, and work log actions distinguish Archive from Delete. The delete confirmation explains recoverability. The Trash dialog offers restoration and a separate permanent-delete confirmation. Use the Archived view to move older archived planner records to Trash.
- Project List and Archived are separate views with counts. The Project List status select filters unarchived states, and an archive-only workspace offers a direct link to Archived. Unarchive shows the saved status or asks for a status for older projects.
- Empty Trash confirms the module and total across pages. The result reports records removed and work logs retained due to report links.
- Collapsed items center their icons, retain active markers, and expose translated tooltips.
- Dashboard uses the available width after the sidebar, with a `1680px` maximum and `28-36px` horizontal padding on desktop.
- On desktop, give Today's Tasks and Upcoming Deadlines roughly two-thirds and one-third of their row, with a 17rem minimum for deadlines. Research activity and the calendar use the 12-column grid further down.
- Main sequence: compact welcome, today’s tasks, upcoming deadlines, quick actions, statistics, Research Heatmap, and supporting cards. Today’s pending tasks are directly actionable. Expand completed tasks to undo a completion.
- Open global search from one icon in the top toolbar or with Ctrl+K. Center its dialog in the viewport and keep the results scrollable. Keep list-specific filters within their pages.
- Give the toolbar one breadcrumb that reflects the sidebar group and current page. Link parents with a distinct landing page and use a back arrow when a parent link label cannot fit. Visually hide a page heading when the current breadcrumb already displays the same text. Keep the page actions in the header and retain distinctive headings such as project names.
- Use at least 13 px text for card and section navigation actions such as View Logs and View All. Keep a visible keyboard focus indicator and at least 32 px of control height.
- Align card header actions to the heading row. Put any needed subtitle below the row so its length does not shift the action off the title's alignment.
- Research Resources, Research Tools, and Personal return directly to Resource Overview, Analysis, and Quick Notes, respectively. The default page uses the same breadcrumb treatment as Work Overview.
- Project and task pages may retain page-local search fields, but those must not be presented as global search.
- Leave 16 px from a Dashboard card header to its first content block. Use 8 px in Today's Tasks and Upcoming Deadlines, and use the completed-task disclosure without a divider.
- Side-by-side Dashboard cards align at both edges. Use compact inline empty states in the task and project rows so the row contracts when it has little content.
- At 1280 px and wider, the Research Heatmap shares a row with the Planner summary. Narrower layouts stack both cards in reading order.
- On the standalone Research Analytics page, show four period totals above the heatmap. Across all placements, size the chart and selected-day detail to the card. Stack them in narrow cards. Align all seven weekday labels with their rows, shorten Chinese labels on phones, and describe days without recorded activity next to their counts.
- Use 14 px for Dashboard activity and recent-record headings, 13 px for descriptions and empty states, and at least 12 px for compact metadata.
- In Work Overview, use 16 px for section headings, task titles, and deadline empty states. Use 14 px for visible deadline dates, record titles, and supporting copy. Reserve 12 px for brief metadata. Verify both populated and empty lists at desktop and phone widths.
- Use a compact heatmap on the Dashboard so it aligns with the planner summary without adding a large empty area. In Dashboard, Work Overview, and calendar task previews, place the priority badge immediately after the title. Keep room for long titles to wrap or truncate within their row.
- Keep Today's Focus and Next 7 Days equal in width and height when displayed side by side. Align their heading and content offsets. Each card sizes to its own content when stacked.
- Align the headers and content starts across recent records cards in Work Overview. Use a short row with an icon and status for each empty list. Let mixed and stacked cards size to their contents.
- Shared empty states use a 16 px title and 14 px supporting text.
- Let required empty-state and page descriptions use the width available inside their layout. Keep copy that explains a necessary decision, constraint, or recovery step.
- Use 14 px for explanatory text in settings cards and at least 13 px for shared alert, dialog, and form explanations. Allow translated copy to wrap at narrow widths.
- Put the absolute-path prompt in the empty default project root field. In Appearance, preview the active theme with a schematic sidebar, content panel, and three color swatches.
- Use icons, layout, and visible controls to convey location and available actions. Keep copy that communicates a state, guides a decision, or gives an instruction the user needs. A planned module shows a single availability message and a direct link when a related setting is available. The card fits its content on wide screens and stacks its action below the status on narrow screens.
- Use 14 px for the attachment drop-zone prompt and task-link section headings. Use at least 13 px for instructions, empty task-link states, and filenames, with 12 px reserved for compact metadata.
- Use the same compact attachment drop target in forms and in the upload dialog. Center the icon and two-line upload text as a group on both axes.
- Daily Work entries put status and priority beside the 16 px task name, with wrapping where space is limited. Keep 14 px schedule times beside the timeline text on phones and place descriptions below the heading row.
- Use 18 px Daily Work reschedule and delete icons with labels that appear on hover and keyboard focus. Both actions remain visible and tappable on touch screens.
- Quick Notes puts recording and file actions below the body. Show microphone permission and recording states beside the controls, preview completed recordings, and keep queued files visible until they upload.
- In the Quick Notes list, place search and New Quick Note on one aligned row. Give the search field the flexible width and keep the action label visible on phones.
- Use compact Quick Notes dialog chrome and a 10 px gap between the body, media actions, writing starters, and metadata. Keep the media, writing starters, metadata, and footer controls at least 44 px high on phones.
- Align the top and bottom edges of Research Activity and Research Calendar on desktop. Show two recent activity entries and link to the full history. Keep the selected-date empty state short and omit a horizontal divider. Let the cards size to their own content when stacked.
- Calendar cards use a flex-column body, seven equal-width date columns, and a scrollable selected-date task area with title, status, and due date.
- Day numbers in the Dashboard, Task Board, Academic Venues, and AppDatePicker month grids use 14 px tabular numerals. Weekday headings use 12 px.
- In Research Calendar, center each 16 px day number in both axes of empty cells. Center it above the task previews in occupied cells. Use short rows for empty weeks and let occupied weeks grow. Center the task title and priority as a group in month previews where both fit. Narrow month cells prioritize the title and open the day view for full details.
- Center day numbers in both axes of the Dashboard and deadline calendar buttons. Place task and deadline markers independently of the centered number.
- Keep the deadline calendar's Today control interactive. Activating it selects the current day and returns its deadline list to the first page.
- The selected day or week in the Planner date bar uses 20 px on desktop and 16 px on narrow screens. Keep the full localized date visible and allow it to wrap within the navigation controls.
- Task scheduling uses a themed time popover with editable 24-hour hours and minutes. Keep an optional time empty until it is confirmed, and support keyboard confirmation, cancellation, and clearing. Verify the popover inside the task dialog on phones.
- Project color uses a single control with a swatch and hex value. New projects start with light sage green. The popover offers accessible swatches, explicit HEX, RGB, and HSL modes, and screen sampling when supported. Confirm a previewed custom color and persist it in the existing six-digit hex format.
- List color formats in RGB, HEX, HSL order and open the project color popover in RGB mode. In project lists and cards, use a single borderless dot. Adjust the rendered lightness against each theme's surface when needed for visibility while retaining the stored color.
- Use 16 px project names, readable secondary metadata, matching header and cell alignment, and a centered action column. Keep narrow-screen table scrolling within the card.
- Keep the command palette's action rows to an icon and a readable label. Show creation shortcuts before typing. Show matching destinations by page name and group matching records by type after typing.
- Confirmations use an 18 px title and 14 px consequence and actions. A confirmation with only a title, consequence, and actions uses compact padding and an undivided footer. Render the scrollable body when the dialog supplies actual content.
- Use one compact confirmation for moving a task to Trash. Show the task name and recovery behavior in the description.
- Metric detail dialogs use a compact header without a divider, with readable row titles and metadata. Task board lanes size independently to their contents and keep a visible drop target when empty. Task cards group priority, dates, and project information in one wrapping row.
- Statistic cards stay four columns from 1024px upward.
- Below 1024 the today and deadline cards stack ahead of the shortcuts and statistics.
- Below 1024 navigation becomes a drawer and content becomes single-flow.

## 5. Components

- Reuse `PageHeader`, `Card`, `Button`, `Dialog`, `ConfirmDialog`, `EmptyState`, `ErrorState`, status badges, progress, and search dialog.
- Use `MetricCard` for summary values that open records. Keep the full card interactive with a trailing arrow and visible keyboard focus. Use a link for navigation and a button for an in-page action.
- Dashboard-specific components stay in `features/dashboard`.
- The language switcher belongs to the global top bar and displays `中 / EN`.
- The theme control follows the language switch: the icon toggles Light/Dark directly and the adjacent menu selects Light, Dark, or System.
- AI remains “Not configured” until a real model connection succeeds.
- Demo data is labeled as demo at the data layer and clearing it archives only marked demo records.

## 5.1 Academic Venues

- The page uses title/actions, four database-backed summary cards, and four tabs: Conferences, Journals, Deadlines, Watchlist.
- Conference and journal catalogs initialize automatically; empty states explain automatic first sync rather than requiring manual entry.
- Conference cards show current edition, number of synchronized editions, exact next deadline, source timezone, source attribution, and last sync time.
- Journal cards show OpenAlex metadata provenance, works count, h-index, and last sync without implying JCR/CAS rankings.
- Conferences and journals use compact two-column cards on desktop, single-column cards below the breakpoint, and incremental “Load more” rendering.
- In Academic Venues, use 16 px catalog and deadline titles, 14 px names and date values, 13 px labels and actions, and 12 px source and sync metadata. Use the same title and subtitle sizes for project submission targets. Wrap descriptions and action groups within the card. Group deadline date, original timezone, and countdown status, and align provenance with the card actions when room permits.
- Conferences expose field, CCF rank, and edition-year filters; journals expose publisher and research-field filters.
- Every filter displays a descriptive “All …” label rather than repeated ambiguous “All” labels.
- Journal cards show the latest tag for each evaluation system and a clear “No verified evaluation” state when no history exists.
- Journal detail opens complete evaluation history with category, year, subject, source, verification date/status, confidence, notes, and source link.
- Journal detail offers an optional Crossref metadata refresh by ISSN with explicit source attribution.
- Registered systems are loaded from the backend and include SCI, SCIE, SSCI, EI, JCR, CAS, CCF, Peking University Core, CSCD, CSSCI, Scopus, and DOAJ; custom systems remain possible.
- Journals and Special Issues are separate subsections; a journal never receives a fabricated deadline from its submission policy.
- Deadline state is conveyed with text, not color alone.
- Timed deadlines show local time and preserve the original source timezone.
- The deadline month calendar uses seven equal columns, 14 px day numbers, 12 px weekdays, and a 16 px month heading. Center the month above the date controls. Display Today or Back to today in the same borderless arrow-and-text group across date views. Keep the date-picker shortcut below its day grid. Show up to two complete deadline records per page beside the calendar.

- Use 14 px for settings navigation, fields, and actions, with 16 px group headings. Use compact settings groups without repeated page descriptions. Keep path requirements, data-handling limits, and recovery consequences by the related control.
- Use an outlined secondary button for Add to Planner on each deadline record, with a visible label, a plus icon, and loading feedback.
- Project Detail → Submission Targets reuses the existing Project record.
- Sync Center shows each source's status, last success, next run, item count, failure reason, per-source refresh, manual/scheduled logs, and catalog totals.
- Manual entry and CSV import are shown as locally available maintenance sources. CCFDDL and OpenAlex show real health. Publisher Special Issues remain visibly `Not connected`.

## 5.1 Component System 2.0

- Controls use the shared `32/36/40px` height scale and a `10px` control radius.
- Menus and popovers use `14px`, dialogs `20px`, and cards `16px`.
- Project/task filters use AppSelect; project assignment uses searchable AppCombobox.
- Project/task dates use the custom AppDatePicker, not browser-native date inputs.
- Textareas show character counts where a large maximum length exists.
- Task tags use AppTagInput with keyboard token entry and removal.
- Settings boolean choices use AppSwitch; task completion uses AppCheckbox.
- Toast, Alert, Status, Empty, Loading, Skeleton, Progress, and Badge states are shared.
- Detailed APIs and extension rules live in `docs/COMPONENTS.md`.

## 5.2 Research Planner and Attachments

- Planner Overview anchors the day with compact real metrics, focus tasks, upcoming deadlines, recent logs, reports, and attachments.
- Daily Work uses a date navigator, optional schedule times, list/timeline modes, real completion controls, user-confirmed rescheduling, and multiple Work Logs per day.
- Weekly Work combines goals, progress, a seven-column week view, linked tasks, and work records without duplicate task counting.
- Reports use a review-first editor. Drafts separate plans, recorded work, explicit outcomes, problems, unfinished work, next plans, and attachments. Confirmed reports show source freshness.
- Keep one creation entry per record type. Reports keep both generators in the toolbar and emphasize the one matching the active filter. All Reports emphasizes the daily action.
- Attachment fields are explicitly optional and never block creating a project, task, goal, log, or report.
- Attachments use one shared table/list/grid manager with real upload progress, category/stage fields, versions, typed resource links, downloads, and guarded deletion.
- Planner charts and summaries use persisted records only; duration is never estimated from task count.

## 5.3 Backend Service Status

- The top-right local status distinguishes startup, healthy backend/storage, temporarily unavailable backend, database connection error, and attachment-storage error.
- “Check again” only re-runs the browser health request; it is not represented as a Windows process-start control.
- A temporary backend outage is not described as lost or corrupted research data.

## 6. Localization

- Default `zh-CN`; supported `zh-CN` and `en-US`.
- All visible labels, errors, toasts, placeholders, empty states, tooltips, chart legends, and ARIA labels use translation keys.
- User-entered project/task names remain in their original language.
- Use `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, and locale-aware number formatting.
- Do not concatenate manually translated sentence fragments when interpolation is available.

## 7. Interaction and Accessibility

- Visible focus rings on every interactive element.
- Forms retain state during language switching.
- Icon-only controls have translated aria labels.
- Destructive actions use the shared confirmation dialog.
- Drag-and-drop retains a menu-based alternative.
- `prefers-reduced-motion` disables non-essential transitions.

## 8. Visual QA

Verify 1920x1080, 1440x900, 1280x720, 768px, and 390px.

- No page-level horizontal overflow.
- No clipped brand text, buttons, or card actions.
- Calendar task dates remain on the correct local day.
- Chinese and English screenshots are both inspected.


## Workspace Workflow Controls

The workspace applies [Lenso UI design principles](https://ui.lenso.dev/en/docs/react/getting-started/theming/) through the existing shared React controls and semantic light/dark tokens. Unselected filters use a dedicated gray placeholder role. Enabled switches retain a white thumb on the tinted track. Segments mark the selected item with a distinct surface and text.

Task ordering handles expose keyboard-accessible up/down actions alongside drag and drop. The fixed bottom-right Quick Notes button keeps its text on mobile. It opens a body-first form with optional writing starters. Compact metadata reveals the editable date, title, and research field. All Quick Notes links to the searchable list. Dismissal retains the workspace draft and restores launcher focus. Saving clears the draft after the write succeeds. On touch widths, the launcher sits in a separate bottom bar. Page padding and toast positioning leave room for it. Research Heatmap uses arrows to navigate dates and exposes the selected day's activity counts beside the calendar.


## Brand Mark

The approved Observation mark combines a robot sensor housing, a circular lens, and signal bars. Use the graphite original against light surfaces and the soft-white reverse against dark surfaces, with signal green shared across both. The sidebar follows the application theme and the favicon follows the browser color scheme. Verify 16 px for the favicon and 40 px for the sidebar. Match the visual center of the sidebar title to the visible mark in both languages.

## Daily Workflow

Use the same Trash dialog from the sidebar and work pages. Keep archive controls separate and align recovery and permanent removal actions within each row. Keep empty states compact and preserve full-width dividers consistently. Date picker shortcuts appear in a footer below the day grid. Project details use readable section text and 44 px archive and delete targets. The progress track stays visible at zero on both the default and hovered surfaces. Home groups planned work above statistics in independently sized columns. The focus timer uses large tabular numerals, a quick minute field, a task or custom subject control, and a separate defaults dialog.

Use matched desktop rows for the Home preview and timer cards. Keep their mobile order readable in a single column. Show a short project progress track for positive progress with a separate completed-task count. The timer footer shows today's completed focus sessions. Work log titles and content use 16 px, with 14 px metadata. Keep Trash rows at compact density and retain wrap for longer names and narrow dialogs.

## Compact controls and focus history

Keep Restore defaults, Cancel, and Save in one Pomodoro settings footer. Use concise, localized prompts during breaks and a subject row during focus. Use a chart and session list in the separate Focus statistics dialog. Show one recent project and one single-line pending task at a time on Home with compact arrows for additional entries. Match Pomodoro secondary hover surfaces and use the shared Tooltip for icon actions. Use a separate Archived badge next to the completed status.

Project list and detail views share the short progress track. Render one track and value per project surface. Use text labels for detail actions. Place Trash result counts on the same line as its category. Build the Work Log scope toolbar with the same badges and action alignment as Projects.

## Date, work entry, and chart details

Use `DateNavigation` for calendar and planner period changes. Keep the previous and next labels specific to the period. The small text action remains click- and keyboard-accessible even on the current date. Form date fields use the matching styled action in their footer. In Daily Work, put the next-day reschedule shortcut beside its date field and keep the reason below them.

Work Log text, number, and tag inputs use short localized examples as placeholders. Keep their labels visible and validate the empty required title on submission.

Focus statistics places total time and completed sessions above the chart. Pair the time unit with the trend heading, keep integer ticks and light horizontal gridlines, and use localized, thinned date labels. An empty period uses a compact message in the chart area. See [Carbon chart examples](https://charts.carbondesignsystem.com/line) and [Carbon axis guidance](https://v10.carbondesignsystem.com/data-visualization/axes-and-labels/).

Align the desktop project overview and details panels at both edges. The overview tile has its own full-width progress indicator below the percentage. Project rows use the width assigned to the progress column. Project grid cards and the Home progress metric also fill the available track width. Weekly work log previews use 16 px titles and 14 px dates and type tags. Show the year on project start and deadline dates when their year differs from the current local year.

Use 15 px semibold list table headings with the primary text token. Keep horizontal scrolling within the table container at narrow viewports. In the Work Log toolbar, use the shared date picker and visible Start date and End date placeholders. Keep the date filters paired where both dates fit. Stack the controls below 380 px to keep the full date readable.

Place the Pomodoro statistics trigger next to the title and keep the daily count and settings aligned to the opposite edge. Keep an 8 px gap below the Trash category row without a separator.

Render Task Board month previews at 14 px with up to two lines. Use secondary text at full opacity with a strikethrough for completed tasks, and contain narrow-screen scrolling inside the calendar.

Show recorded completion time and actual duration as wrapping secondary text in completed Task Board cards and list rows.

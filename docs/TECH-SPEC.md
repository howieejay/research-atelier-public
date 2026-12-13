# Phase 0 and Phase 1 Technical Specification

## 1. Decisions

| Area | Decision | Reason |
| --- | --- | --- |
| Frontend | React + TypeScript + Vite | Mature Windows-compatible tooling and fast local iteration |
| Styling | Tailwind + semantic CSS variables | Matches requested token system and avoids page-specific style drift |
| Server state | TanStack Query | Cache invalidation after real CRUD is explicit |
| UI state | Zustand | Small amount of cross-page local state without a global app store |
| Backend | FastAPI + Pydantic | Typed validation, local API documentation, async-ready |
| ORM | SQLAlchemy 2 | Mature model/migration path |
| Database | SQLite with WAL and foreign keys | Local-first, transactional, easy backup |
| Migrations | Alembic | Versioned schema changes |
| Charts | ECharts | Required and suitable for later scientific visualizations |

## 2. Data Rules

- IDs are UUID strings for stable local references.
- Times are stored in UTC and formatted in local time by the browser.
- Dates are ISO `YYYY-MM-DD`.
- Soft deletion uses `archived_at`; project and task DELETE operations archive.
- Tasks additionally use `deleted_at` for recoverable Trash. Active, archived, and trash scopes are mutually explicit; permanent deletion is only allowed from Trash.
- Progress is clamped and validated at 0-100.
- Task tags are stored as JSON in SQLite.
- Projects and tasks carry `is_demo` so generic onboarding records can be archived without affecting user content.
- Settings are allow-listed key/value rows.
- Academic Venues separates conferences, journals, and special issues; journal submission policy never substitutes for a missing special-issue deadline.
- Venue deadlines use local calendar-date comparison and preserve `null` when no date is confirmed.
- Academic Venues source names and adapter keys are backend-neutral; visible names and statuses are translated in the browser.
- The IEEE title seed is optional local input. A clean checkout must start with a fresh database without the CSV. When the CSV is present, startup imports missing titles and preserves existing records. Verify both cases with synthetic test data and check the release commit and its history for the absence of the local seed.
- CCFDDL conference series and editions are deduplicated by external series key and edition ID; OpenAlex sources are deduplicated by OpenAlex ID.
- Automatic records track `is_managed`, `external_source`, `last_synced_at`, and `user_edited_fields`.
- Synchronization skips user-edited fields and never deletes records because a source fetch failed.
- FastAPI lifespan owns one venue scheduler; process-wide source locks coalesce manual and scheduled refreshes.
- Successful raw source snapshots are written atomically to the local venue cache. Reads use SQLite only.
- Journal evaluation systems are registry rows, while each journal evaluation captures system, category, year, subject, source, verification, and archive history.
- Legacy JCR/CAS/indexing fields are retained during migration but are no longer the canonical multi-year evaluation model.
- Conference year filtering uses synchronized edition years and independent facet queries.

## 3. Path Validation

The server:

1. Expands environment variables without changing user configuration.
2. Requires an absolute path.
3. Resolves the real path.
4. Requires an existing directory.
5. Rejects drive roots.
6. Rejects Windows, Program Files, ProgramData, and sensitive credential folders.
7. Confirms it is not a symlink escape outside the resolved final directory.

The user may choose other absolute local directories. The server does not scan their contents in Phase 1.

## 4. Concurrency and Integrity

- SQLite `check_same_thread=False` with per-request sessions.
- WAL mode increases local read/write reliability.
- Backups use the online backup API while the database remains open.
- Restore creates a safety backup first and requires explicit confirmation.
- No original scientific file is mutated.

## 5. Error and Observability

- API request IDs are returned in `X-Request-ID`.
- Unexpected errors are logged with request ID but without secrets.
- Operation logs store actor label, action, entity, entity ID, safe summary, and time.
- Frontend distinguishes network/offline, API error, loading, and empty states.

## 6. Test Strategy

- Backend unit/integration tests use temporary SQLite files.
- Tests cover project/task CRUD, dashboard counts, archival, validation, storage protection, and backup creation.
- Tests cover generic demo creation, bootstrap eligibility, and safe clearing with user records present.
- Tests cover task archive, restore-from-archive, Trash, restore-from-Trash, permanent-delete guards, and Dashboard visibility filtering.
- Tests cover venue CRUD, deadline states, project-linked watch entries, special issues without deadlines, CSV import/deduplication, and unconfigured external refresh behavior.
- Tests cover CCFDDL multi-edition parsing, timezone-aware deadline parsing, OpenAlex normalization, incremental no-op updates, user-edit protection, and failure preservation.
- Tests cover multi-system journal evaluations, historical year filters, journal-evaluation CSV import, and edition-year conference filtering.
- Frontend typecheck and production build must pass.
- A browser smoke test exercises health, project creation, task creation/completion, settings, and route navigation.
- Screenshots are inspected at 1440, 1024, 768, and 390 widths.

### Planned Module Pages

- Display the current availability in one sentence and provide a link only when there is a related setting the user can open today. Detailed setup limits belong in the settings that apply them.
- Use the shared breadcrumb for location and the existing module icon for recognition. Keep the status and its related action on the same row when the card is wide and stack them when space is limited.
- Verify the layout and action targets in both languages at desktop and phone widths. Each page keeps one accessible page title.

## 7. Deferred Work

- Credential Manager integration is required before storing cloud AI keys.
- Legacy database-location migration and scientific-file move/relink workflows.
- Filesystem indexing and bounded MAT/HDF5/NPY previews.
- Subprocess execution and process isolation.
- PDF and writing workflows.


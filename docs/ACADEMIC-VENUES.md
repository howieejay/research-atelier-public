# Academic Venues

## Purpose

Academic Venues is the domain-agnostic submission-planning module in Research Atelier. It combines a synchronized conference catalog, a journal metadata catalog, independent Special Issue records, deadline tracking, a watchlist, and links to existing research projects.

Automatic synchronization is the default. Manual entry and CSV import remain available for custom records and corrections.

## Implemented Data Sources

### CCFDDL conferences

- URL: `https://ccfddl.github.io/conference/allconf.yml`
- Repository: `https://github.com/ccfddl/ccf-deadlines`
- License: MIT
- Verified response on 2026-11-10: HTTP 200, approximately 694 KB, 383 conference series.
- Default interval: every 6 hours.
- Startup behavior: first synchronization starts shortly after FastAPI application startup.

The adapter validates and normalizes:

- conference series title and long description
- CCF field code and CCF/CORE/TH-CPL ranks
- DBLP key
- multiple conference editions and years
- official edition website, date text, place, and timezone
- abstract, paper, rebuttal, decision, and notification-related deadlines
- multi-round timelines and comments

Each edition is stored in `conference_editions`; the conference series is stored once in `conferences`. Deduplication uses the CCFDDL `conference_key` for the series and edition ID for each year.

The raw successful YAML snapshot is stored atomically under `data/venue-cache/ccfddl-allconf.yml`. Normal page and API reads use SQLite, so the last successful catalog remains available when the network is unavailable.

### OpenAlex journal metadata

- API: `https://api.openalex.org/sources`
- Documentation: `https://help.openalex.org/api/`
- Default interval: weekly.
- Initial catalog: top 500 journal sources ordered by OpenAlex `works_count`.

The adapter stores:

- OpenAlex source ID and source URL
- display name and abbreviated title
- ISSN-L and available ISSNs
- publisher/host organization
- homepage
- works count and h-index
- OpenAlex topic-derived research fields
- Scopus/DOAJ flags when supplied by OpenAlex

OpenAlex is not used as a source of submission deadlines or Special Issue calls. OpenAlex does not provide current JCR or CAS quartiles in this integration, so those fields remain empty and are never inferred.

Anonymous OpenAlex cursor pagination proved inconsistent, returning 401 during real startup testing. The adapter therefore uses bounded page pagination with retries and rate-friendly delays.

Crossref journal-by-ISSN enrichment is also connected as an on-demand action. It can fill missing publisher/ISSN/field metadata and records the Crossref source URL and check time in `evaluation_other`. Crossref is not treated as a source of journal rankings, quartiles, indexing judgments, or Special Issue deadlines.

### IEEE journal title metadata

The optional local IEEE title import uses the [September 2026 IEEE Title List](https://open.ieee.org/wp-content/uploads/IEEE-Title-List-September-2026.pdf) as its reference. To enable the import, place a CSV you are permitted to use at `backend/app/data/ieee-journals-2026-09.csv`. The required UTF-8 headers are `journal_name,abbreviation,issn,eissn,official_website`.

Startup imports missing titles when the file is present and skips the import when the file is absent. It deduplicates titles by name and print or electronic ISSN, and preserves existing records and evaluation history. Keep indexing, rankings, and dates independent from this title source.

### Manual entry and CSV

These remain first-class supplemental workflows:

- custom conferences or journals not present upstream
- correction and enrichment of automatic records
- CSV import
- user-owned notes, watchlists, and project associations

Manual and CSV sources are marked “available locally”, not “waiting for first sync”.

### Journal evaluation systems

Journal evaluations are stored independently from journal metadata in `journal_evaluations`. A journal can retain any number of records across systems, years, subjects, and sources.

Registration metadata is stored in `journal_ranking_systems`; initial registered systems include SCI, SCIE, SSCI, EI, JCR, CAS quartiles, CCF, Peking University Core, CSCD, CSSCI, Scopus, and DOAJ.

The list is data-driven and extensible. Adding an evaluation with an unknown `ranking_system` registers a custom system instead of requiring a database enum or frontend-only hardcoded switch.

Each evaluation contains the system, category/result, evaluation year, subject category, source name and URL, verification date/status, optional confidence, and notes. Historical records are preserved; adding a later year never overwrites an earlier year.

OpenAlex contributes factual current Scopus/DOAJ inclusion flags when its API supplies them. Those records remain pending verification and have no invented evaluation year. OpenAlex does not provide SCI, SSCI, EI, JCR, CAS, CCF, Peking University Core, CSCD, or CSSCI metadata through this integration.

Unavailable ranking data can be added through manual records, journal-evaluation CSV import, or a future verified ranking-system adapter. The UI displays “no verified evaluation” rather than inferring inclusion from publication counts, DOAJ presence, or publisher identity.

`JournalEvaluationAdapter` in `backend/app/services/venue_adapters.py` defines the normalized contract for future verified ranking feeds. It returns journal identity, system, category, year, subject, source attribution, verification time, confidence, and verification state without mutating the database directly.

Journal evaluation CSV columns:

```text
journal_issn,journal_name,ranking_system,ranking_category,ranking_year,
subject_category,source_name,source_url,verified_at,confidence,
verification_status,notes
```

### Publisher Special Issues

No publisher Special Issue source is connected in this release.

Verified constraints:

- MDPI publishes per-journal Special Issue pages and RSS links, but a direct automated request from the local client returned HTTP 403.
- Springer Nature APIs cover publication metadata and full text/TDM, not a unified public feed for all journal Special Issue calls.
- Elsevier APIs require registered keys and eligibility; API access does not itself grant content access.
- Wiley, Frontiers, and Taylor & Francis expose public calls on many journal pages, but the reviewed pages do not provide a stable generic API covering title, journal, deadline, editors, and official source across the catalog.

The Sync Center therefore shows the publisher Special Issue source as `Not configured`. Existing manual Special Issue records remain usable. No countdown is invented when no verified deadline exists.

## Value Protection

Automatic records carry:

- `external_id`
- `external_source`
- `is_managed`
- `last_synced_at`
- `user_edited_fields`

When a user edits an automatically synchronized conference or journal, the edited field names are recorded in `user_edited_fields`. Future automatic synchronizations skip those fields.

Automatic synchronization never modifies:

- watchlist notes
- projects associated with a watch item
- archived user state
- manually created records with different source identities

Failed synchronization never deletes or truncates existing records. Upstream records that disappear are retained until a future explicit reconciliation policy is implemented.

## Scheduling and Concurrency

`VenueSyncScheduler` is created in the FastAPI lifespan:

- first pass runs after a short startup delay
- scheduler polls for due sources once per minute
- CCFDDL runs every 6 hours
- OpenAlex runs weekly
- task stops when FastAPI shuts down

`VenueSyncService` uses process-wide per-source locks. Scheduler and manual refresh calls for the same source cannot run concurrently. A successful run schedules the next run from its completion time. A failed run uses bounded exponential backoff.

## Sync Logs

Each source run records:

- trigger: manual or scheduled
- started/finished timestamps
- status
- created, updated, skipped, and failed counts
- item count
- error message

The frontend polls while synchronization is running and refreshes catalog queries when the run completes.

## Deadline Semantics

- Date-only manual deadlines use local calendar dates.
- CCFDDL timestamps are parsed from its declared timezone.
- `AoE`, `UTC`, `UTC±N`, and `PT` are supported.
- `PT` uses the IANA `America/Los_Angeles` zone so daylight-saving transitions are handled.
- The API exposes the exact UTC instant and original source timezone.
- The browser displays both the user's local time and the source timezone.
- `TBD` remains unconfirmed and does not receive a countdown.

## Database

Relevant tables:

- `conferences`
- `conference_editions`
- `journals`
- `journal_ranking_systems`
- `journal_evaluations`
- `special_issues`
- `venue_deadlines`
- `venue_sources`
- `venue_watchlist`
- `venue_project_links`
- `special_issue_update_history`
- `venue_update_logs`
- `venue_update_settings`

All schema changes use Alembic. Existing databases are upgraded in place; no migration recreates or clears user data.

## Current Limits

- Publisher Special Issue discovery remains unconnected.
- Reminder settings are persisted but no email or OS notification delivery exists.
- CCFDDL upstream removals are retained rather than automatically deleted.
- OpenAlex supplies metadata quality signals, not JCR/CAS rankings.
- The initial OpenAlex journal catalog is the top 500 journals by work count, not every historical journal in OpenAlex.

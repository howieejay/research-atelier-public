# Local Service Management

## Scope

Research Atelier runs as a local-first Windows application. This document covers the Python/FastAPI process lifecycle only. It does not deploy the application to the public internet and does not open a browser.

## Final Design

There is exactly one Research Atelier scheduled task:

- `Research Atelier Local Server`

There is no separate Watchdog task, no one-minute trigger, no five-minute trigger, and no other periodic scheduled task.

The Local Server task:

- Runs as the current interactive user at limited privilege.
- Starts after sign-in with a 10-second delay.
- Runs `.venv\Scripts\pythonw.exe` directly.
- Passes no shell command, browser URL, CMD prompt, Windows Terminal, or visible PowerShell window.
- Uses `MultipleInstances=IgnoreNew`.
- Has no execution-time limit.
- Requests up to three Task Scheduler restarts at one-minute intervals on a recognized action failure.
- Starts on schedule after a missed trigger when available.

The Python supervisor runs for the entire user session:

- Windows may expose the venv launcher and its base Python worker as two `pythonw.exe` processes; they are one logical supervisor tree, protected from duplicate trees by the mutex.
- Acquires a named Windows mutex so duplicate supervisors cannot run.
- Reuses a healthy Research Atelier instance.
- Starts `backend/run.py` only when port 8000 is free.
- Starts the backend with `CREATE_NO_WINDOW`.
- Sleeps between health probes; it does not busy-wait.
- Restarts a verified backend after an unexpected exit.
- Uses 5, 15, 30, and 60-second restart delays, capped at five minutes.
- Terminates a verified backend only after three unreachable health probes.
- Never terminates an unknown process on port 8000.
- Catches unexpected supervisor-loop exceptions and retries internally instead of deliberately exiting.

The Task Scheduler restart setting is configured, but actual tests on this Windows host did not relaunch the action after either a controlled non-zero exit or a raw external `TerminateProcess`. No periodic fallback is used. Ordinary Python exceptions are handled inside the resident supervisor; if the process itself is terminated, the next explicit `start-research-atelier.ps1` or next user sign-in restores supervision.

The service starts only after the user signs in. Running before sign-in would require a machine-scoped Windows Service and additional account/storage design, which is outside this local-first implementation.

## Process Safety

- A listener is accepted as the managed backend only when its parent is the project's `.venv` interpreter and both parent and child command lines reference `backend\run.py`.
- A health response must identify `app_name = Research Atelier`.
- Stop explicitly disables the Local Server task before stopping the supervisor and backend.
- The next explicit start re-enables the task.
- No command force-terminates an unknown Python process.

## Environment Compatibility

The public FastAPI application remains `backend/app/main.py:app`. The standard `backend/run.py` entry applies Alembic migrations before Uvicorn starts and supports configurable host/port.

Configuration remains environment-driven with the `RESEARCH_ATELIER_` prefix:

- `RESEARCH_ATELIER_ENVIRONMENT`
- `RESEARCH_ATELIER_DATABASE_URL`
- `RESEARCH_ATELIER_API_HOST`
- `RESEARCH_ATELIER_API_PORT`
- `RESEARCH_ATELIER_ATTACHMENT_DIRECTORY`
- `RESEARCH_ATELIER_LOG_DIRECTORY`

The frontend uses `VITE_API_BASE` at build time and relative `/api/v1` by default. Vite development proxying uses `VITE_DEV_API_TARGET`.

Windows lifecycle behavior remains isolated in `scripts/`. A future deployment can use any ASGI-compatible external process manager without changing the application or API.

## Commands

Start or reuse the managed backend without opening a browser:

```powershell
.\scripts\start-research-atelier.ps1
```

Explicitly open the site after health validation:

```powershell
.\scripts\start-research-atelier.ps1 -OpenBrowser
```

Stop the verified supervisor/backend and disable sign-in restoration:

```powershell
.\scripts\stop-research-atelier.ps1
```

Restart:

```powershell
.\scripts\restart-research-atelier.ps1
```

Check task, supervisor, process identity, port, health, database, and storage:

```powershell
.\scripts\check-research-atelier.ps1
```

Inspect recent logs:

```powershell
.\scripts\show-research-atelier-logs.ps1 -Lines 100
```

Install or update the single sign-in task:

```powershell
.\scripts\install-autostart.ps1
```

Remove the sign-in task without deleting research data:

```powershell
.\scripts\install-autostart.ps1 -Remove
```

Remove the task and stop the verified backend:

```powershell
.\scripts\install-autostart.ps1 -Remove -StopBackend
```

CMD wrappers with matching names forward to the PowerShell management scripts. These wrappers are only for interactive administration; Task Scheduler invokes `pythonw.exe` directly.

## Logs and State

Logs live under `logs/` and are ignored by Git:

- `server.log`
- `server-access.log`
- `server-bootstrap.out.log`
- `server-bootstrap.err.log`
- `supervisor.log`
- `service-status.json`

Uvicorn application and access logs use `RotatingFileHandler` with a 5 MB limit and five backups. Supervisor logs use the same bounded policy. Bootstrap logs are small and rotate on backend restart. Logs contain lifecycle metadata and application messages; they do not contain credentials.

## Verification

Verified:

- The Watchdog task, its periodic triggers, and its launch scripts are removed.
- No other scheduled task references the Research Atelier supervisor.
- Startup reuses the same PID and never creates a second backend.
- Unknown port ownership is rejected without terminating the occupant.
- Isolated-port start, stop, and restart pass.
- Forced backend termination is recovered by the Python supervisor.
- Windows Task Scheduler preserves the requested restart policy, but the tested host did not actually relaunch the terminated action; this limitation is explicit and has no periodic fallback.
- Explicit stop disables the task and remains stopped.
- Uninstall and reinstall preserve the SQLite database and attachments.
- `pythonw.exe` task action and `CREATE_NO_WINDOW` backend launch keep background operations off the desktop.
- Environment-configured API port, database, attachment, and log directories work.
- A 10-second idle sample measured 0% CPU for both process trees, approximately 104.5 MB backend working set, and approximately 33.3 MB supervisor working set. Neither tree exposed a main window.

A real Windows shutdown/reboot/sign-in cycle cannot be performed safely from the active Codex session. The at-logon trigger and failure-restart settings are inspectable and were tested without a physical reboot.

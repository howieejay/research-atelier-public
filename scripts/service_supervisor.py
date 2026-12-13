"""Hidden Windows supervisor for the local Research Atelier backend."""

from __future__ import annotations

import ctypes
import json
import logging
import os
import socket
import subprocess
import sys
import time
from datetime import UTC, datetime
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any
from urllib.error import URLError
from urllib.request import urlopen


PROJECT_ROOT = Path(__file__).resolve().parents[1]
PYTHON_PATH = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
BACKEND_ENTRY = PROJECT_ROOT / "backend" / "run.py"
LOG_DIRECTORY = Path(
    os.environ.get(
        "RESEARCH_ATELIER_LOG_DIRECTORY",
        str(PROJECT_ROOT / "logs"),
    )
)
PORT = int(os.environ.get("RESEARCH_ATELIER_API_PORT", "8000"))
STARTUP_TIMEOUT_SECONDS = int(
    os.environ.get("RESEARCH_ATELIER_STARTUP_TIMEOUT_SECONDS", "60")
)
POLL_SECONDS = max(
    5,
    int(os.environ.get("RESEARCH_ATELIER_SUPERVISOR_POLL_SECONDS", "10")),
)
STATUS_PATH = LOG_DIRECTORY / "service-status.json"
MUTEX_NAME = f"Local\\ResearchAtelierBackendSupervisor-{PORT}"
CREATE_NO_WINDOW = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP


def configure_logging() -> logging.Logger:
    LOG_DIRECTORY.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(
        LOG_DIRECTORY / "supervisor.log",
        maxBytes=2 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    )
    logger = logging.getLogger("research_atelier.supervisor")
    logger.setLevel(logging.INFO)
    logger.handlers.clear()
    logger.addHandler(handler)
    logger.propagate = False
    return logger


LOGGER = configure_logging()


def write_status(
    state: str,
    message: str,
    health: dict[str, Any] | None = None,
    backend_pid: int | None = None,
) -> None:
    payload = {
        "state": state,
        "message": message,
        "updated_at": datetime.now(UTC).isoformat(),
        "supervisor_pid": os.getpid(),
        "backend_pid": backend_pid,
        "health": health,
    }
    temporary = STATUS_PATH.with_suffix(".json.tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(temporary, STATUS_PATH)


def acquire_mutex() -> int | None:
    kernel32 = ctypes.windll.kernel32
    handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
    if not handle:
        raise OSError("Could not create supervisor mutex")
    if kernel32.GetLastError() == 183:
        kernel32.CloseHandle(handle)
        return None
    return int(handle)


def release_mutex(handle: int) -> None:
    kernel32 = ctypes.windll.kernel32
    kernel32.ReleaseMutex(handle)
    kernel32.CloseHandle(handle)


def health_snapshot() -> dict[str, Any]:
    try:
        with urlopen(
            f"http://127.0.0.1:{PORT}/api/v1/health",
            timeout=3,
        ) as response:
            payload = json.loads(response.read().decode("utf-8"))
        return {
            "reachable": True,
            "status": payload.get("status", "unknown"),
            "database": payload.get("database", "unknown"),
            "storage": payload.get("storage", "unknown"),
            "version": payload.get("version"),
            "app_name": payload.get("app_name"),
            "error": None,
        }
    except (OSError, URLError, ValueError) as exc:
        return {
            "reachable": False,
            "status": "unavailable",
            "database": "unknown",
            "storage": "unknown",
            "version": None,
            "app_name": None,
            "error": str(exc),
        }


def port_is_open() -> bool:
    try:
        with socket.create_connection(("127.0.0.1", PORT), timeout=1):
            return True
    except OSError:
        return False


def is_research_atelier(health: dict[str, Any]) -> bool:
    return (
        bool(health["reachable"])
        and health.get("app_name") == "Research Atelier"
    )


def rotate_bootstrap_log(path: Path, keep: int = 5) -> None:
    if not path.is_file() or path.stat().st_size < 2 * 1024 * 1024:
        return
    for index in range(keep - 1, 0, -1):
        source = path.with_name(f"{path.name}.{index}")
        destination = path.with_name(f"{path.name}.{index + 1}")
        if source.exists():
            os.replace(source, destination)
    os.replace(path, path.with_name(f"{path.name}.1"))


def start_backend() -> subprocess.Popen[bytes]:
    LOG_DIRECTORY.mkdir(parents=True, exist_ok=True)
    stdout_path = LOG_DIRECTORY / "server-bootstrap.out.log"
    stderr_path = LOG_DIRECTORY / "server-bootstrap.err.log"
    rotate_bootstrap_log(stdout_path)
    rotate_bootstrap_log(stderr_path)
    stdout_handle = stdout_path.open("ab")
    stderr_handle = stderr_path.open("ab")
    try:
        process = subprocess.Popen(
            [
                str(PYTHON_PATH),
                "backend\\run.py",
                "--host",
                "127.0.0.1",
                "--port",
                str(PORT),
            ],
            cwd=PROJECT_ROOT,
            stdin=subprocess.DEVNULL,
            stdout=stdout_handle,
            stderr=stderr_handle,
            creationflags=CREATE_NO_WINDOW,
            close_fds=True,
        )
    finally:
        stdout_handle.close()
        stderr_handle.close()
    LOGGER.info("Started backend launcher PID %s on port %s", process.pid, PORT)
    return process


def wait_for_health(timeout_seconds: int) -> dict[str, Any]:
    deadline = time.monotonic() + timeout_seconds
    health = health_snapshot()
    while not health["reachable"] and time.monotonic() < deadline:
        time.sleep(0.75)
        health = health_snapshot()
    return health


def get_listener_process() -> dict[str, Any] | None:
    if not port_is_open():
        return None
    command = (
        f"$conn=Get-NetTCPConnection -LocalAddress '127.0.0.1' "
        f"-LocalPort {PORT} -State Listen -ErrorAction SilentlyContinue | "
        "Select-Object -First 1; "
        "if ($conn) { "
        f"$child=Get-CimInstance Win32_Process -Filter \"ProcessId=$($conn.OwningProcess)\"; "
        "$parent=Get-CimInstance Win32_Process -Filter "
        '"ProcessId=$($child.ParentProcessId)"; '
        "[pscustomobject]@{child_pid=$child.ProcessId;"
        "parent_pid=$child.ParentProcessId;"
        "child_command=$child.CommandLine;"
        "parent_executable=$parent.ExecutablePath;"
        "parent_command=$parent.CommandLine}|ConvertTo-Json -Compress "
        "}"
    )
    result = subprocess.run(
        [
            "powershell.exe",
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            command,
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        creationflags=CREATE_NO_WINDOW,
        timeout=15,
        check=False,
    )
    output = result.stdout.strip()
    if result.returncode != 0 or not output:
        return None
    try:
        return json.loads(output)
    except json.JSONDecodeError:
        return None


def listener_is_verified(details: dict[str, Any]) -> bool:
    expected_parent = str(PYTHON_PATH.resolve()).casefold()
    parent_path = str(details.get("parent_executable") or "").casefold()
    child_command = str(details.get("child_command") or "").casefold()
    parent_command = str(details.get("parent_command") or "").casefold()
    return (
        parent_path == expected_parent
        and "backend\\run.py" in child_command
        and "backend\\run.py" in parent_command
    )


def terminate_verified_backend(details: dict[str, Any]) -> None:
    kernel32 = ctypes.windll.kernel32
    process_terminate = 0x0001
    for pid_key in ("child_pid", "parent_pid"):
        pid = details.get(pid_key)
        if not pid:
            continue
        handle = kernel32.OpenProcess(process_terminate, False, int(pid))
        if handle:
            kernel32.TerminateProcess(handle, 1)
            kernel32.CloseHandle(handle)
    LOGGER.info(
        "Stopped verified backend child PID %s and parent PID %s",
        details.get("child_pid"),
        details.get("parent_pid"),
    )


def retry_delay(failure_count: int) -> int:
    if failure_count <= 1:
        return 5
    if failure_count == 2:
        return 15
    if failure_count == 3:
        return 30
    return min(300, 60 * (2 ** (failure_count - 4)))


def main() -> int:
    mutex = acquire_mutex()
    if mutex is None:
        LOGGER.info("Supervisor already active; duplicate instance exited")
        return 0

    failure_count = 0
    unhealthy_count = 0
    healthy_since: float | None = None
    managed_pid: int | None = None
    try:
        LOGGER.info("Supervisor PID %s started on port %s", os.getpid(), PORT)
        write_status("starting", "Supervisor started")

        while True:
            health = health_snapshot()
            if is_research_atelier(health):
                unhealthy_count = 0
                if healthy_since is None:
                    healthy_since = time.monotonic()
                if time.monotonic() - healthy_since >= 120:
                    failure_count = 0
                state = str(health["status"])
                message = (
                    "Backend healthy"
                    if state == "ok"
                    else (
                        "Backend reachable but degraded: "
                        f"database={health['database']}, "
                        f"storage={health['storage']}"
                    )
                )
                write_status(state, message, health, managed_pid)
                time.sleep(POLL_SECONDS)
                continue

            if port_is_open():
                unhealthy_count += 1
                LOGGER.warning(
                    "Backend health probe failed (%s/3): %s",
                    unhealthy_count,
                    health["error"],
                )
                if unhealthy_count < 3:
                    time.sleep(POLL_SECONDS)
                    continue
                details = get_listener_process()
                if not details or not listener_is_verified(details):
                    message = f"Port {PORT} is owned by an unverified process"
                    LOGGER.error(message)
                    write_status("port_conflict", message, health)
                    return 3
                terminate_verified_backend(details)
                unhealthy_count = 0
                failure_count += 1
                healthy_since = None
            else:
                if healthy_since is not None:
                    failure_count += 1
                healthy_since = None

            if failure_count:
                delay = retry_delay(failure_count)
                LOGGER.warning(
                    "Restarting backend in %s seconds after failure %s",
                    delay,
                    failure_count,
                )
                write_status(
                    "restart_pending",
                    f"Backend restart scheduled in {delay} seconds",
                    health,
                )
                time.sleep(delay)

            try:
                process = start_backend()
                managed_pid = process.pid
                health = wait_for_health(STARTUP_TIMEOUT_SECONDS)
                if not is_research_atelier(health):
                    raise RuntimeError(
                        f"Backend did not become healthy within "
                        f"{STARTUP_TIMEOUT_SECONDS} seconds"
                    )
                LOGGER.info("Backend became reachable after restart")
                write_status(
                    str(health["status"]),
                    "Backend started",
                    health,
                    managed_pid,
                )
                healthy_since = time.monotonic()
                unhealthy_count = 0
            except Exception as exc:
                failure_count += 1
                delay = retry_delay(failure_count)
                LOGGER.exception(
                    "Backend start failed: %s; retrying in %s seconds",
                    exc,
                    delay,
                )
                write_status("start_failed", str(exc), health, managed_pid)
                details = get_listener_process()
                if details and listener_is_verified(details):
                    terminate_verified_backend(details)
                time.sleep(delay)
    finally:
        release_mutex(mutex)


def run_forever() -> int:
    failure_count = 0
    while True:
        try:
            return main()
        except Exception as exc:
            failure_count += 1
            delay = retry_delay(failure_count)
            LOGGER.exception(
                "Supervisor loop failed: %s; retrying in %s seconds",
                exc,
                delay,
            )
            write_status(
                "supervisor_error",
                f"{exc}; retrying in {delay} seconds",
            )
            time.sleep(delay)


if __name__ == "__main__":
    raise SystemExit(run_forever())

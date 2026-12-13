import os
import subprocess
import sys
from pathlib import Path


class PathValidationError(ValueError):
    pass


def _protected_roots() -> list[Path]:
    roots: list[Path] = []
    for env_name in ("SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"):
        value = os.environ.get(env_name)
        if value:
            roots.append(Path(value).resolve())

    home = Path.home().resolve()
    roots.extend(
        [
            home,
            home / ".ssh",
            home / ".aws",
            home / ".azure",
            home / ".kube",
            home / ".gnupg",
            home / ".codex",
            home / "AppData",
        ]
    )
    return roots


def _is_relative_to(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_directory(raw_path: str) -> Path:
    expanded = os.path.expandvars(os.path.expanduser(raw_path.strip()))
    candidate = Path(expanded)
    if not candidate.is_absolute():
        raise PathValidationError("Path must be absolute")

    resolved = candidate.resolve(strict=False)
    if resolved.parent == resolved:
        raise PathValidationError("Filesystem roots cannot be registered")
    if not resolved.exists():
        raise PathValidationError("Directory does not exist")
    if not resolved.is_dir():
        raise PathValidationError("Path must point to a directory")

    for protected in _protected_roots():
        if resolved == protected or _is_relative_to(resolved, protected):
            raise PathValidationError("Protected system or credential directories cannot be registered")

    return resolved


def validate_file_path(raw_path: str, allowed_suffixes: set[str] | None = None) -> Path:
    expanded = os.path.expandvars(os.path.expanduser(raw_path.strip()))
    candidate = Path(expanded)
    if not candidate.is_absolute():
        raise PathValidationError("Path must be absolute")
    resolved = candidate.resolve(strict=False)
    if not resolved.exists() or not resolved.is_file():
        raise PathValidationError("File does not exist")
    if allowed_suffixes and resolved.suffix.lower() not in allowed_suffixes:
        raise PathValidationError("File type is not allowed")
    return resolved


def is_writable_directory(path: Path) -> bool:
    probe = path / f".research-atelier-write-test-{os.getpid()}"
    try:
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
        return True
    except OSError:
        return False


def pick_directory_windows() -> Path:
    if sys.platform != "win32":
        raise PathValidationError("Native folder selection is available only on Windows")

    script = (
        "Add-Type -AssemblyName System.Windows.Forms; "
        "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog; "
        "$dialog.Description = 'Select a Research Atelier storage folder'; "
        "$dialog.ShowNewFolderButton = $true; "
        "if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) "
        "{ [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
        "Write-Output $dialog.SelectedPath }"
    )
    result = subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-STA",
            "-Command",
            script,
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=300,
        check=False,
    )
    selected = result.stdout.strip()
    if result.returncode != 0 or not selected:
        raise PathValidationError("Folder selection was cancelled")
    return validate_directory(selected)


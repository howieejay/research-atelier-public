param(
    [int]$Port = 8000,
    [int]$StartupTimeoutSeconds = 60,
    [switch]$OpenBrowser,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "service-common.ps1")

if (-not (Test-Path -LiteralPath $script:ResearchAtelierPython -PathType Leaf)) {
    throw "Python environment not found: $($script:ResearchAtelierPython)"
}
if (-not (Test-Path -LiteralPath $script:ResearchAtelierBackendEntry -PathType Leaf)) {
    throw "Backend entry not found: $($script:ResearchAtelierBackendEntry)"
}

$task = if ($Port -eq 8000) { Get-ResearchAtelierTask } else { $null }
if ($task -and -not $task.Settings.Enabled) {
    Write-ResearchAtelierLog "Enabling disabled supervisor task for explicit start."
    Enable-ScheduledTask -TaskName $script:ResearchAtelierTaskName | Out-Null
    $task = Get-ResearchAtelierTask
}
if ($task -and $task.State -ne "Running") {
    Write-ResearchAtelierLog "Starting supervisor task because it is not running."
    Start-ScheduledTask -TaskName $script:ResearchAtelierTaskName
    Start-Sleep -Seconds 1
}
$health = Get-ResearchAtelierHealth -Port $Port
if ($health.reachable) {
    Write-ResearchAtelierLog "Start requested; existing backend reused on port $Port."
    if (-not $task) {
        Write-ResearchAtelierStatus `
            -State $health.status `
            -Message "Existing backend reused." `
            -Health $health
    }
}
else {
    $listener = Get-ResearchAtelierListener -Port $Port
    if ($listener -and -not $listener.verified) {
        $message = "Port $Port is occupied by an unverified process PID $($listener.pid)."
        Write-ResearchAtelierLog $message -Level "ERROR"
        Write-ResearchAtelierStatus -State "port_conflict" -Message $message
        throw $message
    }

    if ($task) {
        Write-ResearchAtelierLog "Starting managed supervisor task '$($script:ResearchAtelierTaskName)'."
        if ($task.State -ne "Running") {
            Start-ScheduledTask -TaskName $script:ResearchAtelierTaskName
        }
    }
    elseif ($listener -and $listener.verified) {
        Write-ResearchAtelierLog "Verified backend is already starting on port $Port."
    }
    else {
        $process = Start-ResearchAtelierBackendProcess -Port $Port
        Write-ResearchAtelierStatus `
            -State "starting" `
            -Message "Direct backend start." `
            -BackendPid $process.Id
    }

    $health = Wait-ResearchAtelierHealth `
        -Port $Port `
        -TimeoutSeconds $StartupTimeoutSeconds
    if (-not $health.reachable) {
        Write-ResearchAtelierLog `
            "Startup failed on port ${Port}: $($health.error)" `
            -Level "ERROR"
        throw "Research Atelier did not become reachable within $StartupTimeoutSeconds seconds."
    }
    Write-ResearchAtelierLog `
        "Backend is reachable on port $Port with status=$($health.status), database=$($health.database), storage=$($health.storage)."
    if (-not $task) {
        Write-ResearchAtelierStatus `
            -State $health.status `
            -Message "Startup health check completed." `
            -Health $health
    }
}

if ($OpenBrowser -and -not $NoBrowser) {
    Start-Process -FilePath "http://127.0.0.1:$Port"
}

Write-Output "Research Atelier backend is reachable at http://127.0.0.1:$Port"
Write-Output "Health: status=$($health.status), database=$($health.database), storage=$($health.storage)"

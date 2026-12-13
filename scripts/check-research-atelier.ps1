param(
    [int]$Port = 8000,
    [switch]$AsJson
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "service-common.ps1")

$task = Get-ResearchAtelierTask
$taskInfo = if ($task) {
    Get-ScheduledTaskInfo -TaskName $script:ResearchAtelierTaskName
}
else {
    $null
}
$listener = Get-ResearchAtelierListener -Port $Port
$supervisors = @(Get-ResearchAtelierSupervisorProcesses)
$health = Get-ResearchAtelierHealth -Port $Port
$taskLastResultCode = if ($taskInfo) { $taskInfo.LastTaskResult } else { $null }
$statusFile = if (Test-Path -LiteralPath $script:ResearchAtelierStatusPath) {
    try {
        Get-Content -LiteralPath $script:ResearchAtelierStatusPath -Raw |
            ConvertFrom-Json
    }
    catch {
        $null
    }
}
else {
    $null
}

$result = [pscustomobject]@{
    checked_at = (Get-Date).ToUniversalTime().ToString("o")
    task_name = $script:ResearchAtelierTaskName
    task_state = if ($task) { [string]$task.State } else { "not_installed" }
    task_last_result = if ($task -and $task.State -eq "Running") {
        "running"
    }
    else {
        $taskLastResultCode
    }
    task_last_result_code = $taskLastResultCode
    task_last_run = if ($taskInfo) { $taskInfo.LastRunTime } else { $null }
    port = $Port
    port_listening = [bool]$listener
    backend_pid = if ($listener) { $listener.pid } else { $null }
    process_verified = if ($listener) { $listener.verified } else { $false }
    supervisor_process_count = $supervisors.Count
    supervisor_pids = @($supervisors.ProcessId)
    reachable = $health.reachable
    status = $health.status
    database = $health.database
    storage = $health.storage
    supervisor_state = if ($statusFile) { $statusFile.state } else { $null }
    supervisor_message = if ($statusFile) { $statusFile.message } else { $null }
    log_directory = $script:ResearchAtelierLogDirectory
}

if ($AsJson) {
    $result | ConvertTo-Json -Depth 4
}
else {
    $result | Format-List
}

if (
    -not $result.reachable -or
    $result.status -ne "ok" -or
    $result.database -ne "ok" -or
    $result.storage -ne "ok"
) {
    exit 1
}

param(
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "service-common.ps1")

$task = if ($Port -eq 8000) { Get-ResearchAtelierTask } else { $null }
if ($task) {
    $supervisorProcesses = @(Get-ResearchAtelierSupervisorProcesses)
    if ($task.State -eq "Running") {
        Write-ResearchAtelierLog "Stopping managed supervisor task '$($script:ResearchAtelierTaskName)'."
        Stop-ScheduledTask -TaskName $script:ResearchAtelierTaskName
        Start-Sleep -Seconds 1
    }
    foreach ($process in $supervisorProcesses) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    }
    if ((Get-ResearchAtelierTask).Settings.Enabled) {
        Write-ResearchAtelierLog "Disabling scheduled supervisor until the next explicit start."
        Disable-ScheduledTask -TaskName $script:ResearchAtelierTaskName | Out-Null
    }
}

$stopped = Stop-ResearchAtelierBackendProcess -Port $Port
if ($stopped) {
    Write-ResearchAtelierStatus -State "stopped" -Message "Backend stopped by user."
    Write-Output "Research Atelier backend stopped on port $Port."
}
else {
    Write-ResearchAtelierLog "Stop requested; no backend listener was present on port $Port."
    Write-ResearchAtelierStatus -State "stopped" -Message "No backend listener was present."
    Write-Output "Research Atelier backend is not running on port $Port."
}

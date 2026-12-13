param(
    [switch]$Remove,
    [switch]$StopBackend
)

$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "service-common.ps1")
$taskName = $script:ResearchAtelierTaskName
$projectRoot = $script:ResearchAtelierProjectRoot
$supervisorScript = $script:ResearchAtelierSupervisorScript
$stopScript = Join-Path $PSScriptRoot "stop-research-atelier.ps1"
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name

if ($Remove) {
    if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
        if ((Get-ScheduledTask -TaskName $taskName).State -eq "Running") {
            Stop-ScheduledTask -TaskName $taskName
        }
        foreach ($process in @(Get-ResearchAtelierSupervisorProcesses)) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        Write-Output "Removed scheduled task: $taskName"
    }
    else {
        Write-Output "Scheduled task not found: $taskName"
    }
    if ($StopBackend) {
        & $stopScript
    }
    else {
        Write-Output "The backend process was left running. Use stop-research-atelier.ps1 to stop it."
    }
    return
}

if (-not (Test-Path -LiteralPath $supervisorScript -PathType Leaf)) {
    throw "Supervisor script not found: $supervisorScript"
}

$pythonwPath = (Resolve-Path -LiteralPath $script:ResearchAtelierPythonw).Path
$arguments = "`"$supervisorScript`""

$action = New-ScheduledTaskAction `
    -Execute $pythonwPath `
    -Argument $arguments `
    -WorkingDirectory $projectRoot
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
$logonTrigger.Delay = "PT10S"
$principal = New-ScheduledTaskPrincipal `
    -UserId $currentUser `
    -LogonType Interactive `
    -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -RestartCount 3

$existingSupervisor = Get-ScheduledTask `
    -TaskName $taskName `
    -ErrorAction SilentlyContinue
if ($existingSupervisor -and $existingSupervisor.State -eq "Running") {
    Stop-ScheduledTask -TaskName $taskName
    Start-Sleep -Seconds 1
}

Register-ScheduledTask `
    -TaskName $taskName `
    -Description "Supervises the local Research Atelier backend after Windows sign-in. It does not open a browser." `
    -Action $action `
    -Trigger $logonTrigger `
    -Principal $principal `
    -Settings $settings `
    -Force | Out-Null

Start-ScheduledTask -TaskName $taskName

Write-Output "Installed scheduled task: $taskName"
Write-Output "The backend supervisor starts 10 seconds after $currentUser signs in."
Write-Output "No periodic watchdog task is used."
Write-Output "No browser will be opened."

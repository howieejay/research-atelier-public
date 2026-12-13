$script:ResearchAtelierProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$script:ResearchAtelierPython = Join-Path $script:ResearchAtelierProjectRoot ".venv\Scripts\python.exe"
$script:ResearchAtelierPythonw = Join-Path $script:ResearchAtelierProjectRoot ".venv\Scripts\pythonw.exe"
$script:ResearchAtelierBackendEntry = Join-Path $script:ResearchAtelierProjectRoot "backend\run.py"
$script:ResearchAtelierTaskName = "Research Atelier Local Server"
$script:ResearchAtelierSupervisorScript = Join-Path $PSScriptRoot "service_supervisor.py"
$script:ResearchAtelierLogDirectory = if ($env:RESEARCH_ATELIER_LOG_DIRECTORY) {
    $env:RESEARCH_ATELIER_LOG_DIRECTORY
}
else {
    Join-Path $script:ResearchAtelierProjectRoot "logs"
}
$script:ResearchAtelierStatusPath = Join-Path $script:ResearchAtelierLogDirectory "service-status.json"

function Ensure-ResearchAtelierLogDirectory {
    New-Item -ItemType Directory -Path $script:ResearchAtelierLogDirectory -Force | Out-Null
}

function Rotate-ResearchAtelierFile {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [int]$MaxBytes = 2MB,
        [int]$Keep = 5
    )

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        return
    }
    $file = Get-Item -LiteralPath $Path
    if ($file.Length -lt $MaxBytes) {
        return
    }
    for ($index = $Keep - 1; $index -ge 1; $index--) {
        $source = "$Path.$index"
        $destination = "$Path.$($index + 1)"
        if (Test-Path -LiteralPath $source) {
            Move-Item -LiteralPath $source -Destination $destination -Force
        }
    }
    Move-Item -LiteralPath $Path -Destination "$Path.1" -Force
}

function Write-ResearchAtelierLog {
    param(
        [Parameter(Mandatory = $true)][string]$Message,
        [ValidateSet("INFO", "WARN", "ERROR")][string]$Level = "INFO"
    )

    Ensure-ResearchAtelierLogDirectory
    $path = Join-Path $script:ResearchAtelierLogDirectory "supervisor.log"
    Rotate-ResearchAtelierFile -Path $path -MaxBytes 2MB -Keep 5
    $line = "{0} [{1}] {2}" -f (Get-Date).ToString("o"), $Level, $Message
    Add-Content -LiteralPath $path -Value $line -Encoding UTF8
}

function Write-ResearchAtelierStatus {
    param(
        [Parameter(Mandatory = $true)][string]$State,
        [string]$Message = "",
        [object]$Health = $null,
        [int]$BackendPid = 0,
        [int]$SupervisorPid = $PID
    )

    Ensure-ResearchAtelierLogDirectory
    $payload = [ordered]@{
        state = $State
        message = $Message
        updated_at = (Get-Date).ToUniversalTime().ToString("o")
        supervisor_pid = $SupervisorPid
        backend_pid = if ($BackendPid -gt 0) { $BackendPid } else { $null }
        health = $Health
    }
    $temporary = "$($script:ResearchAtelierStatusPath).tmp"
    $payload | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $temporary -Encoding UTF8
    Move-Item -LiteralPath $temporary -Destination $script:ResearchAtelierStatusPath -Force
}

function Get-ResearchAtelierHealth {
    param([int]$Port = 8000)

    try {
        $health = Invoke-RestMethod `
            -Uri "http://127.0.0.1:$Port/api/v1/health" `
            -TimeoutSec 3 `
            -ErrorAction Stop
        return [pscustomobject]@{
            reachable = $true
            status = $health.status
            database = $health.database
            storage = $health.storage
            version = $health.version
            app_name = $health.app_name
            error = $null
        }
    }
    catch {
        return [pscustomobject]@{
            reachable = $false
            status = "unavailable"
            database = "unknown"
            storage = "unknown"
            version = $null
            app_name = $null
            error = $_.Exception.Message
        }
    }
}

function Test-ResearchAtelierHealthy {
    param([int]$Port = 8000)
    $health = Get-ResearchAtelierHealth -Port $Port
    return (
        $health.reachable -and
        $health.status -eq "ok" -and
        $health.database -eq "ok" -and
        $health.storage -eq "ok"
    )
}

function Wait-ResearchAtelierHealth {
    param(
        [int]$Port = 8000,
        [int]$TimeoutSeconds = 60
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        $health = Get-ResearchAtelierHealth -Port $Port
        if ($health.reachable) {
            return $health
        }
        Start-Sleep -Milliseconds 750
    } while ((Get-Date) -lt $deadline)
    return Get-ResearchAtelierHealth -Port $Port
}

function Get-ResearchAtelierListener {
    param([int]$Port = 8000)

    $connection = Get-NetTCPConnection `
        -LocalAddress "127.0.0.1" `
        -LocalPort $Port `
        -State Listen `
        -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $connection) {
        return $null
    }

    $child = Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)" -ErrorAction SilentlyContinue
    if (-not $child) {
        return [pscustomobject]@{
            port = $Port
            pid = $connection.OwningProcess
            verified = $false
            child = $null
            parent = $null
        }
    }
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ParentProcessId)" -ErrorAction SilentlyContinue
    $expectedLauncher = (Resolve-Path -LiteralPath $script:ResearchAtelierPython).Path
    $verified = (
        $parent -and
        $parent.ExecutablePath -eq $expectedLauncher -and
        $child.CommandLine -match "backend\\run\.py" -and
        $parent.CommandLine -match "backend\\run\.py"
    )
    return [pscustomobject]@{
        port = $Port
        pid = $child.ProcessId
        verified = [bool]$verified
        child = $child
        parent = $parent
    }
}

function Get-ResearchAtelierSupervisorProcesses {
    $scriptPath = [regex]::Escape($script:ResearchAtelierSupervisorScript)
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.CommandLine -and
            $_.Name -in @("python.exe", "pythonw.exe") -and
            $_.CommandLine -match $scriptPath
        }
}

function Start-ResearchAtelierBackendProcess {
    param([int]$Port = 8000)

    Ensure-ResearchAtelierLogDirectory
    $stdoutLog = Join-Path $script:ResearchAtelierLogDirectory "server.out.log"
    $stderrLog = Join-Path $script:ResearchAtelierLogDirectory "server.err.log"
    Rotate-ResearchAtelierFile -Path $stdoutLog
    Rotate-ResearchAtelierFile -Path $stderrLog

    $process = Start-Process `
        -FilePath $script:ResearchAtelierPython `
        -ArgumentList @(
            "backend\run.py",
            "--host",
            "127.0.0.1",
            "--port",
            "$Port"
        ) `
        -WorkingDirectory $script:ResearchAtelierProjectRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $stdoutLog `
        -RedirectStandardError $stderrLog `
        -PassThru
    Write-ResearchAtelierLog "Started backend launcher PID $($process.Id) on port $Port."
    return $process
}

function Stop-ResearchAtelierBackendProcess {
    param([int]$Port = 8000)

    $listener = Get-ResearchAtelierListener -Port $Port
    if (-not $listener) {
        return $false
    }
    if (-not $listener.verified) {
        throw "Refusing to stop port $Port because the process identity is not verified as Research Atelier."
    }

    Write-ResearchAtelierLog "Stopping verified backend child PID $($listener.child.ProcessId), parent PID $($listener.parent.ProcessId)."
    Stop-Process -Id $listener.child.ProcessId -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $listener.parent.ProcessId -Force -ErrorAction SilentlyContinue

    $deadline = (Get-Date).AddSeconds(15)
    do {
        Start-Sleep -Milliseconds 300
        $stillListening = Get-NetTCPConnection `
            -LocalAddress "127.0.0.1" `
            -LocalPort $Port `
            -State Listen `
            -ErrorAction SilentlyContinue
    } while ($stillListening -and (Get-Date) -lt $deadline)
    if ($stillListening) {
        throw "Verified Research Atelier backend did not release port $Port."
    }
    return $true
}

function Get-ResearchAtelierTask {
    param([string]$TaskName = $script:ResearchAtelierTaskName)
    Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
}

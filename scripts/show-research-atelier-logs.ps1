param(
    [int]$Lines = 80,
    [switch]$Follow
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "service-common.ps1")

$files = @(
    (Join-Path $script:ResearchAtelierLogDirectory "service-status.json"),
    (Join-Path $script:ResearchAtelierLogDirectory "supervisor.log"),
    (Join-Path $script:ResearchAtelierLogDirectory "server.log"),
    (Join-Path $script:ResearchAtelierLogDirectory "server-access.log"),
    (Join-Path $script:ResearchAtelierLogDirectory "server.err.log"),
    (Join-Path $script:ResearchAtelierLogDirectory "server.out.log")
)

foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        Write-Output "[$file] not found"
        continue
    }
    Write-Output "[$file]"
    if ($Follow) {
        Get-Content -LiteralPath $file -Tail $Lines -Wait
    }
    else {
        Get-Content -LiteralPath $file -Tail $Lines
    }
    Write-Output ""
}

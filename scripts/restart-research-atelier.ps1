param(
    [int]$Port = 8000,
    [int]$StartupTimeoutSeconds = 60
)

$ErrorActionPreference = "Stop"

& (Join-Path $PSScriptRoot "stop-research-atelier.ps1") -Port $Port
& (Join-Path $PSScriptRoot "start-research-atelier.ps1") `
    -Port $Port `
    -StartupTimeoutSeconds $StartupTimeoutSeconds `
    -NoBrowser

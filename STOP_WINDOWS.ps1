$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml down --remove-orphans
Write-Host 'Phase 2 containers stopped.' -ForegroundColor Green

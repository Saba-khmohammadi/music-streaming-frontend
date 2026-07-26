$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
Write-Host '=== Service status ===' -ForegroundColor Cyan
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml ps
Write-Host ''
Write-Host '=== Last 120 log lines ===' -ForegroundColor Cyan
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml logs --tail=120

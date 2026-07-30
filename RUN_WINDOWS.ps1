$ErrorActionPreference = 'Stop'

Write-Host '=== Music Streaming Phase 2 launcher ===' -ForegroundColor Cyan

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Docker CLI was not found. Open Docker Desktop and try again.'
}

docker version | Out-Null

$required = @('docker-compose.yml', 'docker-compose.e2e.yml', 'backend', 'src')
foreach ($item in $required) {
  if (-not (Test-Path (Join-Path $PSScriptRoot $item))) {
    throw "Missing required project item: $item. Run this script from the extracted final Phase 2 package."
  }
}

if (Test-Path (Join-Path $PSScriptRoot 'src/data/mockData.ts')) {
  throw 'This looks like the old Phase 1 folder because src/data/mockData.ts exists. Extract and run the final Phase 2 package instead.'
}

Set-Location $PSScriptRoot

$emailEnv = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $emailEnv) -or -not (Select-String -Path $emailEnv -Pattern '^EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend$' -Quiet)) {
  Write-Host 'Real recovery emails are not configured yet. Run .\SETUP_GMAIL_WINDOWS.ps1 after startup.' -ForegroundColor Yellow
}

Write-Host 'Stopping any previous Phase 2 containers...' -ForegroundColor Yellow
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml down --remove-orphans

Write-Host 'Building and starting services. The first run can take several minutes...' -ForegroundColor Yellow
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml up --build -d
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'The Docker build failed, so localhost will not be reachable.' -ForegroundColor Red
  Write-Host 'Read the first Type error or ERROR line above, fix it, and run this script again.' -ForegroundColor Yellow
  throw 'Docker Compose build/start failed.'
}

Write-Host 'Waiting briefly for services...' -ForegroundColor Yellow
Start-Sleep -Seconds 10

docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml ps

Write-Host ''
Write-Host 'Frontend: http://localhost:3000' -ForegroundColor Green
Write-Host 'API docs: http://localhost:8000/api/docs/' -ForegroundColor Green
Write-Host 'Health:   http://localhost:8000/api/v1/health/' -ForegroundColor Green
Write-Host ''
Write-Host 'Demo admin: admin@example.com / Password123!' -ForegroundColor Cyan
Write-Host 'Demo artist: artist@example.com / Password123!' -ForegroundColor Cyan
Write-Host 'Mock artists: arash.artist@example.com, nila.artist@example.com, sepehr.artist@example.com / Password123!' -ForegroundColor Cyan
Write-Host 'If a service is not healthy, run: .\CHECK_WINDOWS.ps1' -ForegroundColor Cyan

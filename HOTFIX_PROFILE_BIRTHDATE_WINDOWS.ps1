$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

$target = Join-Path $projectRoot 'src\app\profile\page.tsx'
if (-not (Test-Path $target)) {
  throw "Could not find $target. Put this script next to docker-compose.yml in the project root."
}

$content = Get-Content -Raw -Path $target
$old = 'defaultValue={currentUser.birthDate}'
$new = 'defaultValue={currentUser.birthDate ?? ""}'

if ($content.Contains($old)) {
  $content = $content.Replace($old, $new)
  Set-Content -Path $target -Value $content -Encoding utf8
  Write-Host 'Fixed nullable birthDate value in src/app/profile/page.tsx.' -ForegroundColor Green
} elseif ($content.Contains($new)) {
  Write-Host 'The birthDate fix is already applied.' -ForegroundColor Yellow
} else {
  throw 'Expected birthDate line was not found. The project may be a different version.'
}

Write-Host 'Rebuilding the frontend...' -ForegroundColor Cyan
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml build frontend
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed. Read the first Type error above.' }

Write-Host 'Starting all services...' -ForegroundColor Cyan
docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml up -d
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose start failed.' }

docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml ps
Write-Host ''
Write-Host 'Open http://localhost:3000 after the frontend is Up.' -ForegroundColor Green

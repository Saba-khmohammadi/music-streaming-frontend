$ErrorActionPreference = 'Stop'

$compose = @('-p', 'musicphase2', '-f', 'docker-compose.yml', '-f', 'docker-compose.e2e.yml')

Write-Host '1/8 Building and starting the full stack...' -ForegroundColor Cyan
docker compose @compose up -d --build

Write-Host '2/8 Django system check...' -ForegroundColor Cyan
docker compose @compose exec -T backend python manage.py check

Write-Host '3/8 Migration drift check...' -ForegroundColor Cyan
docker compose @compose exec -T backend python manage.py makemigrations --check --dry-run

Write-Host '4/8 Backend lint...' -ForegroundColor Cyan
docker compose @compose exec -T backend ruff check .

Write-Host '5/8 Backend tests with coverage...' -ForegroundColor Cyan
docker compose @compose exec -T backend coverage run -m pytest -q
docker compose @compose exec -T backend coverage report -m

Write-Host '6/8 Frontend audit image...' -ForegroundColor Cyan
docker build --target builder -t musicphase2-frontend-audit .

Write-Host '7/8 Frontend lint and unit tests...' -ForegroundColor Cyan
docker run --rm musicphase2-frontend-audit npm run lint
docker run --rm musicphase2-frontend-audit npm run test

Write-Host '8/8 Service health...' -ForegroundColor Cyan
docker compose @compose ps

Write-Host ''
Write-Host 'Core audit completed.' -ForegroundColor Green
Write-Host 'For Playwright E2E on Windows, run:' -ForegroundColor Yellow
Write-Host '  npm ci'
Write-Host '  npx playwright install chromium'
Write-Host '  npm run test:e2e'

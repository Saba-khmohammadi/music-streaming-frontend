$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host '=== Gmail SMTP setup for password recovery ===' -ForegroundColor Cyan
Write-Host 'Use a Gmail App Password, not your normal Gmail password.' -ForegroundColor Yellow

$gmailAddress = (Read-Host 'Gmail address used to send recovery emails').Trim()
if ($gmailAddress -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') {
  throw 'The email address is not valid.'
}

$securePassword = Read-Host 'Gmail App Password (input is hidden)' -AsSecureString
$credential = New-Object System.Management.Automation.PSCredential($gmailAddress, $securePassword)
$appPassword = $credential.GetNetworkCredential().Password -replace '\s', ''
if ([string]::IsNullOrWhiteSpace($appPassword)) {
  throw 'The App Password cannot be empty.'
}

$envPath = Join-Path $PSScriptRoot '.env'
$lines = @()
if (Test-Path $envPath) {
  $lines = @(Get-Content $envPath)
}

$updates = [ordered]@{
  'EMAIL_BACKEND' = 'django.core.mail.backends.smtp.EmailBackend'
  'EMAIL_HOST' = 'smtp.gmail.com'
  'EMAIL_PORT' = '587'
  'EMAIL_HOST_USER' = $gmailAddress
  'EMAIL_HOST_PASSWORD' = $appPassword
  'EMAIL_USE_TLS' = 'true'
  'EMAIL_USE_SSL' = 'false'
  'EMAIL_TIMEOUT' = '15'
  'DEFAULT_FROM_EMAIL' = $gmailAddress
  'RECOVERY_PASSWORD_DIGITS' = '8'
  'PASSWORD_RECOVERY_RATE' = '5/hour'
}

foreach ($key in $updates.Keys) {
  $replacement = "$key=$($updates[$key])"
  $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match "^$([regex]::Escape($key))=") {
      $lines[$i] = $replacement
      $found = $true
      break
    }
  }
  if (-not $found) {
    $lines += $replacement
  }
}

Set-Content -Path $envPath -Value $lines -Encoding UTF8
Write-Host '.env was updated. The password is stored locally and .env is ignored by Git.' -ForegroundColor Green

if (Get-Command docker -ErrorAction SilentlyContinue) {
  Write-Host 'Recreating the backend with the SMTP settings...' -ForegroundColor Yellow
  docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml up -d --force-recreate backend
  if ($LASTEXITCODE -ne 0) {
    throw 'The backend could not be restarted. Make sure Docker Desktop is running.'
  }

  Write-Host 'Sending a test email...' -ForegroundColor Yellow
  $testCommand = "from django.core.mail import send_mail; from django.conf import settings; print(send_mail('Music Streaming email test','SMTP recovery email is configured correctly.',settings.DEFAULT_FROM_EMAIL,['$gmailAddress'],fail_silently=False))"
  docker compose -p musicphase2 -f docker-compose.yml -f docker-compose.e2e.yml exec -T backend python manage.py shell -c $testCommand
  if ($LASTEXITCODE -eq 0) {
    Write-Host "Test email sent to $gmailAddress. Check Inbox and Spam." -ForegroundColor Green
  }
}

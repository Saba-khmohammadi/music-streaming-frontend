# Version 6 changes

## Payment simulator

The local fake payment gateway is now fully English and remains explicit about its three outcomes: successful, failed and cancelled. Transactions remain pending until the tester chooses an outcome.

## Password recovery

- `POST /api/v1/auth/password-reset/` validates the email and applies a scoped rate limit.
- A cryptographically random 8-digit numeric password is generated with `secrets`.
- The previous password is replaced through Django's secure `set_password` hashing.
- Outstanding refresh tokens are blacklisted.
- The new password is sent to the account email through configured SMTP.
- Password and token changes are wrapped in a database transaction; delivery failures roll the database changes back.
- The console backend is rejected for recovery so an account cannot be changed without an actual deliverable email.
- Known and unknown accounts receive the same normal response.

## Windows SMTP helper

`SETUP_GMAIL_WINDOWS.ps1` writes SMTP settings to the Git-ignored `.env`, recreates the backend and sends a test email. `EMAIL_RECOVERY_SETUP_FA.txt` contains Persian setup instructions.

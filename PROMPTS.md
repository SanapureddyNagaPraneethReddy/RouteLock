# RouteLock – AI Prompts and Engineering Log

## Project Overview

RouteLock is a full-stack, real-time bus seat reservation system designed to prevent double booking, manage temporary seat holds, support idempotent confirmations and maintain accurate seat inventory.

This document records AI-assisted development, implementation decisions, technical mistakes, corrections and verified testing results.

## AI Tools Used

- Google Antigravity – Project inspection, backend implementation, frontend development and debugging.
- ChatGPT – Development guidance, numbered-seat implementation, automated testing, troubleshooting and documentation.

---

## Prompt 1 – Initial Project Inspection

### User Prompt

> Inspect my existing RouteLock project. Check the React frontend, Python FastAPI backend, database configuration and existing files. Verify the database connection without exposing secrets. Explain what is completed and propose the next backend implementation steps. Wait for my approval before editing files.

### Initial Findings

- React and Vite frontend starter project was available.
- Python 3.12.10 virtual environment was configured.
- Backend dependencies were installed.
- Backend application files were initially empty.
- Database configuration contained a placeholder connection string.

### Mistakes and Corrections

**Mistake 1:** Recursive file inspection included unnecessary virtual environment files.

**Correction:** Restricted inspection to application source directories and test files.

**Mistake 2:** The `rg` command was unavailable on Windows.

**Correction:** Used PowerShell commands for file inspection.

**Mistake 3:** Inline Python commands failed because of PowerShell quotation handling.

**Correction:** Used separate Python scripts executed through the virtual environment.

**Mistake 4:** PostgreSQL connection failed because the database URL contained a placeholder.

**Correction:** Configured the actual Neon PostgreSQL connection string privately.

---

## Prompt 2 – Backend Implementation

### User Prompt

> The database credentials and JWT secret have been configured.
>
> Proceed with the backend implementation incrementally.
>
> Use these four main database tables: users, trips, reservations and idempotency_records.
>
> Use quantity-based seat reservations instead of individual numbered seats.
>
> Implement all five challenge guarantees:
>
> - G1: No overselling using PostgreSQL transaction row locks.
> - G2: Automatic hold expiration after 120 seconds.
> - G3: Idempotent confirmation with unique user-scoped keys and stored responses, including concurrent retries.
> - G4: Server-side ownership validation.
> - G5: Exact inventory reconciliation.
>
> Implement authentication, organiser trip creation, live availability, hold, confirm, cancel and My Bookings endpoints.
>
> Use a consistent locking order for all inventory mutations and database timestamps for expiration.
>
> Add automated tests for all five guarantees using a separate PostgreSQL test database or isolated test schema. Never delete production data.
>
> Keep the existing frontend unchanged for now.
>
> Create an .env.example without credentials. Maintain PROMPTS.md with actual prompts, mistakes and corrections. Do not fabricate results.
>
> Run the backend and tests, then report the actual results and explain the implementation.

### Implementation

- FastAPI REST API.
- PostgreSQL database integration.
- SQLAlchemy models and transactions.
- Pydantic request and response validation.
- Argon2 password hashing.
- JWT authentication.
- Customer and organiser roles.
- Trip creation and browsing.
- Temporary seat reservations.
- Booking confirmation and cancellation.
- Idempotency protection.
- Reservation ownership validation.
- Inventory reconciliation.

### Mistakes and Corrections

**Mistake 1:** Concurrent tests initially shared a single TestClient instance.

**Correction:** Created independent TestClient instances for worker threads.

**Mistake 2:** Pytest failed with `ModuleNotFoundError: No module named 'app'`.

**Correction:** Added `pytest.ini` with the correct Python module path and test directory.

**Mistake 3:** Database configuration still contained a placeholder connection string.

**Correction:** Configured the actual database URL without exposing credentials.

### Initial Results

- Application routes loaded successfully.
- Password hashing verification passed.
- JWT verification passed.
- Initial integration tests failed during database fixture setup because the connection string was not configured correctly.

---

## Prompt 3 – PostgreSQL Schema Error

### User Prompt

> The Neon PostgreSQL connection is successful, but FastAPI startup fails while executing CREATE TABLE users with SQLAlchemy error f405.
>
> Inspect the complete traceback and identify the original PostgreSQL error.
>
> Check database permissions, existing tables, schema configuration, search_path and init_db().
>
> Fix the actual root cause without deleting existing database tables or user data.
>
> Run all six integration tests again, then start FastAPI and verify the /health endpoint.
>
> Document the actual error and correction in PROMPTS.md. Do not expose database credentials or modify the frontend.

### Error Encountered

```text
psycopg.errors.InvalidSchemaName:
no schema has been selected to create in
```

### Root Cause

Neon PostgreSQL uses PgBouncer connection pooling.

The previous test configuration changed the session-level PostgreSQL search_path to `routelock_test`.

After the test schema was removed, pooled connections retained the outdated search path, causing application table creation to fail.

### Correction

- Configured the application to use the public schema.
- Added transaction-level search path configuration.
- Used SQLAlchemy schema_translate_map for isolated testing.
- Replaced unqualified raw SQL updates with SQLAlchemy model-based updates.
- Preserved existing application data.

### Verified Results

```text
6 passed, 2 warnings in 63.13s
```

Backend health endpoint:

```json
{
  "status": "ok",
  "database": "connected"
}
```

The backend started successfully and PostgreSQL connectivity was verified.

---

## Phase 4 – Frontend Development

### AI Tool

Google Antigravity.

### Objective

Develop a professional React frontend connected to the FastAPI backend.

### Implementation

- Black and gold visual design.
- Customer dashboard.
- Organiser dashboard.
- Registration and login pages.
- Trip browsing.
- Seat reservation interface.
- Booking confirmation.
- Personal booking history.
- Reservation countdown timer.
- API integration.
- Loading and error states.

### Error Encountered

The frontend displayed a blank screen.

### Root Cause

The StatusBadge component incorrectly imported itself, causing a circular self-import.

### Correction

Removed the incorrect self-import and rebuilt the frontend.

### Verified Result

- Frontend build completed successfully.
- Homepage loaded successfully.
- Customer dashboard was accessible.
- Organiser dashboard was accessible.
- Trip creation and customer booking were verified locally.

---

## Phase 5 – Individual Numbered Seat Selection

### AI Tool

ChatGPT.

### User Request Summary

Upgrade the quantity-based reservation system to support individual numbered bus seats.

### Implementation

- Added interactive numbered-seat selection.
- Added visual indicators for available, selected, held and booked seats.
- Added the SeatAssignment database model.
- Added database-backed individual seat allocation.
- Added a unique active-seat database index.
- Preserved compatibility with existing quantity-based reservations.
- Added automatic release of seat assignments after cancellation or expiration.
- Updated reservation request and response schemas.
- Updated the frontend reservation service and seat selection page.

### Modified Files

- `backend/app/booking.py`
- `backend/app/models.py`
- `backend/app/schemas.py`
- `backend/app/seats.py`
- `frontend/src/pages/ReserveTripPage.jsx`
- `frontend/src/services/reservationService.js`

### Manual Verification

1. Selected individual numbered seats.
2. Created temporary seat holds.
3. Confirmed reservations.
4. Attempted to reserve the same held seats using another customer account.
5. Verified that conflicting seat reservations were rejected.
6. Cancelled a reservation.
7. Successfully reserved the released seats using another account.
8. Verified automatic seat expiration.

### Observed Conflict Message

```text
Selected seat is no longer available
```

### Result

Individual seat selection, conflict prevention, cancellation and expiration worked during manual testing.

---

## Phase 6 – Automated Numbered Seat Testing

### AI Tool

ChatGPT.

### Objective

Add dedicated automated tests to verify numbered-seat reservations and database-level duplicate booking prevention.

### Implementation

Created:

```text
backend/tests/test_numbered_seats.py
```

Added seven automated test cases while preserving the original six integration tests.

### Error Encountered

PowerShell could not locate the downloaded Python test file.

```text
Copy-Item : Cannot find path
because it does not exist.
```

### Correction

Created the Python test file directly inside the project using Notepad and pasted the test implementation.

### Test Command

```powershell
cd backend
.\venv\Scripts\python.exe -m pytest -v
```

### Verified Test Results

| Test Case | Result |
|---|---|
| Authentication, trip creation and My Bookings | PASSED |
| G1 – No overselling under concurrent holds | PASSED |
| G2 – Automatic hold expiration | PASSED |
| G3 – Idempotent confirmation and concurrent retries | PASSED |
| G4 – Server-side ownership validation | PASSED |
| G5 – Exact inventory reconciliation | PASSED |
| Concurrent same-seat requests | PASSED |
| Out-of-range seat validation | PASSED |
| Invalid zero seat validation | PASSED |
| Duplicate seat selection validation | PASSED |
| Confirmation, cancellation and rebooking | PASSED |
| Expiration releases exact seats | PASSED |
| Database rejects duplicate active seats | PASSED |

### Actual Test Output

```text
collected 13 items

13 passed, 2 warnings in 104.29s (0:01:44)
```

### Test Summary

- Total tests: 13
- Passed: 13
- Failed: 0
- Warnings: 2
- Test success rate: 100%
- Execution time: 104.29 seconds
- Test date: November 28, 2026

### Remaining Warnings

- Starlette TestClient dependency deprecation warning.
- HTTP 422 constant deprecation warning.

These warnings did not cause test failures and remain available for future dependency maintenance.

---

## Phase 7 – Git Version Control

### AI Tool

ChatGPT.

### Objective

Maintain a clear Git development history and safely merge the numbered-seat functionality into the main branch.

### Development Branch

```text
feature/numbered-seat-selection
```

### Verified Commits

```text
256e1f1 Save working RouteLock before numbered seat upgrade

40ecd20 Implement numbered seat selection and verify concurrency with 13 passing tests
```

### Merge Result

The numbered-seat feature branch was successfully merged into main using a fast-forward merge.

```text
7 files changed
348 insertions
60 deletions
```

### Git Verification

```text
On branch main
nothing to commit, working tree clean
```

This was the verified Git status immediately after the feature merge.

---

## Phase 8 – Project Documentation

### AI Tool

ChatGPT.

### Implementation

Created the root README.md containing:

- Project overview.
- Customer and organiser features.
- Technology stack.
- System architecture.
- Database design.
- Reservation lifecycle.
- Engineering guarantees.
- Local installation instructions.
- Automated testing instructions.
- Verified test results.
- Security features.
- Planned deployment platforms.

Updated PROMPTS.md to record the development process, technical errors, corrections and actual test outcomes.

---

## Security and Data Protection

The application implements:

- Argon2 password hashing.
- JWT authentication.
- Role-based access control.
- Server-side ownership validation.
- PostgreSQL transaction row locks.
- Database-level active-seat uniqueness.
- User-scoped idempotency keys.
- Environment-based secret management.
- Isolated database testing.

Database credentials and JWT secrets are not included in this engineering log.

---

## Engineering Guarantees – Final Verification

| Guarantee | Status |
|---|---|
| G1 – No overselling | VERIFIED |
| G2 – Automatic hold expiration | VERIFIED |
| G3 – Idempotent confirmation | VERIFIED |
| G4 – Reservation ownership validation | VERIFIED |
| G5 – Exact inventory reconciliation | VERIFIED |
| Individual numbered-seat selection | VERIFIED |
| Concurrent same-seat protection | VERIFIED |
| Database-level duplicate prevention | VERIFIED |

Verification is based on the successful local integration test run and manual application testing.

---

## Current Project Status

- Backend development: Completed.
- Frontend development: Completed locally.
- PostgreSQL integration: Completed.
- Numbered-seat reservation: Completed.
- Manual testing: Completed.
- Automated testing: 13 out of 13 passed.
- Feature branch merge: Completed.
- Project documentation: Prepared.
- GitHub repository upload: Pending.
- Render backend deployment: Pending.
- Vercel frontend deployment: Pending.
- Live application verification: Pending.
- Final challenge submission: Pending.

---

## AI Usage Disclosure

Google Antigravity and ChatGPT were used to assist with software development, code generation, debugging, testing and documentation.

Generated implementations were executed and tested locally. Technical errors were investigated and corrected during development.

The test results recorded in this document are based on actual observed execution.

The first three prompts preserve the original recorded requests. Later development phases summarize the actual work rather than presenting reconstructed prompts as verbatim historical messages.

## Conclusion

RouteLock demonstrates practical full-stack development, PostgreSQL transaction management, concurrency handling, authentication, idempotency and database-level reservation integrity.

All 13 automated integration tests passed before cloud deployment.
---

## Phase 9 – Cloud Deployment

**AI Tool:** ChatGPT

### Backend Deployment

- Deployed FastAPI on Render.
- Configured Neon PostgreSQL connectivity.
- Configured environment variables securely.
- Verified the live backend health endpoint.

Backend URL: https://routelock-x8of.onrender.com

Verified health response:

```json
{
  "status": "ok",
  "database": "connected"
}
```

### Frontend Deployment

- Deployed the React Vite frontend on Vercel.
- Configured VITE_API_URL to connect to the Render backend.
- Redeployed the frontend after environment configuration.

Live website: https://route-lock-dusky.vercel.app/

### Live Application Verification

- Customer registration and login.
- Trip browsing.
- Individual seat selection.
- Temporary seat holds.
- Booking confirmation.
- Booking history.
- Cancellation and seat restoration.
- Page refresh.

All listed features were reported working during live manual testing.

### Final Results

- Automated tests: 13 passed.
- Failed tests: 0.
- Backend deployment: Successful.
- Frontend deployment: Successful.
- Database connection: Verified.
- Live application testing: Successful.
- GitHub repository: Uploaded.

The application is ready for final submission checks.
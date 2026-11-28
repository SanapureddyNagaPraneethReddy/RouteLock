# RouteLock Prompts & Engineering Log

This file records the actual prompts, issues/mistakes encountered during implementation, and their corrections. All test and execution outcomes reflect real observed runs.

---

## Prompt 1 — Initial Project Inspection
**User Prompt:**
> Inspect my existing RouteLock project. Check the React frontend, Python FastAPI backend, database configuration and existing files. Verify the database connection without exposing secrets. Explain what is completed and propose the next backend implementation steps. Wait for my approval before editing files.

**Observed Findings & Issues:**
1. **Frontend (`frontend/`)**: Vite + React 19 starter template (`axios`, `lucide-react`, `react-router-dom` installed; `src/App.jsx` still default template).
2. **Backend (`backend/`)**: `venv` (Python 3.12.10) and `requirements.txt` installed, with empty (`0`-byte) stubs in `backend/app/`.
3. **Database Connection Check (`backend/.env`)**:
   - `ENV_KEYS`: `DATABASE_URL`, `JWT_SECRET`, `HOLD_TTL_SECONDS`.
   - `DATABASE_URL` contained placeholder `YOUR_ACTUAL_NEON_CONNECTION_STRING`; connection check failed with `psycopg.ProgrammingError: missing "=" after "YOUR_ACTUAL_NEON_CONNECTION_STRING" in connection info string`.
4. **Tooling Mistakes & Corrections:**
   - *Mistake:* Initial recursive file listing with `Get-ChildItem -Exclude` traversed into `backend/venv/` and `rg` was not installed on Windows.
   - *Correction:* Scoped listing explicitly to `backend/app`, `backend/tests`, `frontend/src`, and `frontend/public`.
   - *Mistake:* Inline `python -c` command lost nested double quotes under PowerShell argument parsing.
   - *Correction:* Moved verification scripts to scratch Python files executed directly via `.\backend\venv\Scripts\python.exe`.

---

## Prompt 2 — Backend Implementation & Guarantee Tests
**User Prompt:**
> The database credentials and JWT secret have been configured.
> Proceed with the backend implementation incrementally.
> Use these four main database tables: users, trips, reservations and idempotency_records.
> Use quantity-based seat reservations instead of individual numbered seats.
> Implement all five challenge guarantees:
> - G1: No overselling using PostgreSQL transaction row locks.
> - G2: Automatic hold expiration after 120 seconds.
> - G3: Idempotent confirmation with unique user-scoped keys and stored responses, including concurrent retries.
> - G4: Server-side ownership validation.
> - G5: Exact inventory reconciliation.
> Implement authentication, organiser trip creation, live availability, hold, confirm, cancel and My Bookings endpoints.
> Use a consistent locking order for all inventory mutations and database timestamps for expiration.
> Add automated tests for all five guarantees using a separate PostgreSQL test database or isolated test schema. Never delete production data.
> Keep the existing frontend unchanged for now.
> Create an .env.example without credentials. Maintain PROMPTS.md with actual prompts, mistakes and corrections. Do not fabricate results.
> Run the backend and tests, then report the actual results and explain the implementation.

**Implementation Completed:**
- `backend/.env.example`: Sanitized environment template without credentials.
- `backend/app/database.py`: Env loading, PostgreSQL URL normalization (`postgresql+psycopg://`), SQLAlchemy engine/session factory, `get_db`, `init_db`, `ping_db`.
- `backend/app/models.py`: SQLAlchemy models for `users`, `trips`, `reservations`, and `idempotency_records` with check/unique constraints and indexes.
- `backend/app/schemas.py`: Pydantic v2 request/response schemas for auth, trips, availability, reconciliation, and reservations.
- `backend/app/auth.py`: Argon2 password hashing (`pwdlib`), HS256 JWT creation/validation (`PyJWT`), `get_current_user`, and `require_organiser`.
- `backend/app/booking.py`: Transactional seat holds, DB-timestamp expiration (`NOW() + make_interval(secs => :ttl)`), idempotent confirm via `INSERT ... ON CONFLICT DO NOTHING` on `(user_id, idempotency_key)`, strict lock hierarchy (`idempotency_records` -> `trips` -> `reservations`), ownership validation, cancellation, and reconciliation.
- `backend/app/main.py`: FastAPI app with CORS, `/health`, `/auth/*`, `/trips/*`, and `/reservations/*` routes.
- `backend/tests/conftest.py` & `backend/tests/test_guarantees.py`: Automated tests targeting an isolated `routelock_test` schema covering auth, trip creation, My Bookings, and G1–G5.

**Mistakes, Issues Encountered & Corrections:**
1. **Shared `TestClient` in concurrent tests:**
   - *Mistake:* `test_g1_no_overselling_under_concurrent_holds` and `test_g3_idempotent_confirmation_and_concurrent_retries` initially shared a single `TestClient` instance across worker threads in `ThreadPoolExecutor`.
   - *Correction:* Updated both worker functions to instantiate a per-thread `TestClient` backed by `session_factory` so concurrent requests remain thread-safe.
2. **Pytest module resolution (`ModuleNotFoundError: No module named 'app'`):**
   - *Mistake:* Running `.\venv\Scripts\pytest.exe -v` from `backend/` failed to resolve `app` because `backend/` was not on `sys.path`.
   - *Correction:* Added `backend/pytest.ini` with `pythonpath = .` and `testpaths = tests`.
3. **Database connection still blocked by placeholder `DATABASE_URL`:**
   - *Observation:* Re-checking `backend/.env` showed `JWT_SECRET` was updated (64 characters, JWT sign/verify self-test passed), while `DATABASE_URL` still literally held `PASTE_ACTUAL_NEON_CONNECTION_STRING`.
   - *Actual Run Results:*
     - Route import, Argon2 hashing, and `JWT_SELF_TEST`: passed (`12` app routes + OpenAPI/docs routes loaded).
     - `uvicorn app.main:app --host 127.0.0.1 --port 8000`: failed during lifespan startup with `RuntimeError: DATABASE_URL must be a valid PostgreSQL connection string (postgresql:// or postgresql+psycopg://).`
     - `pytest -v`: collected 6 tests (`test_auth_trip_creation_and_my_bookings` and G1–G5), all 6 errored in `test_engine` fixture setup with the same `RuntimeError` because `DATABASE_URL` is still a placeholder.
   - *Next Action Required:* Replace `DATABASE_URL=PASTE_ACTUAL_NEON_CONNECTION_STRING` in `backend/.env` with a valid Neon PostgreSQL URL, then re-run `pytest -v` and `uvicorn`.

---

## Prompt 3 — Diagnosing & Fixing SQLAlchemy `f405` (`InvalidSchemaName`) on Neon Startup
**User Prompt:**
> The Neon PostgreSQL connection is successful, but FastAPI startup fails while executing CREATE TABLE users with SQLAlchemy error f405.
> Inspect the complete traceback and identify the original PostgreSQL error.
> Check database permissions, existing tables, schema configuration, search_path and init_db().
> Fix the actual root cause without deleting existing database tables or user data.
> Run all six integration tests again, then start FastAPI and verify the /health endpoint.
> Document the actual error and correction in PROMPTS.md. Do not expose database credentials or modify the frontend.

**Diagnostic Findings:**
1. **Original PostgreSQL Error:**
   - SQLAlchemy `sqlalchemy.exc.ProgrammingError` (`https://sqlalche.me/e/21/f405`) wrapping:
     `psycopg.errors.InvalidSchemaName: no schema has been selected to create in` on `CREATE TABLE users (...)`.
2. **Database & Schema Inspection (Neon PostgreSQL 18.7 via `-pooler`):**
   - `DB_ROLE_SETTINGS`: `[]` (no role/database `search_path` override stored in `pg_db_role_setting`).
   - `SCHEMAS`: `[('public', False, True, True)]` (user had both `USAGE` and `CREATE` privileges on `public`, and `DB_CREATE_PRIV` was `True`).
   - `EXISTING_TABLES`: `[]`.
   - `SHOW search_path`: `'routelock_test'`, and `SELECT current_schemas(true)`: `['pg_catalog']`.
3. **Root Cause:**
   - The Neon `DATABASE_URL` uses Neon's PgBouncer pooler (`-pooler` host in transaction pooling mode).
   - The previous `backend/tests/conftest.py` ran session-level `SET search_path TO routelock_test` on pooled connections and dropped `routelock_test` at teardown. Because PgBouncer transaction pooling does not reset session-level `SET` commands on client disconnect, pooled backend connections retained `search_path = routelock_test` even though `routelock_test` no longer existed, leaving `current_schemas(true) = ['pg_catalog']`.

**Corrections Applied (Zero Data/Table Deletion on Existing Schema):**
1. [`backend/app/database.py`](file:///c:/Users/prana/RouteLock/backend/app/database.py):
   - Updated `build_engine(database_url, schema="public")` to attach SQLAlchemy `connect` (`SET search_path TO "public"`) and `begin` (`SET LOCAL search_path TO "public"`) event listeners so every app connection and transaction resolves to `public`, even across PgBouncer multiplexed backend connections.
2. [`backend/tests/conftest.py`](file:///c:/Users/prana/RouteLock/backend/tests/conftest.py) & [`backend/tests/test_guarantees.py`](file:///c:/Users/prana/RouteLock/backend/tests/test_guarantees.py):
   - Removed session-level `SET search_path TO routelock_test` from `conftest.py`.
   - Configured the test engine with SQLAlchemy `execution_options={"schema_translate_map": {None: "routelock_test"}}` and replaced raw `text("UPDATE reservations ...")` in `test_guarantees.py` with SQLAlchemy `update(Reservation)` so all test DDL/DML explicitly qualifies `routelock_test.<table>` without ever altering PgBouncer session state.

**Verified Results After Fix:**
- `.\venv\Scripts\pytest.exe -v` (in `backend/`): **6 passed, 2 warnings in 63.13s**
  - `test_auth_trip_creation_and_my_bookings` — `PASSED`
  - `test_g1_no_overselling_under_concurrent_holds` — `PASSED`
  - `test_g2_automatic_hold_expiration_after_120_seconds` — `PASSED`
  - `test_g3_idempotent_confirmation_and_concurrent_retries` — `PASSED`
  - `test_g4_server_side_ownership_validation` — `PASSED`
  - `test_g5_exact_inventory_reconciliation_across_lifecycle` — `PASSED`
- `uvicorn app.main:app --host 127.0.0.1 --port 8000`:
  - Startup completed cleanly (`Application startup complete.`).
  - `GET /health` returned `200 OK` with `{"status": "ok", "database": "connected"}`.
  - Tables verified in `public`: `idempotency_records`, `reservations`, `trips`, `users`.

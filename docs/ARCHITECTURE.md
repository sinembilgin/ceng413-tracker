# Architecture

- **Runtime & Stack:** Node.js with Express (`src/index.js`)
- **Listen Port:** `PORT` environment variable (default `8080`)
- **Probes:** `GET /healthz`, `GET /readyz`, `GET /`
- **Container:** Multi-stage build using pinned `node:22-slim` image running as non-root user (`65532`)
- **Environment Keys:** `PORT`, `DATABASE_URL`, `PGSSLMODE` (values configured in VibeHub service settings, never hardcoded secrets)

## Data Storage

- PostgreSQL is used when `DATABASE_URL` is configured.
- In-memory storage is used when `DATABASE_URL` is not configured.
- PostgreSQL provides persistent storage across application restarts.
- Database tables are initialized automatically by the application.

## Test Cases (FR-09–13)

- Test Cases API routes are implemented in `src/index.js`.
- The user interface is implemented in `src/ui/index.html`.
- Test cases belong to existing requirements through `requirement_id`.
- Ordered test steps are stored as JSONB in PostgreSQL.
- Each test case and test step has a unique UUID.
- Copying a test case generates independent IDs and preserves step order.
- Requirement status is derived from linked test case statuses.
- Automated tests are implemented in `tests/test-cases.test.js`.

## Execution & Live Status (FR-18–24)

- Execution and Live Status API routes (`POST /api/test-cases/:id/runs`, `GET /api/test-cases/:id/runs`, `GET /api/board`) are implemented in `src/index.js`.
- Step results are stored as JSONB in the `test_runs` PostgreSQL table (`test_case_id` references `test_cases(id) ON DELETE CASCADE`).
- Recording a run updates `test_runs` and `test_cases.status` atomically inside a PostgreSQL transaction (or in-memory `Map` collections when `DATABASE_URL` is unset).
- Test status is derived from step results (`deriveTestStatus`), and requirement/board status is derived dynamically from linked test statuses (`deriveRequirementStatus`).
- Automated tests are implemented in `tests/execution-live-status.test.js`.
# Where Things Live

## Decision tree

1. **UI pages / copy** -> `src/ui/` (or added alongside feature modules)
2. **HTTP routes, probes, middleware order** -> `src/index.js`
3. **Dependencies** -> manifest + lock file in the same change (`package.json`, `package-lock.json`)
4. **Container image** -> `Dockerfile` (+ `.dockerignore`) next to the service
5. **Tests** -> test suite under repo root / module test files
6. **Product / business rule text** -> `PRODUCT.md` (then the code that enforces it)

## Path map

| Area | Path | Notes |
|------|------|--------|
| App entry | `src/index.js` | Express server listening on `PORT` (`8080` default) with graceful shutdown |
| HTTP / API routes | `src/index.js` | Probes (`/healthz`, `/readyz`, `/`) and Projects, Epics, Requirements, and Test Cases API routes |
| Config / secrets | environment only | Key names in `docs/ARCHITECTURE.md`; values live in VibeHub service settings, never in git |
| Tests | repo test scripts | Added alongside modules |
| Platform samples | `.vibehub/samples/` | Reference only — not the deployable app |
| Agent maps | `AGENTS.md`, `PRODUCT.md`, `docs/` | Thin indexes — same change-set as code |
| Test Cases backend | `src/index.js` | Test case creation, listing, editing, copying, ordered steps, and requirement linkage |
| Test Cases UI | `src/ui/index.html` | Test case form, requirement selection, step management, filtering, editing, and copying |
| Test Cases tests | `tests/test-cases.test.js` | Automated tests for FR-09–13, validation, and requirement integration |
| Execution & Board backend | `src/index.js` | Test execution (`test_runs`), step result validation, derived status propagation, execution history, and `/api/board` |
| Execution & Board UI | `src/ui/index.html` | Live 3-column status board, step-by-step test execution form, and execution history viewer |
| Execution & Board tests | `tests/execution-live-status.test.js` | Automated tests for FR-18–24 core derivation rules, live board columns, history order, and validation |

## Do not put here

| Temptation | Put it instead in |
|------------|-------------------|
| Uploads, sessions or job state on local disk | a linked component (object storage, Redis, Postgres) |
| Secrets or URLs as constants | environment variables / platform-mounted config |

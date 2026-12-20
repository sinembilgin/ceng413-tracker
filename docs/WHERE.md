# Where Things Live

## Decision tree

1. **UI page / CSS / UI logic** -> `src/ui/index.html` (markup), `src/ui/styles.css` (look), `src/ui/js/<module>.js` (one file per feature)
2. **App setup, probes, middleware order, router mounting** -> `src/index.js`
3. **HTTP routes of a feature** -> `src/routes/<module>.js` (Express router mounted under `/api`)
4. **Logic shared by several features** -> `src/services/` (e.g. derived status rules)
5. **DB connection, schema, in-memory store** -> `src/db.js`
6. **Dependencies** -> manifest + lock file in the same change (`package.json`, `package-lock.json`)
7. **Container image** -> `Dockerfile` (+ `.dockerignore`) next to the service
8. **Tests** -> `tests/<module>.test.js`
9. **Product / business rule text** -> `PRODUCT.md` (then the code that enforces it)

## Path map

| Area | Path | Notes |
|------|------|--------|
| App entry | `src/index.js` | Express server on `PORT` (`8080` default): probes, static UI, mounts every router, graceful shutdown |
| DB & store | `src/db.js` | PostgreSQL pool, `ensureSchema()` (all tables), in-memory `Map` fallback |
| Projects & Epics (FR-01–04) | `src/routes/projects.js`, `src/ui/js/projects.js`, `tests/projects-epics.test.js` | |
| Requirements (FR-05–08) | `src/routes/requirements.js`, `src/ui/js/requirements.js`, `tests/requirements.test.js` | |
| Test Cases (FR-09–13) | `src/routes/testCases.js`, `src/services/testCases.js`, `src/ui/js/testCases.js`, `tests/test-cases.test.js` | `services/testCases.js` = test case lookup shared with execution |
| Sprints (FR-14–17) | `src/routes/sprints.js`, `src/ui/js/sprints.js`, `tests/sprints.test.js` | |
| Demo data (seed) | `scripts/seed.js` (`npm run seed`) | Uses the public API against a running app |
| History graph (FR-24) | `src/routes/history.js`, `src/services/history.js`, `src/ui/js/historyLanes.js`, `src/ui/js/history.js`, `tests/history.test.js`, `tests/historyLanes.test.js` | `buildHistory` turns project data into events; `buildLanes` turns events into status lines |
| Execution & Board (FR-18–24) | `src/routes/execution.js`, `src/ui/js/execution.js`, `tests/execution-live-status.test.js` | |
| Roles / tokens | `src/services/auth.js`, `src/ui/js/auth.js`, `tests/auth.test.js` | Who may write what = `writeRoles()` in one place |
| Status rules | `src/services/status.js` | `deriveTestStatus`, `deriveRequirementStatus`, `fetchLinkedTests` (used by requirements, sprints, board) |
| UI shell & look | `src/ui/index.html`, `src/ui/styles.css`, `src/ui/fonts/`, `src/ui/js/common.js`, `src/ui/js/theme.js`, `src/ui/js/select.js`, `src/ui/js/shell.js`, `src/ui/js/search.js`, `src/ui/js/nav.js`, `src/ui/js/main.js` | `theme.js` loads in `<head>`; then common → select → features → shell → nav → main; `select.js` = themed dropdowns; `search.js` = Ctrl+K global search; `shell.js` = sidebar (project switcher, counts, sprint card); `nav.js` shows one view at a time |
| Config / secrets | environment only | Key names in `docs/ARCHITECTURE.md`; values live in VibeHub service settings, never in git |
| Platform samples | `.vibehub/samples/` | Reference only — not the deployable app |
| Agent maps | `AGENTS.md`, `PRODUCT.md`, `docs/` | Thin indexes — same change-set as code |

## Do not put here

| Temptation | Put it instead in |
|------------|-------------------|
| New feature routes in `src/index.js` | a new `src/routes/<module>.js`, mounted in `src/index.js` |
| Uploads, sessions or job state on local disk | a linked component (object storage, Redis, Postgres) |
| Secrets or URLs as constants | environment variables / platform-mounted config |

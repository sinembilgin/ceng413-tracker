# Architecture

- **Runtime & Stack:** Node.js with Express. `src/index.js` sets up the app and mounts one router per feature from `src/routes/`; shared rules live in `src/services/`, DB access in `src/db.js`
- **Listen Port:** `PORT` environment variable (default `8080`)
- **Probes:** `GET /healthz`, `GET /readyz`, `GET /`
- **Container:** Multi-stage build using pinned `node:22-slim` image running as non-root user (`65532`)
- **Environment Keys:** `PORT`, `DATABASE_URL`, `PGSSLMODE`, `MANAGER_TOKEN`, `ANALYST_TOKEN`, `QA_TOKEN` (values configured in VibeHub service settings, never hardcoded secrets)

## Roles (token-based access)

- `src/services/auth.js` exports `requireRole`, mounted with `app.use('/api', requireRole)` in `src/index.js` after the probes and static UI, before every router.
- Token → role comes from `MANAGER_TOKEN`, `ANALYST_TOKEN`, `QA_TOKEN` (read on each request). No token set at all = open mode (everyone is manager) for local dev and `npm test`.
- `GET` is allowed for every role; writes use `writeRoles(path)`: test runs → manager, qa; sprints → manager; everything else → manager, analyst. Missing/wrong token → `401`, wrong role → `403`.
- `GET /api/me` returns `{ role, openMode }`. UI: `src/ui/js/auth.js` wraps `window.fetch` to add the `Authorization: Bearer` header, opens the login `<dialog id="dlgLogin">` on `401`, alerts on `403`, and shows the role + Sign out at the bottom of the menu.
- Automated tests: `tests/auth.test.js`.

## Data Storage

- PostgreSQL is used when `DATABASE_URL` is configured.
- In-memory storage is used when `DATABASE_URL` is not configured.
- PostgreSQL provides persistent storage across application restarts.
- Database tables are initialized automatically by the application (`ensureSchema()` in `src/db.js`).

## Test Cases (FR-09–13)

- Test Cases API routes are implemented in `src/routes/testCases.js`.
- The user interface is implemented in `src/ui/js/testCases.js`.
- Test cases belong to existing requirements through `requirement_id`.
- Ordered test steps are stored as JSONB in PostgreSQL.
- Each test case and test step has a unique UUID.
- Copying a test case generates independent IDs and preserves step order.
- Requirement status is derived from linked test case statuses.
- Automated tests are implemented in `tests/test-cases.test.js`.

## Execution & Live Status (FR-18–24)

- Execution and Live Status API routes (`POST /api/test-cases/:id/runs`, `GET /api/test-cases/:id/runs`, `GET /api/board`) are implemented in `src/routes/execution.js` (status rules in `src/services/status.js`).
- Step results are stored as JSONB in the `test_runs` PostgreSQL table (`test_case_id` references `test_cases(id) ON DELETE CASCADE`).
- Recording a run updates `test_runs` and `test_cases.status` atomically inside a PostgreSQL transaction (or in-memory `Map` collections when `DATABASE_URL` is unset).
- Test status is derived from step results (`deriveTestStatus`), and requirement/board status is derived dynamically from linked test statuses (`deriveRequirementStatus`).
- Automated tests are implemented in `tests/execution-live-status.test.js`.

## Sprints (FR-14–17)

- Sprint API routes are implemented in `src/routes/sprints.js`; UI in `src/ui/js/sprints.js`.
- `sprints` table (`project_id` references `projects(id) ON DELETE CASCADE`) holds name, goal, optional dates and `state`.
- `sprint_requirements` is the many-to-many link table; its composite primary key `(sprint_id, requirement_id)` blocks duplicates.
- Requirement status inside a sprint is not stored: it is derived on every read with `deriveRequirementStatus`, so test results show up live.
- `GET /api/board?sprintId=...` limits the board to one sprint.
- Automated tests are implemented in `tests/sprints.test.js`.

## History graph (FR-24)

- `GET /api/projects/:id/history` (`src/routes/history.js`) reads the project's requirements, test cases, test runs and sprints (PostgreSQL or memory) and `buildHistory` (`src/services/history.js`) turns them into one event list, newest first, plus the lanes (requirements in creation order).
- Nothing new is stored: events come from existing `created_at` / `executed_at` columns. Projects, epics and sprint state changes have no timestamps, so they are not events.
- UI (`src/ui/js/history.js`): inline SVG for lines and dots, one HTML row per event as the hover/click target; text is set with `textContent`.

## UI

- `src/ui/index.html` holds the markup, `src/ui/styles.css` the look, `src/ui/js/*.js` one script per feature, served from `/ui/`.
- Scripts are classic (non-module) scripts loaded in order: `common.js` → feature files → `nav.js` → `main.js`.
- Layout: top bar, left menu and one view at a time (`#/projects`, `#/requirements`, `#/tests`, `#/sprints`, `#/board`, `#/runs`, `#/history`); `nav.js` switches views from the URL hash (the `/` stops the browser jumping to an element with the same id). Sizes are in `rem` with one fluid base size on `html`, so the page scales from phones to wide monitors; under 900px the menu becomes a swipeable row and lists use one column. Create forms (project, requirement, test case, sprint) open in a native `<dialog>` modal from a "+ New ..." button (`modal.js`); filters sit in one row above the list. Statuses are shown with one helper, `statusBadge()` in `common.js` (`STATUS_LABEL` maps raw values like `waiting_for_tests` to "Waiting for tests"; colours are `.status-<value>` in `styles.css`); priority uses `priorityTag()` (text + 1–3 bars). Requirements are a table; clicking a row shows its description and acceptance criteria under it; `GET /api/requirements` adds `testSummary` ({passed, failed, notRun}) for its Tests column. Sprints are grouped by project with an "X of Y verified" bar. Small add forms inside cards (epic, sprint requirement) sit behind a `+ Add ...` toggle (`<details class="add-inline">`). The forms' own submit code is unchanged: `modal.js` closes the modal on the form's `reset` event, which each module fires after a successful save. Toggle buttons (Edit, Tests, "+ Add ...") show an open state: the button gets `aria-expanded="true"` and looks pressed, and an open requirement row is tinted with a blue left bar (`tr.is-open`). Important buttons carry a small line icon from `icon(name)` in `common.js` (static buttons use `data-icon="name"`). Project Rename opens a small modal (`dlgRename`) instead of the browser `prompt()`. `styles.css` has 6 numbered sections (Tokens, Base, Layout, Components, Pages, Phones); colours live once as CSS variables in Tokens.

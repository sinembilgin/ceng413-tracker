# Architecture

- **Runtime & Stack:** Node.js with Express. `src/index.js` sets up the app and mounts one router per feature from `src/routes/`; shared rules live in `src/services/`, DB access in `src/db.js`
- **Listen Port:** `PORT` environment variable (default `8080`)
- **Probes:** `GET /healthz`, `GET /readyz`, `GET /`
- **Container:** Multi-stage build using pinned `node:22-slim` image running as non-root user (`65532`)
- **Environment Keys:** `PORT`, `DATABASE_URL`, `PGSSLMODE`, `MANAGER_TOKEN`, `ANALYST_TOKEN`, `QA_TOKEN`, `DEMO_ROLES` (values configured in VibeHub service settings, never hardcoded secrets)

## Roles (token-based access)

- `src/services/auth.js` exports `requireRole`, mounted with `app.use('/api', requireRole)` in `src/index.js` after the probes and static UI, before every router.
- Token → role comes from `MANAGER_TOKEN`, `ANALYST_TOKEN`, `QA_TOKEN` (read on each request). No token set at all = open mode (everyone is manager) for local dev and `npm test`. `DEMO_ROLES` (presentation; `src/index.js` sets it to `true` when it is not set, `DEMO_ROLES=false` turns it off; `npm test` imports the app without starting it, so tests are not in demo mode): the UI sends the picked role as `X-Demo-Role`, `401` bodies carry `demoRoles: true` so the login box shows a role dropdown instead of the token box, the sidebar shows a role dropdown with a "Demo mode" tag (`<option data-icon>` gives each role an icon in `select.js`); write rules are the same. `alert()` is replaced by a themed toast in `common.js`.
- `GET` is allowed for every role; writes use `writeRoles(path)`: test runs → manager, qa; test cases → manager, analyst, qa; sprints → manager; everything else → manager, analyst. Missing/wrong token → `401`, wrong role → `403`.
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

- `GET /api/projects/:id/history` (`src/routes/history.js`) reads the project's requirements, test cases, test runs and sprints (PostgreSQL or memory) and `buildHistory` (`src/services/history.js`) turns them into one event list, newest first, plus the lanes (requirements in creation order). Every event has an `id` (`type:recordId`), and test case / test run events also carry `testCaseId`.
- Nothing new is stored: events come from existing `created_at` / `executed_at` columns. Projects, epics and sprint state changes have no timestamps, so they are not events.
- Calculation (`src/ui/js/historyLanes.js`, pure, tested in `tests/historyLanes.test.js`): `buildLanes(events)` sorts events oldest first (time, then type, then id), numbers them 1..N, and walks each requirement's events, recomputing its status after every event with the same rule as `deriveRequirementStatus` (latest run of each test wins). A status change starts a new line segment. Statuses: `none` (no test), `wait` (tests not all passed), `ok` (verified), `bad` (failed); `none` and `wait` are both "waiting for tests" on the board.
- UI (`src/ui/js/history.js`, "Traceability"): one CSS grid row per requirement, `grid-template-columns: 210px repeat(2N, 1fr)`. Event n's node is `grid-column: 2n / span 2`; a segment from event a to b is `2a+1 / 2b+1` (to the end: `/ -1`); all items share `grid-row: 1`. X axis is event order, not clock time. Sprint events are a label on top plus a dashed vertical line. Test run nodes are `<button>`s with an `aria-label`. Colours are CSS variables (`--hist-*`) in both theme blocks. The box scrolls sideways when there are many events. Text is set with `textContent`.
- Run card (right): clicking a run node selects it (ring) and shows test, result, note, requirement, steps, time and sprint; "Run again" opens Test Runs with that test (`goRunTest`), "Open requirement" opens its details panel. The latest run is selected by default.
- Epic groups (`groupByEpic` in `historyLanes.js`): requirements are grouped by epic; clicking the header opens/closes it. A closed group is one row whose line is the worst status of its requirements after each event (failed > not run > no test > verified) and shows only test run nodes. Epics that are all verified start closed. "Problems only" hides verified requirements (and epics that become empty) and shows how many problems there are.
- Under the graph: an event log (newest first, 8 rows, then "Show N earlier events") and a "What the history says" card. Its three sentences come from `historyInsights(model)`: requirements that failed and later became verified, requirements whose latest run failed, and tests that never ran.
- Not built: a time range filter (All / current sprint / last 7 days) and an Export button from the design; skipped to keep the page simple.

## UI

- `src/ui/index.html` holds the markup, `src/ui/styles.css` the look, `src/ui/js/*.js` one script per feature, served from `/ui/`.
- Scripts are classic (non-module) scripts loaded in order: `common.js` → feature files → `nav.js` → `main.js`.
- Look (v2 "modern", Claude Design board "v2 modern", 2026-12-20): dark and light theme (sun/moon button next to the logo, `js/theme.js` loaded in `<head>`; first visit follows the OS setting, then the choice is kept in `localStorage`; light values are the `[data-theme="light"]` block of CSS variables; the History graph uses `--hist-*` CSS variables, so it follows the theme without redrawing), one accent colour (lime `#C8F169`), teal/red/amber only for verified/failed/waiting. Font Geist + Geist Mono, self-hosted in `src/ui/fonts/` (OFL licence file next to them), so no external font request. Still plain HTML/CSS/JS, no build step; the Dockerfile copies `src/` as before.
- Layout: sidebar (logo, project switcher, "/" search, menu with counts, active-sprint card, role + Sign out) and one view at a time (`#/projects`, `#/requirements`, `#/tests`, `#/sprints`, `#/board`, `#/runs`, `#/history`); `nav.js` switches views from the URL hash. Each view: breadcrumb row with the main action on the right, then H1 + FR tag + one-line summary. Under 900px only the logo row stays on top (sticky); a ☰ button (`#menuBtn`, `nav.js`) opens the rest of the sidebar as a dropdown, which closes when a page is picked or on Esc; lists use one column. In demo mode the "Role: …" text is hidden because the role dropdown shows it.
- Project switcher (`js/shell.js`): `currentProjectId` (saved in `localStorage`, `''` = all projects) filters requirements (`?projectId=`), test cases, sprints, the board (`?projectId=`) and the History project. `shell.js` also draws the menu counts, the sidebar sprint card and the board's sprint panel after `loadSprints()`.
- Short requirement ids ("LIB-3" = 3rd requirement of Library App, by creation time) are computed in the browser by `refreshKeys()` in `common.js`; the database keeps UUIDs.
- Requirements: table (ID, title + epic · sprint, priority bars, status, test dots); clicking a row opens a details panel on the right (status, priority, epic, sprint, description, acceptance criteria, linked tests with steps, Run test, Edit, last activity from the history API). Edit opens the `dlgEditRequirement` modal (same PATCH).
- Board: verification panel (% verified, one bar piece per requirement), sprint panel (filtered sprint or the active one, day ticks), 3 columns of cards; clicking a card opens its details; reloads itself every 15 s while visible ("Live").
- Sprints: month timeline (one row per project, bars by state, today line) above the sprint cards (active → planned → closed; day ticks, X of Y verified, warning when a planned start has passed).
- Dropdowns (`js/select.js`): every `<select>` gets a themed button + listbox (keyboard, `role=combobox/listbox`); the real select stays hidden and keeps the value, a MutationObserver picks up selects and options that modules draw later, so module code is unchanged.
- Helpers in `common.js`: `statusBadge()` (chip with icon), `statusText()` (icon + text), `statusIcon()`, `priorityTag()` (1–3 bars), `testDots()`, `icon(name)`; create forms still open in native `<dialog>` modals (`modal.js`), small add forms behind `+ Add ...` (`<details class="add-inline">`). `styles.css` has 6 numbered sections; colours live once as CSS variables in section 1.

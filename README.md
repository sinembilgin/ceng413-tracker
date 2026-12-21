# CENG413 Software Quality Tracker

A web-based software quality management application developed for the CENG413 Software Quality term project.

## Technology Stack

- Node.js
- Express.js
- HTML, CSS, and JavaScript
- PostgreSQL
- Docker
- Node.js built-in test runner

## Implemented Features

- FR-01–04: Projects and Epics
- FR-05–08: Requirements
- FR-09–13: Test Cases
- FR-18–24: Execution and Live Status

## Test Cases (FR-09–13)

The Test Cases module allows users to:

- Create test cases linked to existing requirements.
- Define test case titles and descriptions.
- Add ordered test steps with actions and expected results.
- Edit, remove, and reorder test steps.
- List and filter test cases by requirement.
- Edit existing test cases.
- Copy test cases with independent test case and step IDs.
- View linked test cases within requirement details.

New and copied test cases have the default status `not_run`.

## Run Locally

Install dependencies:

```bash
npm ci
```

Start the application:

```bash
node src/index.js
```

Open http://localhost:8080 in a browser.

Demo data (optional): while the app is running, in a second terminal run

```bash
npm run seed
```

It adds two demo projects (Library App, Online Shop) with epics, requirements, test cases, runs and sprints through the API, so it works with PostgreSQL and in-memory storage. Run it once per fresh start (running it twice adds the projects twice).

## Roles and tokens

There are no user accounts. The app knows three roles, each with one fixed token:

| Role | Env variable | May change |
|------|--------------|------------|
| manager | `MANAGER_TOKEN` | everything |
| analyst | `ANALYST_TOKEN` | projects, epics, requirements, test cases |
| qa | `QA_TOKEN` | test cases, test runs (recording results) |

Every role can read everything. Set the tokens as environment variables (on VibeHub in the service settings, never in git). The UI asks for a token once, keeps it in the browser (`localStorage`) and sends it as `Authorization: Bearer <token>`; **Sign out** at the bottom of the menu forgets it. The API answers `401` for a missing or wrong token and `403` when the role may not do that action. `/healthz` and `/readyz` stay public.

**Local development:** if none of the three variables is set, the app runs in *open mode*: no login box, everyone acts as manager (the server logs a warning). To try the roles locally:

```bash
MANAGER_TOKEN=dev-manager ANALYST_TOKEN=dev-analyst QA_TOKEN=dev-qa node src/index.js
MANAGER_TOKEN=dev-manager npm run seed   # seed sends the manager token
```

**Demo mode (class presentation, on by default):** `npm start` starts in demo mode, no setting needed. The login box then shows only a role dropdown (Manager / Analyst / QA, with icons and a one-line hint) and the menu gets the same dropdown with a "Demo mode" tag, so no token has to be typed. The same write rules apply (`403` still shows up). Anyone can pick any role in this mode, so it is only for the demo. To use real role tokens instead, set `DEMO_ROLES=false`.

```bash
npm start                                # demo mode is on
npm run seed                             # seed picks the manager role itself
DEMO_ROLES=false npm start               # tokens / open mode (PowerShell: $env:DEMO_ROLES="false"; npm start)
```

## Data Storage

The application supports in-memory storage and PostgreSQL.

When `DATABASE_URL` is configured, PostgreSQL is used for persistent storage. Otherwise, the application uses in-memory storage.

Database credentials must be configured through environment variables and must not be committed to Git.

## Automated Tests

Run the test suite:

```bash
npm test
```

The current test suite contains 14 automated tests:

- Projects and Epics: 2 tests
- Requirements: 2 tests
- Test Cases: 7 tests
- Execution and Live Status: 3 tests

All 14 tests passed during local development.

## Test Cases API

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/test-cases | Create a test case |
| GET | /api/test-cases | List and filter test cases |
| GET | /api/test-cases/:id | Retrieve test case details |
| PATCH | /api/test-cases/:id | Update a test case |
| POST | /api/test-cases/:id/copy | Copy a test case |

## Test Cases Contribution

Developed by Zeynep Deniz Yaşlı.

Responsibilities include Test Cases backend and frontend implementation, requirement integration, ordered test steps, copying, automated testing, and documentation.

The module was tested using both in-memory and PostgreSQL storage. PostgreSQL data persistence was also verified after a database container restart.

## Execution & Live Status (FR-18–24)

The Execution & Live Status module allows users to:

- Execute test cases by setting `passed` or `failed` and optional actual results for each ordered step.
- Automatically derive test status (`any step failed → failed`, `all steps passed → passed`) and propagate live status to the linked requirement (`waiting_for_tests`, `failed`, `verified`).
- Track live requirement verification progress on a 3-column Live Status Board (`Waiting for Tests`, `Failed`, `Verified`) with epic filtering.
- View full reverse-chronological execution history for each test case.

## Execution & Live Status API

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/test-cases/:id/runs | Execute a test case and record step results |
| GET | /api/test-cases/:id/runs | Retrieve execution history for a test case |
| GET | /api/board | Retrieve live status board summary and columns |

## Execution & Live Status Contribution

Developed by Arda Yazıcı.

Responsibilities include Test Execution and Live Status backend and frontend implementation, derived status logic, live status board, execution history, automated testing, and documentation.

The module was verified with automated unit tests and manual browser testing across all status derivation transitions (`waiting_for_tests`, `failed`, and `verified`), supporting both in-memory and PostgreSQL transactional storage.
## Projects and Epics (FR-01–04)
The Projects and Epics module forms the top-level hierarchy of the tracker so requirements, sprints, test cases, and execution history stay scoped to a project and epic. Users can:
- Create projects with a title and optional description.
- Rename or update project details via a modal workflow.
- Archive projects to hide them from the active list without deleting historical records.
- See archived projects at the bottom of the Projects page and restore them with one click.
- Create and update epics under a project with priority levels (`low`, `medium`, `high`).
- Keep active project and epic listings synchronized with the backend store.

### Projects and Epics API
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/projects` | List active projects (`?status=archived` lists archived ones) |
| `POST` | `/api/projects` | Create a project |
| `PATCH` | `/api/projects/:id` | Rename or update a project |
| `POST` | `/api/projects/:id/archive` | Archive a project |
| `POST` | `/api/projects/:id/restore` | Restore an archived project |
| `POST` | `/api/projects/:id/epics` | Create an epic under a project |
| `PATCH` | `/api/epics/:id` | Update an epic (including priority) |

### Projects and Epics Contribution
Developed by **Sinem Bilgin**.
Responsibilities include Projects and Epics backend (`src/routes/projects.js`), frontend (`src/ui/js/projects.js`), automated testing (`tests/projects-epics.test.js`), documentation, and Docker hardening in `Dockerfile` (pinning `node:22.21-bookworm-slim` and upgrading OS packages including `login` / `passwd` for `CVE-2026-150246` verification; external agent handoff was performed manually without a paid subscription).
Verified locally with `npm test` (6 suites, 24/24 tests passing) and pushed to `main` (`b2bc63e`), with live deployment and demo-mode checks performed on VibeHub (`ceng413-230218071-tracker`) prior to presentation.

## Requirements (FR-05–08)

The Requirements module holds the functional requirements of a project. Every requirement belongs to an epic, so it stays scoped to a project, and it is the item that test cases and the live board refer to. Users can:

- Create requirements under an epic with a title, description, priority (`low`, `medium`, `high`) and acceptance criteria. The default priority is `medium`.
- Edit the epic, title, description, priority and acceptance criteria of an existing requirement.
- Search requirements (title, description and acceptance criteria) and filter them by epic, project, priority and status.
- See the test cases linked to a requirement, with their status, in the requirement details.
- See the status of each requirement (`waiting_for_tests`, `failed`, `verified`).

The status is not stored by hand, it is derived from the linked test cases: no tests or some tests not passed → `waiting_for_tests`, any test failed → `failed`, all tests passed → `verified`.
Acceptance criteria define when a requirement counts as done, so QA can write test cases against them.

Invalid input is rejected: an empty title, an invalid priority or an invalid priority/status filter returns `400`, and an unknown epic or requirement returns `404`.

### Requirements API

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/epics/:epicId/requirements` | Create a requirement under an epic |
| `GET` | `/api/requirements` | List requirements (`?epicId=`, `?projectId=`, `?priority=`, `?status=`, `?q=` filters) |
| `GET` | `/api/requirements/:id` | Retrieve a requirement with its linked test cases |
| `PATCH` | `/api/requirements/:id` | Update a requirement |

### Requirements Contribution

Developed by **İlayda Nur Başaran**.

Responsibilities include the Requirements backend (`src/routes/requirements.js`), frontend, epic integration, acceptance criteria, search and filtering, linked test case view, automated testing (`tests/requirements.test.js`) and documentation.

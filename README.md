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
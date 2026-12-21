## Roles

- No accounts or signup: three roles, each with one token (manager, analyst, qa).
- Every role can see everything.
- Manager can change everything; analyst manages projects, epics, requirements and test cases; QA writes test cases and records test run results. Sprints are planned by the manager.

## Projects (FR-01–04)

- A project's name and description and an epic's title and priority can be edited.
- Archiving hides a project and its data from the lists; nothing is deleted.
- Archived projects can be viewed on the Projects page and restored with all their data.

## Requirements (FR-05–08)
- Functional requirements belong to an existing epic and require a non-empty title, optional description, and acceptance criteria.
- Requirement priority defaults to `medium` (`high`, `medium`, or `low`) and status is derived from linked tests (`waiting_for_tests`, `verified`, or `failed`).

## Test Cases (FR-09–13)

- Each test case must be linked to an existing requirement.
- A test case requires a non-empty title and supports an optional description.
- Each test case must contain at least one ordered test step.
- Each step requires an action and an expected result.
- Test cases can be created, listed, viewed, edited, and filtered by requirement.
- Test steps can be added, removed, and reordered.
- A test case can be deleted; its test runs are deleted with it, so the requirement status is recalculated from the remaining tests. The UI asks for a second click before deleting.
- Copying a test case creates a new independent test case with new test case and step IDs while preserving the requirement link and step order.
- New and copied test cases have the default status `not_run`.
- Linked test cases contribute to the derived status of their requirement.
- Test cases support both in-memory and PostgreSQL storage.

## Sprints (FR-14–17)

- A sprint belongs to an existing project and requires a non-empty name; goal and start/end dates (`YYYY-MM-DD`, end not before start) are optional.
- A sprint moves only forward: `planned` → `active` → `closed`.
- A project can have only one `active` sprint at a time.
- Only requirements of the same project can be added to a sprint; the same requirement cannot be added twice.
- A `closed` sprint is read-only: requirements cannot be added or removed.
- Each requirement in a sprint shows its live derived status (`waiting_for_tests`, `failed`, `verified`).

## Execution & Live Status (FR-18–24)

- A test run executes an existing test case and records a result (`passed` or `failed`) and optional actual result for every step.
- Test run status is derived automatically from step results: if any step fails, the test run and test case become `failed`; if all steps pass, they become `passed`.
- Recording a test run immediately updates the linked requirement's derived status (`verified` when all linked tests pass, `failed` when any linked test fails, `waiting_for_tests` when no tests exist or some have not run yet).
- The live status board groups requirements into `waiting_for_tests`, `failed`, and `verified` columns with test count summaries and optional project/epic/sprint filtering.
- Every test execution is stored with a timestamp and optional notes so full execution history can be viewed in reverse chronological order.
- Test runs support both in-memory and PostgreSQL transactional storage.
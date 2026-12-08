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
- Copying a test case creates a new independent test case with new test case and step IDs while preserving the requirement link and step order.
- New and copied test cases have the default status `not_run`.
- Linked test cases contribute to the derived status of their requirement.
- Test cases support both in-memory and PostgreSQL storage.

## Execution & Live Status (FR-18–24)

- A test run executes an existing test case and records a result (`passed` or `failed`) and optional actual result for every step.
- Test run status is derived automatically from step results: if any step fails, the test run and test case become `failed`; if all steps pass, they become `passed`.
- Recording a test run immediately updates the linked requirement's derived status (`verified` when all linked tests pass, `failed` when any linked test fails, `waiting_for_tests` when no tests exist or some have not run yet).
- The live status board groups requirements into `waiting_for_tests`, `failed`, and `verified` columns with test count summaries and optional project/epic filtering.
- Every test execution is stored with a timestamp and optional notes so full execution history can be viewed in reverse chronological order.
- Test runs support both in-memory and PostgreSQL transactional storage.
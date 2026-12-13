# Decisions

- **One router per feature (2026-12-12):** `src/index.js` grew past 1,500 lines with every module in it, and parallel branches kept editing the same file. Routes now live in `src/routes/<module>.js`, shared rules in `src/services/`, DB in `src/db.js`, and the UI in `src/ui/js/<module>.js` + `styles.css`. Behavior unchanged; all tests pass before and after.
- **Sprint states only move forward, one active sprint per project:** mirrors a Scrum team running one sprint at a time and keeps the board's "current sprint" unambiguous. Allowed moves live in one table (`SPRINT_TRANSITIONS`).
- **History graph is read-only and derived (2026-12-12):** the timeline is built on each request from existing timestamps instead of a separate event log table, so there is no second copy of the data to keep in sync. Lane colours follow the requirement (creation order, fixed), green/red are kept only for passed/failed runs and always come with ✓/✕ and a text label.
- **No drag-and-drop status on the board (2026-12-13):** requirement status is derived from test results (FR-20/21), so moving a card by hand would show a status no test proved. The board stays read-only; status changes come from test runs.
- **Native `<dialog>` for create forms, no React (2026-12-13):** the browser's modal gives backdrop, focus trap and Esc for free, and the existing forms kept their ids and code.
- **Link table for sprint ↔ requirement:** the relation is many-to-many, so `sprint_requirements` with a composite primary key instead of a column on `requirements`.

- **In-memory store for initial FR-01–04 slice:** Started with `Map` collections in `src/index.js` so project and epic routes can be exercised immediately while external database wiring is pending.
- **Archive over delete for projects:** `POST /api/projects/:id/archive` sets status to `archived` and filters archived projects out of `GET /api/projects` instead of removing records.

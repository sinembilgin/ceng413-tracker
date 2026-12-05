# Decisions

- **In-memory store for initial FR-01–04 slice:** Started with `Map` collections in `src/index.js` so project and epic routes can be exercised immediately while external database wiring is pending.
- **Archive over delete for projects:** `POST /api/projects/:id/archive` sets status to `archived` and filters archived projects out of `GET /api/projects` instead of removing records.

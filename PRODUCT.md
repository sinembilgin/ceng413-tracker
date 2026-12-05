# Product & Business Rules

## Projects (FR-01–04)
- Projects have a required name, optional description, and status (`active` or `archived`).
- Archiving a project hides it from the active project list (`GET /api/projects`) rather than deleting it.

## Epics (FR-01–04)
- Epics belong to an existing project and require a non-empty title.
- Epic priority defaults to `medium` and accepts `high`, `medium`, or `low`.

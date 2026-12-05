# Features

| Feature | Status | Endpoints / Modules | Notes |
|---------|--------|---------------------|-------|
| Health & readiness probes | Shipped | `GET /healthz`, `GET /readyz`, `GET /` (`src/index.js`) | Reports service status on port `8080` |
| Project CRUD & archiving (FR-01–04) | Shipped | `GET /api/projects`, `POST /api/projects`, `PATCH /api/projects/:id`, `POST /api/projects/:id/archive` (`src/index.js`) | Archiving hides projects from active list without deleting |
| Epic CRUD & priority (FR-01–04) | Shipped | `GET /api/projects/:id/epics`, `POST /api/projects/:id/epics`, `PATCH /api/epics/:epicId` (`src/index.js`) | Supports `high`, `medium`, `low` priority (`medium` default) |

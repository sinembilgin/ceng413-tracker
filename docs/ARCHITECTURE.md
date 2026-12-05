# Architecture

- **Runtime & Stack:** Node.js with Express (`src/index.js`)
- **Listen Port:** `PORT` environment variable (default `8080`)
- **Probes:** `GET /healthz`, `GET /readyz`, `GET /`
- **Container:** Multi-stage build using pinned `node:22-slim` image running as non-root user (`65532`)
- **Environment Keys:** `PORT` (values configured in VibeHub service settings, never hardcoded secrets)

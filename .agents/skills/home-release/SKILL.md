---
name: home-release
description: Verify the HomeStudio release checklist, local startup, Docker Compose, documentation, and builds; never deploy publicly without permission.
---

# HomeStudio Release Verification

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, `README.md`, and `compose.yml`.
2. Run `git status` and `git diff --stat`.

## 2. Scoped Actions
1. Run the complete frontend and backend test suites and production builds.
2. Verify `.env.example` contains placeholders only and no secrets are tracked in git or bundled into `frontend/dist/`.
3. Verify clean local startup via `scripts/dev.ps1` and, when Docker is available, via `docker compose up --build` with fresh volumes (confirming registration, sample house, save, and reload).
4. Confirm screenshots exist in `docs/screenshots/`, all documentation is accurate (`README.md`, `CONTROLS.md`, `API.md`, `SCENE_SCHEMA.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, `assets/LICENSES.md`), and known limitations are honestly listed.
5. **Never push to a remote repository, purchase services, or deploy publicly without explicit user authorization.**

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`
- In `backend/`:
  - `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)
- At repo root (when Docker daemon is running):
  - `docker compose up --build -d` and smoke-check `http://localhost:8080`

## 4. Update Status
1. Record final release verification counts, blockers, startup command, and suggested commit message in `docs/BUILD_STATUS.md`.

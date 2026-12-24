---
name: home-build
description: Read the specification and build the next incomplete HomeStudio milestone, run its checks, and update build status.
---

# HomeStudio Build Milestone

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/ARCHITECTURE.md`, and `docs/DECISIONS.md`.
2. Run `git status` and `git diff --stat` to review uncommitted work.
3. Inspect the code in the module area for the next incomplete milestone before editing.

## 2. Scoped Actions
1. Identify the highest-priority incomplete milestone item in `docs/BUILD_STATUS.md`.
2. Implement the required changes across `frontend/src/`, `backend/src/`, and `docs/` while keeping the shared scene model (`frontend/src/scene/`) as the single source of truth.
3. Add or update unit, integration, and E2E tests matching the milestone acceptance criteria.
4. Keep the application runnable and avoid unrelated changes.
5. If schema definitions change in `frontend/src/scene/schema.ts`, regenerate `backend/src/main/resources/scene.schema.json` with `npm run schema:export`.

## 3. Verification Commands
Run all applicable checks from `docs/TESTING.md`:
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e` (when E2E specs apply)
- In `backend/` (when backend files exist or changed):
  - `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)

## 4. Update Status
1. Update `docs/BUILD_STATUS.md` with completed items, actual test counts, blockers, and the next task.
2. Record any non-trivial architectural choice in `docs/DECISIONS.md`.

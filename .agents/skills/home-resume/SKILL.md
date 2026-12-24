---
name: home-resume
description: Read HomeStudio build status and current workspace changes, then continue the highest-priority unfinished task.
---

# HomeStudio Resume Work

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md` and `docs/DECISIONS.md`.
2. Run `git status` and `git diff --stat` to identify in-progress work or partial edits.
3. Inspect any modified or failing files mentioned in `docs/BUILD_STATUS.md`.

## 2. Scoped Actions
1. Identify the highest-priority unfinished task or failing check from `docs/BUILD_STATUS.md`.
2. Complete that task cleanly without breaking existing functionality or leaving placeholders.
3. Add or update automated tests covering the completed work.

## 3. Verification Commands
Run the checks relevant to modified areas (from `docs/TESTING.md`):
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`
- In `backend/`:
  - `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)

## 4. Update Status
1. Update `docs/BUILD_STATUS.md` with completed work, actual test counts, remaining blockers, and the next task.

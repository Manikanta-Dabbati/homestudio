---
name: home-test
description: Run HomeStudio unit, integration, end-to-end, and build checks; fix failures and report actual results.
---

# HomeStudio Full Test Suite

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md` and `docs/TESTING.md`.
2. Run `git status` and `git diff --stat`.

## 2. Scoped Actions
1. Run frontend linting, type checking, unit tests, schema freshness check, and production build.
2. Run backend Maven verification tests (including security and ownership isolation tests).
3. Run Playwright E2E tests against the built backend and preview frontend.
4. For any failure, inspect the root cause across `frontend/` or `backend/`, fix it cleanly, add a regression test if missing, and re-run until green.

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`
- In `backend/`:
  - `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)

## 4. Update Status
1. Update `docs/BUILD_STATUS.md` with exact pass/fail counts from every command run.

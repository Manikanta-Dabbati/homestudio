---
name: home-security
description: Audit HomeStudio authorization, uploads, input validation, secrets, CSRF, and cross-user project isolation; add regression tests.
---

# HomeStudio Security Audit

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/API.md`, and `docs/ARCHITECTURE.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `backend/src/main/java/app/homestudio/` (`config/`, `auth/`, `project/`, `version/`, `asset/`, `scene/`) and `frontend/src/services/`.

## 2. Scoped Actions
1. Verify session authentication (`BCrypt` hashing, explicit `SecurityContext` save, session fixation protection, `HttpOnly` + `SameSite=Lax` cookies, login throttling, JSON 401/403 responses).
2. Verify SPA CSRF protection (`X-XSRF-TOKEN` enforced on state-changing routes).
3. Verify strict ownership checks (`findByIdAndOwnerId` returning 404 for non-owners) on all project, version, thumbnail, and asset endpoints.
4. Audit scene JSON schema + integrity validation (size limit <= 10 MB, 422 on invalid data) and asset uploads (GLB magic/version/no external URIs/vertex+mesh limits, PNG/JPEG/WebP magic only, SVG rejected, UUID storage keys only, `nosniff` headers).
5. Scan source and frontend bundles to ensure no secrets or hardcoded credentials exist.
6. Add or expand MockMvc and Playwright security regression tests for any finding.

## 3. Verification Commands
- In `backend/`:
  - `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm run build`
  - `npm run e2e`

## 4. Update Status
1. Record audit findings, remediations, and security test counts in `docs/BUILD_STATUS.md`.

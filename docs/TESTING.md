# HomeStudio Testing Guide

## Verification Commands

### Frontend (`homestudio/frontend`)
- **Lint:** `npm run lint`
- **Typecheck:** `npm run typecheck`
- **Unit tests (Vitest):** `npm test`
- **Production build:** `npm run build`
- **Schema sync check:** `npm run schema:export` (writes `backend/src/main/resources/scene.schema.json`)
- **Sample fixture export:** `npm run fixture:export` (writes `backend/src/test/resources/fixtures/sample-house.json`)
- **End-to-end tests (Playwright + Chromium SwiftShader):** `npm run e2e`
  - Automatically builds the backend JAR (`pree2e`), starts the backend on port `8081` (`e2e` profile, H2 in-memory), builds the frontend with `VITE_E2E=1`, serves it on port `4173`, and runs all specs in `frontend/e2e/`.
  - To run frontend-only E2E specs before backend endpoints exist (Milestone 1–4): `$env:E2E_NO_BACKEND='1'; npm run e2e` (PowerShell) or `E2E_NO_BACKEND=1 npm run e2e` (Unix).

### Backend (`homestudio/backend`)
- **Unit & integration tests (H2):** `.\mvnw.cmd -q verify` (Windows) or `./mvnw -q verify` (Unix)
- **MySQL integration profile (when Docker/MySQL available):** `.\mvnw.cmd -q verify -Pmysql-it`

## Acceptance Test Coverage Map
1. `e2e/01-room-dimensions.spec.ts` — Draw closed room, verify dimensions and net area (`18.24 m²`).
2. `e2e/02-sync-2d-3d.spec.ts` — Move wall in split view, verify both 2D SVG and 3D `wall:<id>` bounding box update immediately.
3. `e2e/03-openings-raycast.spec.ts` — Place door & window; raycast through opening centers (miss) and solid wall (hit).
4. `e2e/04-facade-vs-interior.spec.ts` — Change exterior facade material without altering interior room finishes.
5. `e2e/05-furniture-transforms.spec.ts` — Place, rotate, and resize catalog furniture; verify zero external network requests.
6. `e2e/06-undo-redo.spec.ts` — Undo and redo edits across both 2D and 3D views.
7. `e2e/07-floors.spec.ts` — Switch floors and verify `floorId` ownership and floor isolation visibility.
8. `e2e/08-persistence-versions.spec.ts` — Save, reload, duplicate project, save version, edit, compare, and restore.
9. `e2e/09-glb-export.spec.ts` — Export GLB and validate structure/nodes/materials with `@gltf-transform/core` and `gltf-validator`.
10. `e2e/10-project-roundtrip.spec.ts` — Export `.homestudio.json` and import back verifying scene equality.
11. `e2e/11-validation-uploads.spec.ts` — Reject invalid geometry with toast + unchanged state; reject unsafe upload (fake `.glb`).
12. `e2e/12-cross-user-isolation.spec.ts` — Confirm cross-user API requests receive `404`.
13. `e2e/13-crash-recovery.spec.ts` — Abort save `PUT`, verify failed status chip, reload, recover unsaved changes via banner.

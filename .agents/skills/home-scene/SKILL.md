---
name: home-scene
description: Review the shared scene schema, geometry, coordinate conversions, and 2D/3D synchronization; fix defects and add regression tests.
---

# HomeStudio Scene & Geometry Audit

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/SCENE_SCHEMA.md`, and `docs/DECISIONS.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `frontend/src/scene/`, `frontend/src/geometry/`, and `backend/src/main/resources/scene.schema.json`.

## 2. Scoped Actions
1. Audit schema definitions (`frontend/src/scene/schema.ts`), integrity checks (`integrity.ts`), and migrations (`migrations.ts`).
2. Verify coordinate transforms in `frontend/src/scene/coords.ts` (plan `x` right, `y` down; 3D `X=x, Y=up, Z=y`; `rotation.y = -rad`; wall left normal `(dy, -dx)/|d|`) and unit parsing/formatting in `units.ts`.
3. Audit pure geometry modules (`frontend/src/geometry/`: `walls.ts`, `joints.ts`, `rooms.ts`, `wallMesh.ts`, `roof.ts`, `stairs.ts`, `slabs.ts`, `collisions.ts`, `walkCollision.ts`, `quantities.ts`). Ensure zero React or Three.js imports in `scene/` and `geometry/`.
4. Verify 2D/3D synchronization: edits in `editor-2d/` and `editor-3d/` mutate only the shared store and immediately reflect in both views.
5. Regenerate JSON schema via `npm run schema:export` if `schema.ts` changed, and keep backend Java integrity rules aligned.
6. Add unit and regression tests for every defect fixed.

## 3. Verification Commands
- In `frontend/`:
  - `npm run schema:export`
  - `npm run typecheck`
  - `npm test`
  - `npm run e2e` (for 2D/3D sync specs)
- In `backend/`:
  - `.\mvnw.cmd -q verify`

## 4. Update Status
1. Update `docs/SCENE_SCHEMA.md` if conventions or fields changed.
2. Record findings and test counts in `docs/BUILD_STATUS.md`.

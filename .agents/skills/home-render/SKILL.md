---
name: home-render
description: Improve HomeStudio 3D geometry, materials, lighting, camera controls, walkthrough collision, and rendering performance.
---

# HomeStudio 3D Rendering & Performance

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/ARCHITECTURE.md`, and `docs/DECISIONS.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `frontend/src/editor-3d/`, `frontend/src/geometry/wallMesh.ts`, `roof.ts`, `stairs.ts`, `slabs.ts`, and `walkCollision.ts`.

## 2. Scoped Actions
1. Verify 3D builders (`frontend/src/editor-3d/builders/`) derive geometry cleanly from the shared scene model, name meshes consistently (`wall:<id>`, `object:<id>`, etc.), and dispose Three.js geometries/textures on unmount or update.
2. Check procedural materials (`frontend/src/editor-3d/materials/proceduralTextures.ts`) for caching, UV scaling/rotation, and zero external network dependencies.
3. Verify lighting presets (`Lighting.tsx`), shadows, exposure, quality tiers (`low|medium|high`), floor isolation, roof toggle, and cutaway clipping planes.
4. Verify camera presets (`CameraRig.tsx`), `TransformControls`, and first-person walkthrough collision + stair traversal (`FirstPerson.tsx`).
5. Ensure `frameloop="demand"` triggers `invalidate()` on store changes and switches to `always` only during first-person mode.

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`

## 4. Update Status
1. Record rendering changes, benchmarks, and test results in `docs/BUILD_STATUS.md`.

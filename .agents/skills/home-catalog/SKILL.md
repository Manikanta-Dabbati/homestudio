---
name: home-catalog
description: Add or update validated furniture, fixture, material, and landscape assets with licensing records.
---

# HomeStudio Catalog & Materials

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md` and `assets/LICENSES.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `frontend/src/catalog/`, `frontend/src/scene/materials.ts`, and `frontend/src/geometry/collisions.ts`.

## 2. Scoped Actions
1. Add or update built-in parametric catalog items in `frontend/src/catalog/items/` with accurate default dimensions (meters), material slots, mount/overlap/outdoor/light flags, and clean primitive geometry builders.
2. Ensure all built-in assets and materials work completely offline without external network downloads.
3. Verify collision bounding boxes, floor clearances, and room/plot placement warnings in `frontend/src/geometry/collisions.ts`.
4. Add or update licensing metadata in `frontend/src/catalog/licenses.ts` and `assets/LICENSES.md` for every asset.
5. Add unit tests verifying catalog item validation, material references, and geometry output.

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e` (including zero external network requests check)

## 4. Update Status
1. Update `assets/LICENSES.md` and `docs/BUILD_STATUS.md` with catalog counts and test results.

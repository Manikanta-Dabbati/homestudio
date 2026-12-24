# HomeStudio Agent Rules

## Core Architecture Invariant
- **The shared scene model (`frontend/src/scene/`) is the single source of truth.** Both 2D SVG (`frontend/src/editor-2d/`) and 3D Three.js/R3F (`frontend/src/editor-3d/`) derive all geometry from it. Never store generated meshes as the primary representation of editable walls, openings, rooms, slabs, or roofs.
- Keep `frontend/src/scene/` and `frontend/src/geometry/` free of React and Three.js dependencies so they remain pure TypeScript and unit-testable.
- Internal measurements are always in **meters**. Convert to/from metric or imperial only at input and display boundaries via `frontend/src/scene/units.ts`.
- All coordinate conversions between 2D plan `(x, y)` (x right, y down) and 3D world `(X=x, Y=up, Z=y)` must go through `frontend/src/scene/coords.ts`.
- Immer-frozen state: never mutate scene objects directly in React or R3F components.

## Verification Commands
- Frontend (`homestudio/frontend`):
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`
- Backend (`homestudio/backend`):
  - `.\mvnw.cmd -q verify` (Windows) / `./mvnw -q verify` (Unix)
- Schema sync (`homestudio/frontend`):
  - `npm run schema:export` (updates `backend/src/main/resources/scene.schema.json`)

## Documentation & Status
- Read `docs/BUILD_STATUS.md` before starting work and update it with actual test counts and status after changes.
- Record significant architecture choices in `docs/DECISIONS.md`.
- Never mark a feature complete without passing tests or verified browser checks.
- Do not push to a remote repository, purchase services, or deploy publicly without explicit user authorization.

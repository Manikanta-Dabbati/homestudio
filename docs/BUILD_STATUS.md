# HomeStudio Build Status

## Milestone Summary

| Milestone | Status | Notes |
| --- | --- | --- |
| 1. Foundation | **Completed** | Repo initialized, 10 workspace skills, frontend & backend scaffolded, shared scene schema/coords/units/migrations/integrity, Zustand+Immer store, SVG benchmark recorded (ADR-002), 2D/3D sync verified. |
| 2. Floor-plan editing | **Completed** | Priority snapping, wall-graph split/join/intersections, miter joints, half-edge room detection & reconciliation, openings, floors, stairs, marquee/multi-select, clipboard, rulers, guides, numeric inspector. |
| 3. 3D design | **Completed** | Watertight 3D walls with real opening cutouts & reveals, door frames/leaves, window glazing, slabs & balconies with railings, stair slab cutouts, gable/hip/shed/flat roofs, offline procedural PBR textures, lighting/sun/exposure presets, CameraControls presets, First-Person walkthrough with wall sliding & stair climbing, 3D selection & TransformControls, cutaway & floor isolation. |
| 4. Furnishing & landscaping | **Completed** | 51 offline MIT parametric catalog items (living, bedroom, kitchen, bathroom, dining, lighting, decor, outdoor), copy-on-write MaterialEditor, room-wide & facade-only finish rules, SAT OBB & wall collision warnings + clearances, site areas, boundary walls/gates, plot/terrain controls, Two-Story Family House sample fixture (`sample-house.json`). |
| 5. Projects & persistence | **Completed** | Spring Boot 3.5.16 backend (session auth, BCrypt, login throttling, SPA CSRF, projects CRUD, optimistic-concurrency 409, JSON Schema + Java integrity 422, versions with auto safety-snapshot on restore, secure `LocalFilesystemAssetStorage` with GLB/image magic/URI/vertex checks, strict owner-scoped 404 isolation), Remote & Local IndexedDB repositories, Login/Register/Dashboard, autosave + IndexedDB crash recovery journal + conflict resolution modal, Versions & visual side-by-side compare modal, `.homestudio.json` import/export. |
| 6. Export & polish | **Completed** | Export modal (SVG, PNG 1×/2×/4×, binary GLB validated with `@gltf-transform/core` + Khronos `gltf-validator`, 3D PNG resolution capture, portable `.homestudio.json` with embedded asset remapping), tracing reference image overlay + 2-point scale calibration, saved 3D camera viewpoints, room areas / material quantities / local cost estimator + CSV export, custom GLB furniture import, keyboard Escape modal handling, responsive desktop & mobile (`390×844`) polish verified in live browser. |
| 7. Release | **Completed** | `application-mysql.yml`, multi-stage `backend/Dockerfile` & `frontend/Dockerfile` + `nginx.conf`, `compose.yml` (`docker compose config` PASS), `.github/workflows/ci.yml`, 5 real `1440×900` screenshots in `docs/screenshots/`, complete `README.md` & `docs/DEPLOYMENT.md`, full backend + frontend + 13/13 Playwright E2E final verification suite. |

## Verification Results

- **Backend (`backend/`):** `.\mvnw.cmd -q verify` — **PASS** (6 integration & context test methods across `HomeStudioApplicationTests` and `HomeStudioApiTests`: auth lifecycle, CSRF enforcement, project CRUD + sample fixture, 409 optimistic conflict, 422 schema/integrity validation, version save/restore/duplicate, 10-endpoint cross-user 404 isolation, unsafe GLB/SVG upload rejections + valid GLB/PNG acceptance).
- **Frontend (`frontend/`):**
  - `npm run schema:export` & `npm run fixture:export` — **PASS** (backend JSON Schema & Two-Story Family House fixture in sync).
  - `npm run lint` — **PASS** (0 errors, 0 warnings).
  - `npm run typecheck` — **PASS** (0 errors).
  - `npm test` — **PASS** (9 test files, **43 tests passed**: `coords`, `units`, `scene`, `geometry`, `geometry3d`, `quantities`, `store`, `catalog`, `services`).
  - `npm run build` — **PASS** (production Vite bundle built cleanly).
  - `npm run e2e` — **PASS** (**13/13 full-stack Playwright E2E specs passed** against live Spring Boot `e2e` JAR on port `8081` + Vite preview on `4173`, 0 unexpected browser console errors):
    - `01-room-dimensions.spec.ts` (closed 4×5 m room -> `18.24 m²` net area, metric/imperial toggle)
    - `02-sync-2d-3d.spec.ts` (2D wall drag syncs 3D `wall:<id>` bounding box immediately)
    - `03-openings-raycast.spec.ts` (door & window real 3D wall cutouts verified via raycast)
    - `04-facade-vs-interior.spec.ts` (exterior facade brick leaves interior paint unchanged; survives server save & reload)
    - `05-furniture-transforms.spec.ts` (place, resize, rotate sofa offline with 0 external network requests)
    - `06-undo-redo.spec.ts` (unified undo/redo across 2D wall & 3D roof edits)
    - `07-floors.spec.ts` (multi-floor ownership & floor isolation visibility)
    - `08-persistence-versions.spec.ts` (save, reload, duplicate project, save version, compare, restore w/ safety snapshot)
    - `09-glb-export.spec.ts` (Quantities disclaimer, saved 3D viewpoint, SVG export, binary GLB parsed with `@gltf-transform/core` + Khronos `gltf-validator` 0 errors)
    - `10-project-roundtrip.spec.ts` (`.homestudio.json` export & import deep scene equality + invalid file rejection)
    - `11-validation-uploads.spec.ts` (invalid geometry rejection with preserved state + fake GLB/SVG 422 rejections)
    - `12-cross-user-isolation.spec.ts` (User B receives 404 on User A's projects & versions)
    - `13-crash-recovery.spec.ts` (aborted PUT -> Save failed -> reload -> Recover banner -> restored & saved)
- **Live Browser Visual Audit (`1440×900` & `390×844`):**
  - Verified live authenticated registration (`HTTP 201`), Two-Story Family House creation (`Saved` status), Split/2D/3D/Cutaway modes, Quantities (`Escape` closes modal), Export & Viewpoints modals, uncluttered Dashboard thumbnails, stacked mobile Split mode, and non-overflowing mobile status bar with **0 console errors**.
- **Docker Compose:**
  - `docker compose config -q` — **PASS** (exit code 0; MySQL bound to optional host port `3307`, never `3306`).

## Remaining Environment Notes / Honest Limitations

- **Docker Desktop daemon on this host:** Launching `Docker Desktop.exe` did not expose the Linux engine named pipe (`npipe:////./pipe/dockerDesktopLinuxEngine`) inside this automated Windows session, so `docker compose up --build` could not be executed live here. All Dockerfiles, Nginx proxy config, `application-mysql.yml`, `compose.yml` (`docker compose config -q` verified), and `.github/workflows/ci.yml` are complete and ready to run once Docker Desktop is running interactively.
- **Architectural scope trade-offs:** Parametric roofs cover rectangular floor footprints; stairs are straight-run; built-in catalog items are stylized parametric Three.js assets (MIT, 100% offline); AI floor-plan generation and paid cloud renderers are omitted by design.

## Next Task

All 7 milestones are implemented and verified. Ready for user review and local startup.

# HomeStudio

**HomeStudio** is a browser-based 2D and 3D architectural home-design studio built with React, TypeScript, Three.js (React Three Fiber), and Spring Boot (Java 21). Design multi-story houses on a precise 2D drafting canvas, watch live 3D geometry update from the exact same parametric scene graph, customize interior and exterior PBR materials, furnish rooms and gardens offline, compare named versions, and export SVG, PNG, GLB, and portable project archives.

![HomeStudio Split 2D & 3D Editor](docs/screenshots/editor-split.png)

## Key Capabilities

- **Single Shared Parametric Scene Model:** Pure TypeScript versioned schema (`schemaVersion: 1`, internal meters) with Zod + JSON Schema Draft 2020-12 validation and unified Immer patch undo/redo history across 2D and 3D.
- **2D Floor-Plan Drafting:** Pan/zoom/fit, metric & imperial rulers, priority snapping (endpoints, intersections, 45°/90° angles, grid), wall split/join/miter joints, automatic half-edge closed room detection and area calculation, doors/windows/gates/passages, multi-floor stacks with ghosted lower floors, straight-run stairs, multi-select, marquee, clipboard, and tracing-image overlay with 2-point scale calibration.
- **Live 3D Viewport:** Watertight walls with real door/window openings and reveals, glazed windows, hinged doors, structural slabs, balconies with railings, stair cutouts, parametric gable/hip/shed/flat roofs, offline procedural PBR textures, day/evening/night lighting with sun direction/exposure/shadows, quality tiers, camera presets, saved viewpoints, cutaway & floor isolation, 3D selection + `TransformControls`, and first-person walkthrough (`P` + WASD) with wall collision and stair climbing.
- **Interior & Exterior Design:** 51 built-in MIT-licensed parametric furniture, fixture, lighting, decor, and landscape items (works 100% offline with zero external downloads), custom binary GLB furniture import (≤15 MB / ≤300k vertices), copy-on-write PBR material editing (paint, wood, tile, stone, concrete, metal, glass, fabric), facade-only vs room-wide finish application, SAT OBB & wall collision warnings, and site landscaping tools (lawns, driveways, paths, patios, garden beds, boundary walls, gates).
- **Projects, Persistence & Exports:** Authenticated Spring Boot backend with session auth, BCrypt, login throttling, SPA CSRF protection, optimistic-concurrency revision checks (`409` conflict modal), IndexedDB crash-recovery journal, local offline fallback mode, named design versions with side-by-side visual comparison and safety-snapshot restore, SVG & PNG (1×/2×/4×) floor-plan exports, binary glTF 2.0 (`.glb`) 3D scene export, high-res 3D PNG capture, `.homestudio.json` project round-trip archives, and room area / material quantity & local cost estimator with CSV export.

## Screenshots

| 3D Exterior View | 3D Interior Cutaway |
| --- | --- |
| ![3D Exterior View](docs/screenshots/editor-3d-exterior.png) | ![3D Interior Cutaway](docs/screenshots/editor-3d-cutaway.png) |

| Quantities & Local Cost Estimator | Project Dashboard |
| --- | --- |
| ![Quantities Modal](docs/screenshots/quantities-modal.png) | ![Project Dashboard](docs/screenshots/dashboard.png) |

## Quick Start

### Option A — Local Development (Zero Docker Required, H2 File DB)

**Prerequisites:** Java 21, Node.js 22+ (`npm`).

On Windows PowerShell, start both the Spring Boot backend (`http://localhost:8081`, `dev` profile with persistent file H2 DB) and the Vite dev server (`http://localhost:5173`) with one script:

```powershell
.\scripts\dev.ps1
```

Or run them in two separate terminals:

```powershell
# Terminal 1 — Backend (http://localhost:8081, Swagger UI at /api/docs)
cd backend
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

On macOS / Linux, replace `.\mvnw.cmd` with `./mvnw`.

Open `http://localhost:5173`, register a local account (or click **Continue offline** for browser-only IndexedDB mode), and start with a blank plot or **Sample: Two-Story Family House**.

### Option B — Full Stack with MySQL 8 (Docker Compose)

**Prerequisites:** Docker Engine + Docker Compose v2+.

```bash
cp .env.example .env
# Edit .env and set local MYSQL_PASSWORD / MYSQL_ROOT_PASSWORD / DB_PASSWORD
docker compose up --build
```

Open `http://localhost:8080`. Note that Compose maps MySQL to optional host port `3307` (`COMPOSE_MYSQL_HOST_PORT`) and never binds host port `3306`.

## Environment Variables

See [`.env.example`](.env.example) for the complete template:

| Variable | Default | Description |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `dev` (local) / `mysql` (Compose) | Spring profile (`dev` uses file H2; `mysql` uses MySQL 8.4) |
| `SERVER_PORT` | `8081` | Backend HTTP port |
| `DB_URL` | `jdbc:mysql://localhost:3307/homestudio?...` | JDBC connection URL for MySQL profile |
| `DB_USER` | `homestudio` | Database username |
| `DB_PASSWORD` | *(set in `.env`)* | Database password |
| `MYSQL_DATABASE` | `homestudio` | Compose MySQL database name |
| `MYSQL_USER` | `homestudio` | Compose MySQL user |
| `MYSQL_PASSWORD` | *(set in `.env`)* | Compose MySQL user password |
| `MYSQL_ROOT_PASSWORD` | *(set in `.env`)* | Compose MySQL root password |
| `HOMESTUDIO_ASSET_DIR` | `./storage/assets` (`/data/assets` in Docker) | Filesystem root for uploaded GLB & tracing assets |
| `COMPOSE_WEB_PORT` | `8080` | Host port exposed by Nginx in Docker Compose |
| `COMPOSE_MYSQL_HOST_PORT` | `3307` | Optional host port for Compose MySQL (avoids `3306`) |
| `VITE_API_PROXY_TARGET` | `http://localhost:8081` | Vite dev/preview proxy target for `/api` |

## Testing & Verification Commands

```powershell
# Frontend lint, typecheck, unit tests, and production build
cd frontend
npm run lint
npm run typecheck
npm test
npm run build

# Full-stack Playwright E2E suite (13 specs against live Spring Boot JAR + Vite preview)
npm run e2e

# Export shared JSON schema & two-story sample fixture into backend/
npm run schema:export
npm run fixture:export

# Backend unit & full Spring Boot integration tests (auth, CSRF, ownership, validation, uploads)
cd ..\backend
.\mvnw.cmd verify
```

See [docs/TESTING.md](docs/TESTING.md) for the full test matrix and acceptance criteria mapping.

## Project Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Shared Scene Schema & Coordinate System](docs/SCENE_SCHEMA.md)
- [REST API & Authorization Rules](docs/API.md)
- [Editor Controls & Keyboard Shortcuts](docs/CONTROLS.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment & Production Hardening](docs/DEPLOYMENT.md)
- [Architecture Decision Records (ADRs)](docs/DECISIONS.md)
- [Build Status & Verification Log](docs/BUILD_STATUS.md)
- [Asset Sources & Licenses](assets/LICENSES.md)

## Antigravity Workspace Skills

Ten project-specific skills are packaged under `.agents/skills/home-*/SKILL.md` (`home-build`, `home-scene`, `home-editor`, `home-render`, `home-catalog`, `home-test`, `home-visual`, `home-security`, `home-resume`, `home-release`) along with usage instructions in [docs/workflows/README.md](docs/workflows/README.md).

> **Note on slash commands:** Antigravity clients that support workspace skill discovery under `.agents/skills/` expose these skills automatically. In clients that do not register custom slash commands from `.agents/skills/`, invoke them by referencing the skill name or asking the agent to follow the corresponding `SKILL.md` file (see [docs/workflows/README.md](docs/workflows/README.md)).

## Crash Recovery & Data Safety

- **Interrupted saves & crashes:** Every edit is written to a local IndexedDB draft journal (`homestudio-drafts-v1`). If a save fails (network interruption, offline, or browser crash), reopening the project displays a **Recover unsaved changes** banner allowing one-click restoration or discard.
- **Revision conflicts (`409`):** If a project is edited in two tabs simultaneously, optimistic concurrency prevents silent overwrites and presents three choices: reload server copy, save server copy as a named version and overwrite, or save your edits as a new project copy.
- **Safe version restore:** Restoring an earlier named version automatically saves a `"Before restore ..."` safety snapshot of your current design first.

## Known Limitations

- **Roof footprints:** Parametric gable, hip, shed, and flat roofs compute envelopes over each floor's rectangular wall bounding box; complex L-shaped or multi-ridge compound roof intersections are not automatically joined.
- **Stairs:** Straight-run staircases with floor-to-floor slab openings are supported; L-shaped, U-shaped, and spiral staircases are not included.
- **Built-in 3D furniture assets:** All 51 offline catalog items use clean stylized procedural Three.js geometry (MIT-licensed, zero external downloads) rather than high-poly photogrammetry meshes. Users can import custom `.glb` furniture models up to 15 MB / 300,000 vertices.
- **No external AI or paid cloud rendering:** Core drafting, 3D PBR rendering, quantities, and exports run entirely locally without API keys; optional AI floor-plan generation and cloud ray-tracing services are intentionally omitted.
- **Docker Compose verification on this host:** `compose.yml` syntax passed `docker compose config`, while live Docker Desktop container boot was not executed on this machine because the local Docker Desktop Linux engine (`npipe:////./pipe/dockerDesktopLinuxEngine`) did not start in the automated session. Full MySQL 8.4 + Compose CI and startup documentation are provided and verified via `compose config` and GitHub Actions workflow syntax.

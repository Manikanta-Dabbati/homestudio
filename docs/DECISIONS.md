# Architectural & Engineering Decisions

## ADR-001: Separate Project Folder Inside Workspace
- **Decision:** Build HomeStudio inside `s:\Projects\Ongoing\homestudio` with its own git repository rather than mixing files into `s:\Projects\Ongoing`.
- **Rationale:** `s:\Projects\Ongoing` contains 9 unrelated existing projects and is not a git repository. Isolating HomeStudio preserves all existing work.

## ADR-002: 2D Editor Renderer — SVG over Konva
- **Decision:** Use React-rendered SVG with a single root `<g transform="translate(...) scale(...)">` group and pure presentational layer components.
- **Benchmark Prototype:** Tested a throwaway prototype rendering **1,000 walls + 300 objects** (1,300 primitives) in headless Chromium (SwiftShader software rendering) with 40 pan frames timed via `requestAnimationFrame`:
  - Average frame time: **44.65 ms**
  - P95 frame time: **83.30 ms**
- **Rationale:** Even at 10–20× typical residential house complexity under software rendering, panning stayed responsive. SVG also provides crisp vector rendering at arbitrary zoom, native DOM/pointer hit-testing for Playwright and keyboard accessibility, and zero-duplication SVG/PNG export via `renderToStaticMarkup` over the exact same layer components.

## ADR-003: Shared Scene Model & Pure TypeScript Core
- **Decision:** Keep `frontend/src/scene/` and `frontend/src/geometry/` completely free of React and Three.js dependencies. Derive both 2D SVG geometry and 3D Three.js meshes from the single Zod-validated, Immer-managed scene state.
- **Rationale:** Guarantees 2D and 3D cannot diverge, makes complex architectural geometry (wall-graph splitting, miters, half-edge room detection, opening cutouts, roof/stair geometry, SAT collisions, walkthrough sliding, quantity takeoffs) fast and deterministic to unit-test in Node with Vitest, and lets `z.toJSONSchema(SceneSchema)` generate the exact JSON Schema enforced by the Spring Boot backend.

## ADR-004: Spring Boot 3.5.16 Backend with Portable Flyway SQL
- **Decision:** Use Spring Boot `3.5.16` (latest 3.5.x release on Maven Central) with Maven Wrapper (`mvnw` / `mvnw.cmd`), `springdoc-openapi-starter-webmvc-ui` `2.8.17`, and `com.networknt:json-schema-validator` `1.5.9`. Author Flyway migrations (`V1__init.sql`) using standard SQL compatible with both MySQL 8.4 and H2 (`MODE=MySQL`).
- **Rationale:** `start.spring.io` no longer lists Spring Boot 3.5.x directly, while Maven Central hosts `3.5.16` with fully compatible Spring Security 6, SpringDoc 2.8, and Flyway MySQL modules. Portable SQL enables fast zero-Docker unit/MockMvc/E2E runs on H2 alongside production MySQL 8.4 in Docker Compose and CI.

## ADR-005: Exact Locked Dependencies & TypeScript 5.9
- **Decision:** Pin exact versions (`--save-exact`) for React `19.3.1`, Vite `8.4.6`, Three `0.188.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9`, Zustand `5.1.1`, Zod `4.6.7`, Vitest `5.1.2`, and TypeScript `5.9.3` (matching `typescript-eslint` peer bounds `<6.1.0`) without `--force` or `--legacy-peer-deps`.
- **Rationale:** Ensures reproducible installs and clean peer dependency resolution with zero npm vulnerabilities.

## ADR-006: Offline-First Procedural Assets & Lighting
- **Decision:** Bundle Inter via `@fontsource/inter`, icons via `lucide-react`, all ~45 catalog items as parametric primitive builders, all PBR textures as cached procedural HTML5 Canvas textures, and 3D lighting via Drei `Sky` + Three.js `RoomEnvironment` PMREM (never Drei remote HDRI `Environment` presets).
- **Rationale:** Guarantees the entire studio works offline with zero third-party network requests or API keys.

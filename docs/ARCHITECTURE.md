# HomeStudio Architecture

HomeStudio is a modular monolith composed of a TypeScript/React/Three.js frontend and a Java 21 / Spring Boot 3.5 backend backed by MySQL 8 (and H2 in MySQL compatibility mode for local dev/testing).

## High-Level Structure

```text
homestudio/
├── .agents/skills/        # Project-specific Antigravity skills
├── frontend/
│   ├── src/
│   │   ├── scene/         # Pure TS schema (Zod), coords, units, materials, migrations, integrity
│   │   ├── geometry/      # Pure TS algorithms (snap, wall graph, miters, rooms, wall meshes, roof, stairs, collisions, quantities)
│   │   ├── editor/        # Zustand store, Immer patch history, pure commands, clipboard, shortcuts
│   │   ├── editor-2d/     # Interactive SVG drafting canvas + pure presentational layers reused for SVG/PNG export
│   │   ├── editor-3d/     # React Three Fiber live viewport, procedural textures, lighting, camera rig, walkthrough, GLB export
│   │   ├── catalog/       # Built-in offline parametric furniture & landscape assets + licensing metadata
│   │   ├── components/    # Workspace chrome (TopBar, LeftToolbar, Inspector, StatusBar, dialogs, panels)
│   │   ├── pages/         # Auth, Project Dashboard, Editor route
│   │   └── services/      # HTTP API client, ProjectRepository (Remote + IndexedDB), AssetStore, autosave, draft journal, exporters
│   └── e2e/               # Playwright acceptance tests
├── backend/               # Spring Boot 3.5 modular monolith (auth, project, version, asset, scene)
├── assets/                # Asset license records
└── docs/                  # Architecture, schema, API, decisions, controls, testing, build status
```

## Key Architectural Principles

1. **Single Source of Truth:** All 2D and 3D views read from the immutable Zustand + Immer `scene` state. Every edit is executed as a pure command (`dispatch` or drag transaction), validated against `SceneSchema` and `checkSceneIntegrity`, and recorded as Immer JSON patches for unified undo/redo across 2D and 3D.
2. **Framework-Independent Core:** `src/scene/` and `src/geometry/` import neither React nor Three.js. Every geometry invariant (wall-graph splitting, miter joints, half-edge room detection, opening cutouts, roof/stair meshes, SAT collisions, walkthrough sliding, quantity estimates) is unit-tested in Node with Vitest.
3. **Offline-First & Resilient Persistence:**
   - Both remote API storage (`RemoteProjectRepository`) and local IndexedDB storage (`LocalProjectRepository`) implement the same repository interface.
   - Autosave writes to an IndexedDB draft journal first, then submits an optimistic-concurrency `PUT` with `baseRevision` (`409 Conflict` opens a resolution dialog). Unsaved drafts survive crashes or aborted requests and offer recovery on reload.
4. **Security & Isolation:**
   - Session cookie auth (`HttpOnly`, `SameSite=Lax`), BCrypt password hashing, explicit `SecurityContext` save on login, login rate throttling, and SPA CSRF protection (`X-XSRF-TOKEN`).
   - All backend queries scope strictly by `ownerId` (`findByIdAndOwnerId`), returning `404` to non-owners.
   - Server validates incoming scenes against the exported JSON Schema + Java integrity checks and inspects binary uploads (GLB header/JSON chunk limits & no external URIs; PNG/JPEG/WebP magic bytes; SVG rejected) stored under UUID keys via the `AssetStorage` interface.

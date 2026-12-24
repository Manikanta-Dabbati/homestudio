# HomeStudio REST API Contract

Base path: `/api`
OpenAPI JSON: `/v3/api-docs` · Swagger UI: `/api/docs`

## Authentication & Security
- **Session auth:** `HOMESTUDIO_SESSION` cookie (`HttpOnly`, `SameSite=Lax`).
- **CSRF (SPA):** `GET /api/auth/csrf` sets the `XSRF-TOKEN` cookie. All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send header `X-XSRF-TOKEN`.
- **Errors:** Unauthenticated requests return JSON `401`; CSRF or forbidden failures return JSON `403`; validation errors return JSON `400` or `422` (`{ error, issues: [{ path, message }] }`); revision conflicts return `409` (`{ error, currentRevision }`).
- **Ownership:** Every project, version, thumbnail, and asset lookup scopes to the authenticated user (`ownerId`). Non-owners receive `404 Not Found`.

## Endpoints

### Auth
- `GET /api/auth/csrf` — Returns CSRF token metadata and issues `XSRF-TOKEN` cookie.
- `POST /api/auth/register` — `{ email, password (>=8), displayName }` → `201` `{ id, email, displayName }` (starts authenticated session).
- `POST /api/auth/login` — `{ email, password }` → `200` `{ id, email, displayName }` (throttled: 5 failures / 5 min per email).
- `POST /api/auth/logout` — Invalidates session → `204`.
- `GET /api/auth/me` — Returns current user `{ id, email, displayName }` or `401`.

### Projects
- `GET /api/projects?archived=false|true` — List owned project summaries (`id, name, archived, revision, floorCount, hasThumbnail, createdAt, updatedAt`).
- `POST /api/projects` — `{ name, scene, thumbnailPng? }` → `201` full project payload (`id, name, archived, revision, schemaVersion, floorCount, scene, createdAt, updatedAt`).
- `GET /api/projects/{id}` — Full project payload (owner only).
- `PATCH /api/projects/{id}` — `{ name?, archived? }` → `200` summary.
- `DELETE /api/projects/{id}` — Deletes project and cascaded versions → `204`.
- `PUT /api/projects/{id}/scene` — `{ scene, baseRevision, thumbnailPng? }` → `200` `{ revision, updatedAt }` or `409` `{ currentRevision }` or `422` `{ error, issues }`.
- `POST /api/projects/{id}/duplicate` — `{ name? }` → `201` new project payload.
- `GET /api/projects/{id}/thumbnail` — Returns `image/png` with `X-Content-Type-Options: nosniff` or `404`.

### Design Versions
- `GET /api/projects/{id}/versions` — List saved versions (`id, name, schemaVersion, sourceRevision, createdAt`).
- `POST /api/projects/{id}/versions` — `{ name }` snapshots current project scene → `201` version summary.
- `GET /api/projects/{id}/versions/{vid}` — Full version payload including `scene`.
- `DELETE /api/projects/{id}/versions/{vid}` — Deletes saved version → `204`.
- `POST /api/projects/{id}/versions/{vid}/restore` — Automatically snapshots the current project state as `"Before restore …"`, restores version scene, increments revision → `200` updated project payload.
- `POST /api/projects/{id}/versions/{vid}/duplicate` — Creates a new standalone project initialized from version `{vid}` → `201` new project payload.

### Assets
- `POST /api/assets` — Multipart upload (`file`, `kind: GLB|IMAGE`, optional `projectId`).
  - `GLB`: `<= 15 MB`, valid `glTF` v2 binary magic, JSON chunk parsed: rejects external `uri` references on buffers/images, total vertices `> 300,000`, or meshes `> 500`.
  - `IMAGE`: `<= 10 MB`, PNG/JPEG/WebP magic bytes verified; **SVG rejected**.
  - Returns `201` `{ id, projectId, kind, filename, contentType, sizeBytes, createdAt }`.
- `GET /api/assets?projectId=` — List user's assets (optionally filtered by project).
- `GET /api/assets/{id}` — Streams binary bytes with `X-Content-Type-Options: nosniff` and safe `Content-Disposition`.
- `DELETE /api/assets/{id}` — Deletes metadata and underlying stored file → `204`.

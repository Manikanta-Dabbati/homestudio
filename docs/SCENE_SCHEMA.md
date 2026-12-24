# HomeStudio Shared Scene Schema & Coordinate System

The shared scene model (`frontend/src/scene/`) is the single source of truth for HomeStudio. Both the 2D SVG floor-plan editor and the 3D Three.js/React Three Fiber viewport derive all geometry directly from this model. Generated meshes are never persisted as the primary representation of editable architectural elements.

## Coordinate Conventions (`frontend/src/scene/coords.ts`)

- **Internal units:** Every coordinate, length, height, thickness, offset, and elevation is stored in **meters**. Conversion to/from metric (`m`, `m²`) or imperial (`ft/in`, `ft²`) happens strictly at display and input boundaries (`frontend/src/scene/units.ts`).
- **2D Plan coordinates:** `(x, y)` in meters, where `+x` points right (East when `northAngleDeg = 0`) and `+y` points down on screen (South when `northAngleDeg = 0`). The plot occupies `x ∈ [0, plot.width]`, `y ∈ [0, plot.depth]`.
- **3D World coordinates:** Three.js right-handed Y-up:
  - `X = plan.x`
  - `Y = elevation (up)`
  - `Z = plan.y`
- **Plan rotation to 3D yaw:** Plan `rotationDeg` is clockwise on screen. World `rotation.y = -degToRad(rotationDeg)`.
- **Wall side normals:** For a wall from `start` to `end` with direction `d = (dx, dy)`, the visual **left normal** when walking from `start` toward `end` is `(dy, -dx) / |d|`, and the **right normal** is `(-dy, dx) / |d|`.
- **Floor elevation:** Floor index `0` sits at `Y = 0`. For any floor `f`, `elevation(f) = sum(height of all floors with index < f.index)`. Each floor's `height` is floor-to-floor.

## Schema v1 Overview (`frontend/src/scene/schema.ts`)

The canonical Zod schema exports to JSON Schema Draft 2020-12 at `backend/src/main/resources/scene.schema.json` via `npm run schema:export`.

Top-level fields on `Scene` (`schemaVersion: 1`):
- `id`, `name`, `units` (`metric` | `imperial`), `currency`
- `plot`: `{ width, depth, northAngleDeg, groundElevation, terrainMaterialId, streetSide }`
- `floors[]`: `{ id, name, index, height, slabThickness }`
- `walls[]`: `{ id, floorId, start, end, thickness, height | null, kind ('building'|'boundary'), leftMaterialId, rightMaterialId }`
  - `height: null` inherits `floor.height`. Boundary walls are restricted to floor index `0` and excluded from rooms, slabs, and roofs.
- `openings[]`: `{ id, wallId, type ('door'|'window'|'gate'|'passage'), offset, width, height, sill, swing, openSide, style, frameMaterialId, panelMaterialId }`
  - `offset` is measured from `wall.start` to the opening center along the wall axis.
- `rooms[]`: `{ id, floorId, name, anchor, floorMaterialId, ceilingMaterialId, ceilingHeight | null }`
  - Room polygons are **always derived** from the building wall graph and reconciled via `anchor`.
- `slabs[]`: `{ id, floorId, kind ('floor'|'balcony'|'terrace'), polygon | null, thickness, materialId, railing | null }`
- `roofs[]`: `{ id, floorId, type ('gable'|'hip'|'flat'|'shed'), pitchDeg, overhang, thickness, ridgeAxis, footprint, materialId }`
- `stairs[]`: `{ id, floorId, toFloorId, position, rotationDeg, width, length, materialId }`
- `objects[]`: `{ id, floorId, catalogId, name, position, elevation, rotationDeg, size, materialSlots }`
- `siteAreas[]`: `{ id, kind ('lawn'|'driveway'|'path'|'patio'|'garden-bed'), polygon, materialId }`
- `materials`: `Record<materialId, MaterialDef>` (color, roughness, metalness, opacity, procedural pattern, scale, rotation, optional unit cost)
- `cameras[]`: saved 3D viewpoints (`position`, `target`, `fov`)
- `tracingImages[]`: per-floor calibrated tracing overlays (`assetRef`, `position`, `metersPerPixel`, `rotationDeg`, `opacity`, `visible`, `locked`)
- `lighting`: `{ preset ('day'|'evening'|'night'), sunAzimuthDeg, sunElevationDeg, exposure, shadows }`

## Integrity & Migrations
- **Integrity (`frontend/src/scene/integrity.ts` and backend `SceneIntegrityValidator.java`):** enforces unique IDs, valid foreign keys (`floorId`, `wallId`, `toFloorId`, `materialId`), `toFloor.index === fromFloor.index + 1`, boundary walls on floor `0`, minimum wall length, and valid opening margins/heights.
- **Migrations (`frontend/src/scene/migrations.ts`):** ordered step chain (`v0 -> v1`) that upgrades legacy payloads and rejects unsupported future versions with an explicit `MigrationError`.

## Material Assignment Rules
- **Facade edits** update wall sides facing **no room** (exterior sides).
- **Room edits** update only wall sides facing that specific room, plus its floor and ceiling finishes.
- **Copy-on-write:** when editing properties of a shared material from one target surface/object, the inspector clones the material entry and reassigns only the edited target so unrelated surfaces remain untouched.

import { getCatalogItem, getDefaultMaterialSlots } from '../catalog';
import { reconcileSceneRooms, resolveFloorRooms } from '../geometry/rooms';
import { insertWallIntoGraph } from '../geometry/walls';
import { createBlankScene } from './defaults';
import type { Opening, Scene, SceneObject, Wall } from './types';

/**
 * Deterministic, realistic Two-Story Family House regression fixture.
 * - Plot: 20 x 30 m (street on south)
 * - 2 Floors: Ground (3.0 m) + Upper (2.8 m)
 * - Ground rooms (5): Living Room, Kitchen & Dining, Ground Bath, Entry Hall, Study
 * - Upper rooms (5): Master Bedroom, Bedroom 2, Bedroom 3, Upper Bath, Landing
 * - Stairs connecting Ground Entry Hall -> Upper Landing
 * - 11 doors/gates (>= 8), 14 windows (>= 10), gable roof, upper balcony, furniture in every room
 * - Landscaped garden: lawn, driveway, path, patio, boundary walls + gate, trees, shrubs, outdoor dining & path lights
 */
export function createSampleHouseScene(): Scene {
  const scene = createBlankScene({
    id: 'sample-two-story-house',
    name: 'Sample: Two-Story Family House',
    plotWidth: 20,
    plotDepth: 30,
    northAngleDeg: 0,
    units: 'metric',
    streetSide: 'south',
  });

  const f0 = scene.floors[0];
  f0.id = 'floor-ground';
  f0.name = 'Ground Floor';
  f0.height = 3.0;
  f0.slabThickness = 0.2;

  const f1 = {
    id: 'floor-upper',
    name: 'First Floor',
    index: 1,
    height: 2.8,
    slabThickness: 0.2,
  };
  scene.floors.push(f1);

  let wallSeq = 1;
  const addWall = (
    floorId: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    opts: { thickness?: number; kind?: 'building' | 'boundary'; height?: number | null } = {},
  ): string => {
    const id = `sh-wall-${wallSeq++}`;
    const candidate: Wall = {
      id,
      floorId,
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: opts.thickness ?? 0.2,
      height: opts.height ?? (opts.kind === 'boundary' ? 1.8 : null),
      kind: opts.kind ?? 'building',
      leftMaterialId: 'mat-facade-stucco',
      rightMaterialId: 'mat-paint-white',
    };
    const res = insertWallIntoGraph(scene.walls, scene.openings, candidate);
    scene.walls = res.walls;
    scene.openings = res.openings;
    return res.addedWallIds[0];
  };

  // === GROUND FLOOR BUILDING (footprint x: 4..16 (12m), y: 10..20 (10m)) ===
  // Outer perimeter
  addWall(f0.id, 4, 10, 16, 10); // North
  addWall(f0.id, 16, 10, 16, 20); // East
  addWall(f0.id, 16, 20, 4, 20); // South (street-facing front)
  addWall(f0.id, 4, 20, 4, 10); // West
  // Interior partitions creating 5 rooms:
  // North half (y: 10..15): Living Room (4..10) | Kitchen & Dining (10..16)
  // South half (y: 15..20): Study (4..8.5) | Entry Hall (8.5..12.5) | Ground Bath (12.5..16)
  addWall(f0.id, 4, 15, 16, 15, { thickness: 0.15 });
  addWall(f0.id, 10, 10, 10, 15, { thickness: 0.15 });
  addWall(f0.id, 8.5, 15, 8.5, 20, { thickness: 0.15 });
  addWall(f0.id, 12.5, 15, 12.5, 20, { thickness: 0.15 });

  // === UPPER FLOOR BUILDING (same outer envelope x: 4..16, y: 10..20) ===
  addWall(f1.id, 4, 10, 16, 10);
  addWall(f1.id, 16, 10, 16, 20);
  addWall(f1.id, 16, 20, 4, 20);
  addWall(f1.id, 4, 20, 4, 10);
  // Upper partitions creating 5 rooms:
  // North half (y: 10..15): Master Bedroom (4..10) | Bedroom 2 (10..16)
  // South half (y: 15..20): Bedroom 3 (4..8.5) | Landing (8.5..12.5) | Upper Bath (12.5..16)
  addWall(f1.id, 4, 15, 16, 15, { thickness: 0.15 });
  addWall(f1.id, 10, 10, 10, 15, { thickness: 0.15 });
  addWall(f1.id, 8.5, 15, 8.5, 20, { thickness: 0.15 });
  addWall(f1.id, 12.5, 15, 12.5, 20, { thickness: 0.15 });

  // === BOUNDARY WALLS (ground floor, plot perimeter inset 0.2m) ===
  addWall(f0.id, 0.2, 0.2, 19.8, 0.2, { kind: 'boundary', height: 1.8 });
  addWall(f0.id, 19.8, 0.2, 19.8, 29.8, { kind: 'boundary', height: 1.8 });
  addWall(f0.id, 19.8, 29.8, 0.2, 29.8, { kind: 'boundary', height: 1.6 });
  addWall(f0.id, 0.2, 29.8, 0.2, 0.2, { kind: 'boundary', height: 1.8 });

  // Reconcile rooms and assign clean names & finishes
  reconcileSceneRooms(scene);

  const assignRoomByAnchor = (
    floorId: string,
    targetX: number,
    targetY: number,
    name: string,
    floorMat: string,
  ) => {
    const r = scene.rooms.find(
      (rm) => rm.floorId === floorId && Math.hypot(rm.anchor.x - targetX, rm.anchor.y - targetY) < 2.2,
    );
    if (r) {
      r.name = name;
      r.floorMaterialId = floorMat;
    }
  };

  assignRoomByAnchor(f0.id, 7, 12.5, 'Living Room', 'mat-wood-oak');
  assignRoomByAnchor(f0.id, 13, 12.5, 'Kitchen & Dining', 'mat-tile-ceramic');
  assignRoomByAnchor(f0.id, 6.25, 17.5, 'Study', 'mat-wood-oak');
  assignRoomByAnchor(f0.id, 10.5, 17.5, 'Entry Hall', 'mat-stone-limestone');
  assignRoomByAnchor(f0.id, 14.25, 17.5, 'Ground Bath', 'mat-tile-slate');

  assignRoomByAnchor(f1.id, 7, 12.5, 'Master Bedroom', 'mat-wood-birch');
  assignRoomByAnchor(f1.id, 13, 12.5, 'Bedroom 2', 'mat-wood-birch');
  assignRoomByAnchor(f1.id, 6.25, 17.5, 'Bedroom 3', 'mat-wood-birch');
  assignRoomByAnchor(f1.id, 10.5, 17.5, 'Upper Landing', 'mat-wood-oak');
  assignRoomByAnchor(f1.id, 14.25, 17.5, 'Upper Bath', 'mat-tile-ceramic');

  // Set exterior sides to Ivory Stucco and interior sides to Gallery White
  for (const floor of scene.floors) {
    const { wallSideToRoomId } = resolveFloorRooms(scene, floor.id);
    for (const w of scene.walls) {
      if (w.floorId !== floor.id) continue;
      if (w.kind === 'boundary') {
        w.leftMaterialId = 'mat-stone-limestone';
        w.rightMaterialId = 'mat-stone-limestone';
        continue;
      }
      const sides = wallSideToRoomId.get(w.id);
      if (!sides) continue;
      w.leftMaterialId = sides.left === null ? 'mat-facade-stucco' : 'mat-paint-white';
      w.rightMaterialId = sides.right === null ? 'mat-facade-stucco' : 'mat-paint-white';
    }
  }

  // Helper to locate wall segment containing point (px, py) on a floor
  let opSeq = 1;
  const addOpeningAt = (
    floorId: string,
    px: number,
    py: number,
    type: Opening['type'],
    width: number,
    height: number,
    sill = 0,
  ) => {
    const wall = scene.walls.find((w) => {
      if (w.floorId !== floorId) return false;
      const dx = w.end.x - w.start.x;
      const dy = w.end.y - w.start.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) return false;
      const t = ((px - w.start.x) * dx + (py - w.start.y) * dy) / lenSq;
      if (t < 0.02 || t > 0.98) return false;
      const projX = w.start.x + t * dx;
      const projY = w.start.y + t * dy;
      return Math.hypot(px - projX, py - projY) < 0.15;
    });
    if (!wall) return;
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    const offset = Math.hypot(px - wall.start.x, py - wall.start.y);
    const clamped = Math.max(wall.thickness / 2 + 0.08 + width / 2, Math.min(len - wall.thickness / 2 - 0.08 - width / 2, offset));
    scene.openings.push({
      id: `sh-op-${opSeq++}`,
      wallId: wall.id,
      type,
      offset: clamped,
      width,
      height,
      sill: type === 'door' || type === 'gate' ? 0 : sill,
      swing: 'left',
      openSide: 'right',
      style: type === 'window' ? 'double-casement' : type === 'gate' ? 'slatted' : 'flush',
      frameMaterialId: type === 'window' ? 'mat-metal-black' : 'mat-wood-walnut',
      panelMaterialId: type === 'window' ? 'mat-glass-clear' : 'mat-wood-oak',
    });
  };

  // === DOORS & GATE (11 total >= 8) ===
  addOpeningAt(f0.id, 10.5, 20, 'door', 1.0, 2.15); // Front entry door
  addOpeningAt(f0.id, 7.0, 10, 'door', 1.4, 2.15); // Rear patio door from Living
  addOpeningAt(f0.id, 9.2, 15, 'door', 0.9, 2.1); // Hall -> Living
  addOpeningAt(f0.id, 11.4, 15, 'door', 0.9, 2.1); // Hall -> Kitchen
  addOpeningAt(f0.id, 8.5, 17.5, 'door', 0.85, 2.1); // Hall -> Study
  addOpeningAt(f0.id, 12.5, 17.5, 'door', 0.8, 2.1); // Hall -> Ground Bath
  addOpeningAt(f1.id, 9.2, 15, 'door', 0.85, 2.05); // Landing -> Master
  addOpeningAt(f1.id, 11.4, 15, 'door', 0.85, 2.05); // Landing -> Bedroom 2
  addOpeningAt(f1.id, 8.5, 17.5, 'door', 0.85, 2.05); // Landing -> Bedroom 3
  addOpeningAt(f1.id, 12.5, 17.5, 'door', 0.8, 2.05); // Landing -> Upper Bath
  addOpeningAt(f1.id, 7.0, 10, 'door', 1.2, 2.05); // Master -> Rear Balcony
  addOpeningAt(f0.id, 10.5, 29.8, 'gate', 3.0, 1.5); // Front street gate

  // === WINDOWS (14 total >= 10) ===
  addOpeningAt(f0.id, 13.0, 10, 'window', 2.0, 1.3, 0.9); // Kitchen north
  addOpeningAt(f0.id, 4.0, 12.5, 'window', 1.8, 1.3, 0.9); // Living west
  addOpeningAt(f0.id, 16.0, 12.5, 'window', 1.6, 1.3, 0.9); // Kitchen east
  addOpeningAt(f0.id, 6.25, 20, 'window', 1.5, 1.3, 0.9); // Study south
  addOpeningAt(f0.id, 4.0, 17.5, 'window', 1.4, 1.3, 0.9); // Study west
  addOpeningAt(f0.id, 14.25, 20, 'window', 0.9, 0.9, 1.2); // Ground bath south
  addOpeningAt(f0.id, 16.0, 17.5, 'window', 0.9, 0.9, 1.2); // Ground bath east
  addOpeningAt(f1.id, 13.0, 10, 'window', 1.6, 1.2, 0.9); // Bedroom 2 north
  addOpeningAt(f1.id, 4.0, 12.5, 'window', 1.6, 1.2, 0.9); // Master west
  addOpeningAt(f1.id, 16.0, 12.5, 'window', 1.4, 1.2, 0.9); // Bedroom 2 east
  addOpeningAt(f1.id, 6.25, 20, 'window', 1.4, 1.2, 0.9); // Bedroom 3 south
  addOpeningAt(f1.id, 10.5, 20, 'window', 1.2, 1.2, 0.9); // Landing south
  addOpeningAt(f1.id, 14.25, 20, 'window', 0.9, 0.9, 1.15); // Upper bath south
  addOpeningAt(f1.id, 4.0, 17.5, 'window', 1.3, 1.2, 0.9); // Bedroom 3 west

  // === STAIRS (Entry Hall -> Upper Landing) ===
  scene.stairs.push({
    id: 'sh-stair-main',
    floorId: f0.id,
    toFloorId: f1.id,
    position: { x: 10.5, y: 17.3 },
    rotationDeg: 180,
    width: 1.0,
    length: 3.4,
    materialId: 'mat-wood-oak',
  });

  // === UPPER BALCONY ===
  scene.slabs.push({
    id: 'sh-balcony-north',
    floorId: f1.id,
    kind: 'balcony',
    polygon: [
      { x: 4.2, y: 7.8 },
      { x: 9.8, y: 7.8 },
      { x: 9.8, y: 10.0 },
      { x: 4.2, y: 10.0 },
    ],
    thickness: 0.2,
    materialId: 'mat-tile-terracotta',
    railing: { height: 1.05, materialId: 'mat-metal-black' },
  });

  // === GABLE ROOF ===
  scene.roofs.push({
    id: 'sh-roof-main',
    floorId: f1.id,
    type: 'gable',
    pitchDeg: 28,
    overhang: 0.5,
    thickness: 0.2,
    ridgeAxis: 'x',
    footprint: { mode: 'auto' },
    materialId: 'mat-roof-slate',
  });

  // === SITE AREAS (Lawn, Driveway, Path, Patio, Garden Bed) ===
  scene.siteAreas.push(
    {
      id: 'sh-site-lawn',
      kind: 'lawn',
      polygon: [
        { x: 0.5, y: 0.5 },
        { x: 19.5, y: 0.5 },
        { x: 19.5, y: 29.5 },
        { x: 0.5, y: 29.5 },
      ],
      materialId: 'mat-ground-grass',
    },
    {
      id: 'sh-site-driveway',
      kind: 'driveway',
      polygon: [
        { x: 13.0, y: 20.4 },
        { x: 17.2, y: 20.4 },
        { x: 17.2, y: 29.5 },
        { x: 13.0, y: 29.5 },
      ],
      materialId: 'mat-concrete-driveway',
    },
    {
      id: 'sh-site-path',
      kind: 'path',
      polygon: [
        { x: 9.6, y: 20.2 },
        { x: 11.4, y: 20.2 },
        { x: 11.4, y: 29.5 },
        { x: 9.6, y: 29.5 },
      ],
      materialId: 'mat-ground-gravel',
    },
    {
      id: 'sh-site-patio',
      kind: 'patio',
      polygon: [
        { x: 4.5, y: 5.2 },
        { x: 14.5, y: 5.2 },
        { x: 14.5, y: 9.8 },
        { x: 4.5, y: 9.8 },
      ],
      materialId: 'mat-stone-limestone',
    },
    {
      id: 'sh-site-garden',
      kind: 'garden-bed',
      polygon: [
        { x: 1.0, y: 21.0 },
        { x: 7.5, y: 21.0 },
        { x: 7.5, y: 24.5 },
        { x: 1.0, y: 24.5 },
      ],
      materialId: 'mat-ground-soil',
    },
  );

  // === FURNITURE & LANDSCAPE OBJECTS (covering every room + garden) ===
  let objSeq = 1;
  const place = (floorId: string, catalogId: string, x: number, y: number, rotationDeg = 0, name?: string) => {
    const item = getCatalogItem(catalogId);
    if (!item) return;
    const obj: SceneObject = {
      id: `sh-obj-${objSeq++}`,
      floorId,
      catalogId,
      name: name ?? item.name,
      position: { x, y },
      elevation: item.flags.mount === 'ceiling' ? 2.2 : 0,
      rotationDeg,
      size: { ...item.defaultSize },
      materialSlots: getDefaultMaterialSlots(item),
    };
    scene.objects.push(obj);
  };

  // Living Room
  place(f0.id, 'area-rug', 6.8, 12.6, 0);
  place(f0.id, 'sofa-3seat', 6.8, 13.6, 180);
  place(f0.id, 'coffee-table', 6.8, 12.4, 0);
  place(f0.id, 'armchair', 5.1, 12.5, 90);
  place(f0.id, 'tv-console', 6.8, 10.6, 0);
  place(f0.id, 'floor-lamp', 8.5, 13.7, 0);

  // Kitchen & Dining
  place(f0.id, 'kitchen-base-cabinet', 14.8, 10.6, 0);
  place(f0.id, 'kitchen-sink', 13.0, 10.6, 0);
  place(f0.id, 'stove-range', 11.4, 10.6, 0);
  place(f0.id, 'refrigerator', 15.3, 11.9, 270);
  place(f0.id, 'dining-table-6', 12.5, 13.2, 0);
  place(f0.id, 'dining-chair', 12.5, 12.4, 0);
  place(f0.id, 'dining-chair', 12.5, 14.0, 180);

  // Study
  place(f0.id, 'office-desk', 5.8, 16.2, 0);
  place(f0.id, 'office-chair', 5.8, 17.1, 180);
  place(f0.id, 'bookshelf', 4.6, 18.8, 90);

  // Entry Hall
  place(f0.id, 'potted-plant', 9.1, 19.2, 0);
  place(f0.id, 'pendant-light', 10.5, 19.0, 0);

  // Ground Bath
  place(f0.id, 'vanity-sink', 14.2, 15.6, 0);
  place(f0.id, 'toilet', 15.3, 18.8, 270);
  place(f0.id, 'walk-in-shower', 13.5, 18.9, 0);

  // Master Bedroom
  place(f1.id, 'bed-king', 6.6, 12.4, 90);
  place(f1.id, 'nightstand', 5.2, 11.0, 90);
  place(f1.id, 'nightstand', 5.2, 13.8, 90);
  place(f1.id, 'wardrobe', 8.9, 10.7, 0);

  // Bedroom 2
  place(f1.id, 'bed-queen', 13.2, 12.2, 0);
  place(f1.id, 'dresser', 15.3, 13.5, 270);

  // Bedroom 3
  place(f1.id, 'bed-single', 5.4, 17.2, 90);
  place(f1.id, 'office-desk', 7.2, 19.2, 180);

  // Upper Landing
  place(f1.id, 'accent-ottoman', 10.5, 19.2, 0);

  // Upper Bath
  place(f1.id, 'bathtub', 14.6, 15.7, 0);
  place(f1.id, 'vanity-sink', 14.0, 19.3, 180);
  place(f1.id, 'toilet', 15.4, 18.0, 270);

  // Outdoor Garden
  place(f0.id, 'outdoor-table', 11.5, 7.5, 0);
  place(f0.id, 'outdoor-chair', 11.5, 6.7, 0);
  place(f0.id, 'outdoor-chair', 11.5, 8.3, 180);
  place(f0.id, 'patio-umbrella', 7.2, 7.2, 0);
  place(f0.id, 'pool-lounger', 6.2, 7.5, 0);
  place(f0.id, 'tree-deciduous', 2.4, 4.0, 0);
  place(f0.id, 'tree-deciduous', 17.8, 5.5, 0);
  place(f0.id, 'tree-conifer', 2.2, 26.5, 0);
  place(f0.id, 'tree-conifer', 18.0, 25.0, 0);
  place(f0.id, 'garden-shrub', 3.0, 22.8, 0);
  place(f0.id, 'garden-shrub', 5.2, 22.8, 0);
  place(f0.id, 'box-hedge', 3.5, 28.6, 0);
  place(f0.id, 'path-light', 9.2, 22.5, 0);
  place(f0.id, 'path-light', 9.2, 25.5, 0);
  place(f0.id, 'post-lamp', 12.2, 28.5, 0);

  // Saved default viewpoints
  scene.cameras.push(
    {
      id: 'sh-cam-street',
      name: 'Street View',
      position: [10, 2.2, 34],
      target: [10, 3.2, 15],
      fov: 45,
    },
    {
      id: 'sh-cam-garden',
      name: 'Rear Garden Aerial',
      position: [24, 14, 2],
      target: [10, 2.5, 14],
      fov: 45,
    },
  );

  // Wall graph reconciliation and room reconciliation use random UUIDs for
  // generated IDs. Assign fixture-only stable IDs after geometry is complete
  // so repeated exports do not produce repository diffs.
  const stableWalls = [...scene.walls].sort((a, b) => {
    const floorCompare = a.floorId.localeCompare(b.floorId);
    if (floorCompare !== 0) return floorCompare;
    const kindCompare = a.kind.localeCompare(b.kind);
    if (kindCompare !== 0) return kindCompare;
    const aStart = [Math.min(a.start.x, a.end.x), Math.min(a.start.y, a.end.y)];
    const bStart = [Math.min(b.start.x, b.end.x), Math.min(b.start.y, b.end.y)];
    return aStart[0] - bStart[0] || aStart[1] - bStart[1]
      || a.start.x - b.start.x || a.start.y - b.start.y;
  });
  const wallIdMap = new Map<string, string>();
  stableWalls.forEach((wall, index) => {
    const stableId = `sh-wall-${index + 1}`;
    wallIdMap.set(wall.id, stableId);
  });
  scene.walls = scene.walls.map((wall) => ({
    ...wall,
    id: wallIdMap.get(wall.id) ?? wall.id,
  }));
  scene.openings = scene.openings.map((opening) => ({
    ...opening,
    wallId: wallIdMap.get(opening.wallId) ?? opening.wallId,
  }));

  scene.rooms = scene.rooms.map((room) => {
    const slug = room.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return { ...room, id: `sh-room-${room.floorId}-${slug}` };
  });

  return scene;
}

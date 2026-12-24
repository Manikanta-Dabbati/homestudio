import { getCatalogItem } from '../catalog';
import { degToRad } from '../scene/coords';
import type { Scene, SceneObject, Vec2 } from '../scene/types';
import { resolveFloorRooms } from './rooms';
import { dist, pointInPolygon, projectPointOnSegment } from './vec2';

export interface ObjectPlacementStatus {
  objectId: string;
  collidingObjectIds: string[];
  collidingWallIds: string[];
  outsideRoom: boolean;
  outsidePlot: boolean;
  floorClearance: number;
  nearestClearance: number;
  warnings: string[];
}

export function objectCorners(obj: SceneObject): [Vec2, Vec2, Vec2, Vec2] {
  const hw = obj.size.width / 2;
  const hd = obj.size.depth / 2;
  const rad = degToRad(obj.rotationDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (lx: number, ly: number): Vec2 => ({
    x: obj.position.x + lx * cos - ly * sin,
    y: obj.position.y + lx * sin + ly * cos,
  });
  return [rot(-hw, -hd), rot(hw, -hd), rot(hw, hd), rot(-hw, hd)];
}

function projectPoly(poly: readonly Vec2[], axis: Vec2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const v = p.x * axis.x + p.y * axis.y;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/**
 * 2D Separating Axis Theorem intersection check between two convex polygons (OBBs or wall footprints).
 */
export function convexPolygonsOverlap(a: readonly Vec2[], b: readonly Vec2[], margin = -0.01): boolean {
  const polys = [a, b];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      const len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      const axis = { x: -ey / len, y: ex / len };
      const [minA, maxA] = projectPoly(a, axis);
      const [minB, maxB] = projectPoly(b, axis);
      if (maxA + margin <= minB || maxB + margin <= minA) {
        return false;
      }
    }
  }
  return true;
}

function minDistanceBetweenPolys(a: readonly Vec2[], b: readonly Vec2[]): number {
  if (convexPolygonsOverlap(a, b, 0)) return 0;
  let best = Infinity;
  for (const pt of a) {
    for (let i = 0; i < b.length; i++) {
      const d = projectPointOnSegment(pt, b[i], b[(i + 1) % b.length]).dist;
      if (d < best) best = d;
    }
  }
  for (const pt of b) {
    for (let i = 0; i < a.length; i++) {
      const d = projectPointOnSegment(pt, a[i], a[(i + 1) % a.length]).dist;
      if (d < best) best = d;
    }
  }
  return best;
}

function elevationRangesOverlap(a: SceneObject, b: SceneObject): boolean {
  const aMin = a.elevation;
  const aMax = a.elevation + a.size.height;
  const bMin = b.elevation;
  const bMax = b.elevation + b.size.height;
  return aMin < bMax - 0.02 && bMin < aMax - 0.02;
}

/**
 * Evaluates collisions, room/plot containment, and clearance metrics for every object on a floor.
 */
export function analyzeFloorObjectCollisions(scene: Scene, floorId: string): Map<string, ObjectPlacementStatus> {
  const result = new Map<string, ObjectPlacementStatus>();
  const floorObjects = scene.objects.filter((o) => o.floorId === floorId);
  if (floorObjects.length === 0) return result;

  const { topology, rooms } = resolveFloorRooms(scene, floorId);
  const floorWalls = scene.walls.filter((w) => w.floorId === floorId);
  const cornersMap = new Map<string, [Vec2, Vec2, Vec2, Vec2]>();
  for (const obj of floorObjects) {
    cornersMap.set(obj.id, objectCorners(obj));
  }

  for (const obj of floorObjects) {
    const item = getCatalogItem(obj.catalogId);
    const allowOverlap = item?.flags.allowOverlap ?? false;
    const isWallMounted = item?.flags.mount === 'wall';
    const isOutdoor = item?.flags.outdoor ?? false;
    const corners = cornersMap.get(obj.id)!;

    const collidingObjectIds: string[] = [];
    const collidingWallIds: string[] = [];
    let nearestClearance = Infinity;

    // 1. OBB vs OBB against sibling objects
    if (!allowOverlap) {
      for (const other of floorObjects) {
        if (other.id === obj.id) continue;
        const otherItem = getCatalogItem(other.catalogId);
        if (otherItem?.flags.allowOverlap) continue;
        if (!elevationRangesOverlap(obj, other)) continue;
        const otherCorners = cornersMap.get(other.id)!;
        const d = minDistanceBetweenPolys(corners, otherCorners);
        if (d < nearestClearance) nearestClearance = d;
        if (convexPolygonsOverlap(corners, otherCorners, -0.02)) {
          collidingObjectIds.push(other.id);
        }
      }
    }

    // 2. OBB vs wall footprints
    for (const wall of floorWalls) {
      const fp = topology.footprints.get(wall.id);
      if (!fp) continue;
      const d = minDistanceBetweenPolys(corners, fp.polygon);
      if (d < nearestClearance) nearestClearance = d;
      if (!allowOverlap && !isWallMounted && convexPolygonsOverlap(corners, fp.polygon, -0.02)) {
        collidingWallIds.push(wall.id);
      }
    }

    // 3. Containment checks
    let outsideRoom = false;
    let outsidePlot = false;

    const insidePlot =
      obj.position.x >= 0 &&
      obj.position.x <= scene.plot.width &&
      obj.position.y >= 0 &&
      obj.position.y <= scene.plot.depth;
    if (!insidePlot) {
      outsidePlot = true;
    }

    if (isOutdoor) {
      if (topology.outerOutline && pointInPolygon(obj.position, topology.outerOutline)) {
        outsideRoom = true; // outdoor item placed inside building footprint
      }
    } else if (rooms.length > 0) {
      const inAnyRoom = rooms.some((r) => pointInPolygon(obj.position, r.detected.interiorPolygon));
      if (!inAnyRoom) {
        outsideRoom = true;
      }
    } else if (floorWalls.length > 0) {
      // No closed rooms exist yet on this floor
      outsideRoom = true;
    }

    const warnings: string[] = [];
    if (collidingObjectIds.length > 0) warnings.push('Overlaps another object');
    if (collidingWallIds.length > 0) warnings.push('Intersects a wall');
    if (outsidePlot) warnings.push('Placed outside plot boundary');
    else if (outsideRoom) {
      warnings.push(isOutdoor ? 'Outdoor item placed inside building' : 'Placed outside a closed room');
    }

    if (!Number.isFinite(nearestClearance)) {
      nearestClearance = dist(obj.position, { x: 0, y: 0 });
    }

    result.set(obj.id, {
      objectId: obj.id,
      collidingObjectIds,
      collidingWallIds,
      outsideRoom,
      outsidePlot,
      floorClearance: obj.elevation,
      nearestClearance,
      warnings,
    });
  }

  return result;
}

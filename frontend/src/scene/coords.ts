import type { Floor, Vec2 } from './types';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

export function radToDeg(rad: number): number {
  return rad * RAD_TO_DEG;
}

/**
 * Plan coordinates are (x, y) in meters: x right/east, y down/south.
 * Three.js world coordinates are right-handed Y-up: X = plan.x, Y = up, Z = plan.y.
 */
export function planToWorld(pt: Vec2, elevationY = 0): [number, number, number] {
  return [pt.x, elevationY, pt.y];
}

export function worldToPlan(world: readonly [number, number, number]): Vec2 {
  return { x: world[0], y: world[2] };
}

/**
 * Plan rotationDeg is clockwise on screen (y-down).
 * In Three.js Y-up right-handed coordinates, +rotation.y is counter-clockwise when viewed from +Y,
 * so world rotation.y = -degToRad(rotationDeg).
 */
export function planDegToWorldYaw(rotationDeg: number): number {
  return -degToRad(rotationDeg);
}

export function worldYawToPlanDeg(worldYawRad: number): number {
  return -radToDeg(worldYawRad);
}

/**
 * Visual left unit normal when walking from wall.start to wall.end in y-down plan coordinates.
 * For d = (dx, dy), left normal is (dy, -dx) / |d|.
 */
export function wallLeftNormal(start: Vec2, end: Vec2): Vec2 {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    return { x: 0, y: -1 };
  }
  return { x: dy / len, y: -dx / len };
}

export function wallRightNormal(start: Vec2, end: Vec2): Vec2 {
  const left = wallLeftNormal(start, end);
  return { x: -left.x, y: -left.y };
}

export function wallDirection(start: Vec2, end: Vec2): Vec2 {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    return { x: 1, y: 0 };
  }
  return { x: dx / len, y: dy / len };
}

export function wallLength(start: Vec2, end: Vec2): number {
  return Math.hypot(end.x - start.x, end.y - start.y);
}

/**
 * Floor elevation in meters: floor index 0 sits at Y = 0.
 * elevation(floor) = sum of heights of all floors with index < floor.index.
 */
export function floorElevation(floors: readonly Floor[], floorId: string): number {
  const target = floors.find((f) => f.id === floorId);
  if (!target) return 0;
  let elevation = 0;
  for (const f of floors) {
    if (f.index < target.index) {
      elevation += f.height;
    }
  }
  return elevation;
}

export function sortFloorsByIndex(floors: readonly Floor[]): Floor[] {
  return [...floors].sort((a, b) => a.index - b.index);
}

export function normalizeAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

import { degToRad, floorElevation, wallDirection, wallLength } from '../scene/coords';
import type { Floor, Opening, Stair, Vec2, Wall } from '../scene/types';
import { projectPointOnSegment } from './vec2';

export interface SolidSegment {
  a: Vec2;
  b: Vec2;
  halfThickness: number;
}

/**
 * Splits a floor's walls into solid barrier segments, leaving door, gate, and passage spans open so
 * first-person walkthrough smoothly passes through doorways and collides with solid wall segments & windows.
 */
export function extractWalkBarrierSegments(walls: readonly Wall[], openings: readonly Opening[]): SolidSegment[] {
  const segments: SolidSegment[] = [];

  for (const wall of walls) {
    const len = wallLength(wall.start, wall.end);
    if (len < 1e-4) continue;
    const dir = wallDirection(wall.start, wall.end);
    const passable = openings
      .filter((o) => o.wallId === wall.id && (o.type === 'door' || o.type === 'gate' || o.type === 'passage'))
      .map((o) => ({
        s0: Math.max(0, o.offset - o.width / 2),
        s1: Math.min(len, o.offset + o.width / 2),
      }))
      .sort((a, b) => a.s0 - b.s0);

    let cursor = 0;
    for (const gap of passable) {
      if (gap.s0 > cursor + 0.02) {
        segments.push({
          a: { x: wall.start.x + dir.x * cursor, y: wall.start.y + dir.y * cursor },
          b: { x: wall.start.x + dir.x * gap.s0, y: wall.start.y + dir.y * gap.s0 },
          halfThickness: wall.thickness / 2,
        });
      }
      cursor = Math.max(cursor, gap.s1);
    }
    if (len > cursor + 0.02) {
      segments.push({
        a: { x: wall.start.x + dir.x * cursor, y: wall.start.y + dir.y * cursor },
        b: { x: wall.end.x, y: wall.end.y },
        halfThickness: wall.thickness / 2,
      });
    }
  }

  return segments;
}

/**
 * Resolves a circular walker (default radius 0.25 m) moving from `current` to `desired`
 * by sliding smoothly along solid wall segments.
 */
export function resolveWalkMovement(
  current: Vec2,
  desired: Vec2,
  walls: readonly Wall[],
  openings: readonly Opening[],
  radius = 0.25,
): Vec2 {
  const barriers = extractWalkBarrierSegments(walls, openings);
  const totalDist = Math.hypot(desired.x - current.x, desired.y - current.y);
  const maxStep = Math.max(0.05, radius * 0.45);
  const steps = Math.max(1, Math.ceil(totalDist / maxStep));

  const pos: Vec2 = { x: current.x, y: current.y };
  const stepDx = (desired.x - current.x) / steps;
  const stepDy = (desired.y - current.y) / steps;

  for (let s = 0; s < steps; s++) {
    const prevX = pos.x;
    const prevY = pos.y;
    pos.x += stepDx;
    pos.y += stepDy;

    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (const seg of barriers) {
        const minClearance = radius + seg.halfThickness;
        const proj = projectPointOnSegment(pos, seg.a, seg.b);
        if (proj.dist < minClearance) {
          let dx = pos.x - proj.point.x;
          let dy = pos.y - proj.point.y;
          let d = Math.hypot(dx, dy);
          if (d < 1e-6) {
            dx = prevX - proj.point.x;
            dy = prevY - proj.point.y;
            d = Math.hypot(dx, dy) || 1;
          }
          const push = minClearance - proj.dist + 1e-4;
          pos.x += (dx / d) * push;
          pos.y += (dy / d) * push;
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }

  return pos;
}

export interface StairWalkResult {
  elevationY: number;
  floorId: string;
  onStair: boolean;
}

/**
 * Checks whether the walker is inside any stair footprint connected to `activeFloorId`.
 * Smoothly interpolates floor height along the stair's local length and transitions floors at the top/bottom.
 */
export function resolveStairWalkElevation(
  pos: Vec2,
  stairs: readonly Stair[],
  floors: readonly Floor[],
  activeFloorId: string,
): StairWalkResult {
  const baseY = floorElevation(floors, activeFloorId);

  for (const st of stairs) {
    if (st.floorId !== activeFloorId && st.toFloorId !== activeFloorId) continue;
    const rad = -degToRad(st.rotationDeg);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = pos.x - st.position.x;
    const dy = pos.y - st.position.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    if (Math.abs(lx) <= st.width / 2 + 0.1 && Math.abs(ly) <= st.length / 2 + 0.1) {
      const t = Math.max(0, Math.min(1, (ly + st.length / 2) / st.length));
      const lowY = floorElevation(floors, st.floorId);
      const highY = floorElevation(floors, st.toFloorId);
      const nextFloorId = t > 0.85 ? st.toFloorId : t < 0.15 ? st.floorId : activeFloorId;
      return {
        elevationY: lowY + (highY - lowY) * t,
        floorId: nextFloorId,
        onStair: true,
      };
    }
  }

  return { elevationY: baseY, floorId: activeFloorId, onStair: false };
}

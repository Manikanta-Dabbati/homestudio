import type { Vec2, Wall } from '../scene/types';
import { dist, projectPointOnSegment } from './vec2';
import { segmentProperIntersection } from './walls';

export type SnapKind = 'endpoint' | 'intersection' | 'midpoint' | 'on-wall' | 'angle' | 'grid' | 'none';

export interface SnapResult {
  point: Vec2;
  kind: SnapKind;
  guideLine?: { from: Vec2; to: Vec2 };
  wallId?: string;
}

export interface SnapOptions {
  walls: readonly Wall[];
  zoom: number;
  gridStep: number;
  snapEnabled: boolean;
  bypass?: boolean;
  anchor?: Vec2 | null;
  constrain45?: boolean;
  radiusPx?: number;
}

export function constrainPoint45(anchor: Vec2, raw: Vec2): Vec2 {
  const dx = raw.x - anchor.x;
  const dy = raw.y - anchor.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return raw;
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  return {
    x: anchor.x + Math.cos(angle) * len,
    y: anchor.y + Math.sin(angle) * len,
  };
}

export function snapPlanPoint(rawInput: Vec2, options: SnapOptions): SnapResult {
  const { walls, zoom, gridStep, snapEnabled, bypass, anchor, constrain45, radiusPx = 10 } = options;
  const raw = anchor && constrain45 ? constrainPoint45(anchor, rawInput) : rawInput;

  if (!snapEnabled || bypass) {
    return {
      point: raw,
      kind: anchor && constrain45 ? 'angle' : 'none',
      guideLine: anchor && constrain45 ? { from: anchor, to: raw } : undefined,
    };
  }

  const radius = radiusPx / Math.max(zoom, 1);

  // 1. Endpoints (highest priority)
  let bestEndpoint: { point: Vec2; d: number } | null = null;
  for (const w of walls) {
    for (const pt of [w.start, w.end]) {
      const d = dist(raw, pt);
      if (d <= radius && (!bestEndpoint || d < bestEndpoint.d)) {
        bestEndpoint = { point: pt, d };
      }
    }
  }
  if (bestEndpoint) {
    return { point: { ...bestEndpoint.point }, kind: 'endpoint' };
  }

  // 2. Intersections & midpoints
  let bestMidOrInt: { point: Vec2; d: number; kind: 'intersection' | 'midpoint' } | null = null;
  for (let i = 0; i < walls.length; i++) {
    const wi = walls[i];
    const mid = { x: (wi.start.x + wi.end.x) / 2, y: (wi.start.y + wi.end.y) / 2 };
    const dm = dist(raw, mid);
    if (dm <= radius && (!bestMidOrInt || dm < bestMidOrInt.d)) {
      bestMidOrInt = { point: mid, d: dm, kind: 'midpoint' };
    }
    for (let j = i + 1; j < walls.length; j++) {
      const wj = walls[j];
      const inter = segmentProperIntersection(wi.start, wi.end, wj.start, wj.end);
      if (inter) {
        const di = dist(raw, inter.point);
        if (di <= radius && (!bestMidOrInt || di < bestMidOrInt.d)) {
          bestMidOrInt = { point: inter.point, d: di, kind: 'intersection' };
        }
      }
    }
  }
  if (bestMidOrInt) {
    return { point: bestMidOrInt.point, kind: bestMidOrInt.kind };
  }

  // 3. On-wall projection
  let bestOnWall: { point: Vec2; d: number; wallId: string } | null = null;
  for (const w of walls) {
    const proj = projectPointOnSegment(raw, w.start, w.end);
    if (proj.t > 0.01 && proj.t < 0.99 && proj.dist <= radius) {
      if (!bestOnWall || proj.dist < bestOnWall.d) {
        bestOnWall = { point: proj.point, d: proj.dist, wallId: w.id };
      }
    }
  }
  if (bestOnWall) {
    return { point: bestOnWall.point, kind: 'on-wall', wallId: bestOnWall.wallId };
  }

  // 4. 90°/45° angle snapping from anchor (if drawing from an anchor)
  if (anchor) {
    const dx = raw.x - anchor.x;
    const dy = raw.y - anchor.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      const angle = Math.atan2(dy, dx);
      const step = Math.PI / 4;
      const snappedAngle = Math.round(angle / step) * step;
      const diff = Math.abs(angle - snappedAngle);
      const angularTol = Math.min(0.08, Math.atan2(radius, len));
      if (diff <= angularTol) {
        const snappedLen = Math.round(len / gridStep) * gridStep || len;
        const pt = {
          x: anchor.x + Math.cos(snappedAngle) * snappedLen,
          y: anchor.y + Math.sin(snappedAngle) * snappedLen,
        };
        return { point: pt, kind: 'angle', guideLine: { from: anchor, to: pt } };
      }
    }
  }

  // 5. Grid snap
  const gx = Math.round(raw.x / gridStep) * gridStep;
  const gy = Math.round(raw.y / gridStep) * gridStep;
  return {
    point: { x: Number(gx.toFixed(6)), y: Number(gy.toFixed(6)) },
    kind: 'grid',
  };
}

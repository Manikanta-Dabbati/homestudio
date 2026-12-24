import { wallDirection, wallLeftNormal } from '../scene/coords';
import type { Vec2, Wall } from '../scene/types';
import { cross, dist, MERGE_EPS, sub } from './vec2';

export interface WallFootprint {
  wallId: string;
  startLeft: Vec2;
  endLeft: Vec2;
  endRight: Vec2;
  startRight: Vec2;
  polygon: [Vec2, Vec2, Vec2, Vec2];
  startCapped: boolean;
  endCapped: boolean;
}

function lineIntersection(p1: Vec2, d1: Vec2, p2: Vec2, d2: Vec2): Vec2 | null {
  const denom = cross(d1, d2);
  if (Math.abs(denom) < 1e-6) return null;
  const t = cross(sub(p2, p1), d2) / denom;
  return { x: p1.x + d1.x * t, y: p1.y + d1.y * t };
}

interface IncidentEdge {
  wall: Wall;
  isStart: boolean;
  angle: number; // outgoing angle from node
  outDir: Vec2;
  /** Outgoing left normal (visual left when leaving the node along this wall) */
  outLeftNormal: Vec2;
  /** Outgoing right normal (visual right when leaving the node along this wall) */
  outRightNormal: Vec2;
}

function nodeKey(p: Vec2): string {
  return `${Math.round(p.x / MERGE_EPS)}:${Math.round(p.y / MERGE_EPS)}`;
}

/**
 * Computes mitered wall footprint polygons for all walls on a floor.
 * Used identically for 2D SVG wall fill, room interior polygons, and 3D wall geometry.
 */
export function computeWallFootprints(walls: readonly Wall[]): Map<string, WallFootprint> {
  const result = new Map<string, WallFootprint>();
  if (walls.length === 0) return result;

  // Initialize square-capped footprints as fallback
  for (const w of walls) {
    const n = wallLeftNormal(w.start, w.end);
    const half = w.thickness / 2;
    const startLeft = { x: w.start.x + n.x * half, y: w.start.y + n.y * half };
    const endLeft = { x: w.end.x + n.x * half, y: w.end.y + n.y * half };
    const endRight = { x: w.end.x - n.x * half, y: w.end.y - n.y * half };
    const startRight = { x: w.start.x - n.x * half, y: w.start.y - n.y * half };
    result.set(w.id, {
      wallId: w.id,
      startLeft,
      endLeft,
      endRight,
      startRight,
      polygon: [startLeft, endLeft, endRight, startRight],
      startCapped: true,
      endCapped: true,
    });
  }

  // Group incident wall ends by spatial node
  const nodes = new Map<string, { pos: Vec2; edges: IncidentEdge[] }>();

  const addIncident = (wall: Wall, isStart: boolean) => {
    const pos = isStart ? wall.start : wall.end;
    const other = isStart ? wall.end : wall.start;
    const outDir = wallDirection(pos, other);
    const outLeftNormal = wallLeftNormal(pos, other);
    const outRightNormal = { x: -outLeftNormal.x, y: -outLeftNormal.y };
    const angle = Math.atan2(outDir.y, outDir.x);

    const key = nodeKey(pos);
    let bucket = nodes.get(key);
    if (!bucket) {
      bucket = { pos, edges: [] };
      nodes.set(key, bucket);
    }
    bucket.edges.push({ wall, isStart, angle, outDir, outLeftNormal, outRightNormal });
  };

  for (const w of walls) {
    addIncident(w, true);
    addIncident(w, false);
  }

  // Compute miter corners at nodes with degree >= 2
  const PARALLEL_SIN_TOL = Math.sin((5 * Math.PI) / 180);

  for (const { pos, edges } of nodes.values()) {
    if (edges.length < 2) continue;

    // Sort incident edges by outgoing angle ascending (clockwise in y-down coords)
    edges.sort((a, b) => a.angle - b.angle);

    for (let i = 0; i < edges.length; i++) {
      const curr = edges[i];
      const next = edges[(i + 1) % edges.length];

      // Mark ends as non-free (joined)
      const currFp = result.get(curr.wall.id)!;
      if (curr.isStart) currFp.startCapped = false;
      else currFp.endCapped = false;

      // Between curr (at angle[i]) and next (at angle[i+1] in clockwise y-down order):
      // curr's RIGHT side faces next's LEFT side!
      const currHalf = curr.wall.thickness / 2;
      const nextHalf = next.wall.thickness / 2;
      const pCurr = {
        x: pos.x + curr.outRightNormal.x * currHalf,
        y: pos.y + curr.outRightNormal.y * currHalf,
      };
      const pNext = {
        x: pos.x + next.outLeftNormal.x * nextHalf,
        y: pos.y + next.outLeftNormal.y * nextHalf,
      };

      const sinBetween = Math.abs(cross(curr.outDir, next.outDir));
      const maxMiter = Math.max(curr.wall.thickness, next.wall.thickness) * 2.5;

      let cornerCurr = pCurr;
      let cornerNext = pNext;

      if (sinBetween >= PARALLEL_SIN_TOL) {
        const inter = lineIntersection(pCurr, curr.outDir, pNext, next.outDir);
        if (inter && dist(inter, pos) <= maxMiter) {
          cornerCurr = inter;
          cornerNext = inter;
        }
      }

      // Assign cornerCurr to curr's outgoing RIGHT side:
      // - If curr.isStart (wall goes pos -> end), outgoing right IS wall.startRight.
      // - If !curr.isStart (wall goes start -> pos), outgoing right (looking back toward start) IS wall.endLeft!
      if (curr.isStart) {
        currFp.startRight = cornerCurr;
      } else {
        currFp.endLeft = cornerCurr;
      }

      // Assign cornerNext to next's outgoing LEFT side:
      // - If next.isStart (wall goes pos -> end), outgoing left IS wall.startLeft.
      // - If !next.isStart (wall goes start -> pos), outgoing left (looking back toward start) IS wall.endRight!
      const nextFp = result.get(next.wall.id)!;
      if (next.isStart) {
        nextFp.startLeft = cornerNext;
      } else {
        nextFp.endRight = cornerNext;
      }
    }
  }

  for (const fp of result.values()) {
    fp.polygon = [fp.startLeft, fp.endLeft, fp.endRight, fp.startRight];
  }

  return result;
}

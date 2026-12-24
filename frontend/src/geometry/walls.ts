import { wallLength } from '../scene/coords';
import { newId } from '../scene/ids';
import type { Opening, Vec2, Wall } from '../scene/types';
import { cross, dist, dot, EPS, MERGE_EPS, projectPointOnSegment, sub } from './vec2';

export class GeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeometryError';
  }
}

export interface SegmentIntersection {
  point: Vec2;
  tA: number;
  tB: number;
}

/**
 * Returns intersection if segments A and B cross properly or touch at an interior point
 * (excluding shared endpoints).
 */
export function segmentProperIntersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): SegmentIntersection | null {
  const r = sub(a2, a1);
  const s = sub(b2, b1);
  const denom = cross(r, s);
  if (Math.abs(denom) < 1e-8) return null;

  const qp = sub(b1, a1);
  const tA = cross(qp, s) / denom;
  const tB = cross(qp, r) / denom;

  const eps = 1e-5;
  if (tA < -eps || tA > 1 + eps || tB < -eps || tB > 1 + eps) return null;

  const clampedTA = Math.max(0, Math.min(1, tA));
  const clampedTB = Math.max(0, Math.min(1, tB));
  const point = { x: a1.x + r.x * clampedTA, y: a1.y + r.y * clampedTA };

  // Exclude pure endpoint-to-endpoint touching
  const aIsEnd = dist(point, a1) <= MERGE_EPS || dist(point, a2) <= MERGE_EPS;
  const bIsEnd = dist(point, b1) <= MERGE_EPS || dist(point, b2) <= MERGE_EPS;
  if (aIsEnd && bIsEnd) return null;

  return { point, tA: clampedTA, tB: clampedTB };
}

/**
 * Returns true if two collinear segments overlap by more than MERGE_EPS (1 mm).
 */
export function segmentsCollinearOverlap(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const r = sub(a2, a1);
  const s = sub(b2, b1);
  const lenA = Math.hypot(r.x, r.y);
  const lenB = Math.hypot(s.x, s.y);
  if (lenA < EPS || lenB < EPS) return false;

  // Check parallel
  if (Math.abs(cross(r, s)) / (lenA * lenB) > 1e-3) return false;
  // Check collinear (perpendicular distance from b1 to line A)
  const perp = Math.abs(cross(sub(b1, a1), r)) / lenA;
  if (perp > MERGE_EPS) return false;

  // Project B onto line A
  const dir = { x: r.x / lenA, y: r.y / lenA };
  const p1 = dot(sub(b1, a1), dir);
  const p2 = dot(sub(b2, a1), dir);
  const minB = Math.min(p1, p2);
  const maxB = Math.max(p1, p2);

  const overlapStart = Math.max(0, minB);
  const overlapEnd = Math.min(lenA, maxB);
  return overlapEnd - overlapStart > MERGE_EPS;
}

export function polygonSelfIntersects(poly: readonly Vec2[]): boolean {
  const n = poly.length;
  if (n < 3) return true;
  for (let i = 0; i < n; i++) {
    const a1 = poly[i];
    const a2 = poly[(i + 1) % n];
    if (dist(a1, a2) < 0.05) return true;
    for (let j = i + 1; j < n; j++) {
      const b1 = poly[j];
      const b2 = poly[(j + 1) % n];
      // Adjacent edges share a vertex
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        if (segmentsCollinearOverlap(a1, a2, b1, b2)) return true;
        continue;
      }
      if (segmentsCollinearOverlap(a1, a2, b1, b2)) return true;
      const inter = segmentProperIntersection(a1, a2, b1, b2);
      if (inter) return true;
      // Non-adjacent edges sharing a vertex
      if (dist(a1, b1) <= MERGE_EPS || dist(a1, b2) <= MERGE_EPS || dist(a2, b1) <= MERGE_EPS || dist(a2, b2) <= MERGE_EPS) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Splits a single wall at parameter t in (0, 1) and partitions its openings cleanly.
 * Rejects splits that slice through an opening or create segments shorter than 0.05 m.
 */
export function splitWallAtT(
  wall: Wall,
  openings: readonly Opening[],
  t: number,
  splitPointOverride?: Vec2,
): { wallA: Wall; wallB: Wall; updatedOpenings: Opening[] } {
  const len = wallLength(wall.start, wall.end);
  const splitDist = t * len;
  if (splitDist < 0.05 || len - splitDist < 0.05) {
    throw new GeometryError('Cannot split wall closer than 0.05 m to an endpoint.');
  }

  const splitPt: Vec2 = splitPointOverride ?? {
    x: wall.start.x + (wall.end.x - wall.start.x) * t,
    y: wall.start.y + (wall.end.y - wall.start.y) * t,
  };

  const wallA: Wall = { ...wall, end: { ...splitPt } };
  const wallB: Wall = { ...wall, id: newId(), start: { ...splitPt } };

  const updatedOpenings: Opening[] = [];
  for (const o of openings) {
    if (o.wallId !== wall.id) {
      updatedOpenings.push(o);
      continue;
    }
    const half = o.width / 2;
    const margin = wall.thickness / 2 + 0.05;
    if (splitDist > o.offset - half - margin && splitDist < o.offset + half + margin) {
      throw new GeometryError('Cannot split a wall directly through an existing door or window.');
    }
    if (o.offset < splitDist) {
      updatedOpenings.push({ ...o, wallId: wallA.id });
    } else {
      updatedOpenings.push({ ...o, wallId: wallB.id, offset: o.offset - splitDist });
    }
  }

  return { wallA, wallB, updatedOpenings };
}

/**
 * Merges two collinear walls sharing a degree-2 endpoint on the same floor, keeping their openings.
 */
export function joinTwoWalls(
  walls: readonly Wall[],
  openings: readonly Opening[],
  wallIdA: string,
  wallIdB: string,
): { walls: Wall[]; openings: Opening[]; mergedWallId: string } {
  const a = walls.find((w) => w.id === wallIdA);
  const b = walls.find((w) => w.id === wallIdB);
  if (!a || !b || a.id === b.id) {
    throw new GeometryError('Select two distinct walls to join.');
  }
  if (a.floorId !== b.floorId || a.kind !== b.kind) {
    throw new GeometryError('Joined walls must be on the same floor and have the same kind.');
  }

  // Find shared endpoint
  let shared: Vec2 | null = null;
  let aFlip = false;
  let bFlip = false;

  if (dist(a.end, b.start) <= MERGE_EPS) {
    shared = a.end;
  } else if (dist(a.end, b.end) <= MERGE_EPS) {
    shared = a.end;
    bFlip = true;
  } else if (dist(a.start, b.start) <= MERGE_EPS) {
    shared = a.start;
    aFlip = true;
  } else if (dist(a.start, b.end) <= MERGE_EPS) {
    shared = a.start;
    aFlip = true;
    bFlip = true;
  }

  if (!shared) {
    throw new GeometryError('Walls must share an endpoint to be joined.');
  }

  // Ensure shared vertex is degree-2 on this floor
  const incidentCount = walls.filter(
    (w) => w.floorId === a.floorId && (dist(w.start, shared!) <= MERGE_EPS || dist(w.end, shared!) <= MERGE_EPS),
  ).length;
  if (incidentCount !== 2) {
    throw new GeometryError('Walls can only be joined at a clean degree-2 corner with no third wall.');
  }

  const aStart = aFlip ? a.end : a.start;
  const aEnd = aFlip ? a.start : a.end;
  const bStart = bFlip ? b.end : b.start;
  const bEnd = bFlip ? b.start : b.end;

  const dirA = sub(aEnd, aStart);
  const dirB = sub(bEnd, bStart);
  const lenA = Math.hypot(dirA.x, dirA.y);
  const lenB = Math.hypot(dirB.x, dirB.y);
  const crossNorm = Math.abs(cross(dirA, dirB)) / (lenA * lenB);
  const dotNorm = dot(dirA, dirB) / (lenA * lenB);
  if (crossNorm > 0.015 || dotNorm < 0.99) {
    throw new GeometryError('Only collinear walls pointing in the same line can be joined.');
  }

  const merged: Wall = {
    ...a,
    start: { ...aStart },
    end: { ...bEnd },
    leftMaterialId: aFlip ? a.rightMaterialId : a.leftMaterialId,
    rightMaterialId: aFlip ? a.leftMaterialId : a.rightMaterialId,
  };

  const nextWalls = walls.filter((w) => w.id !== b.id).map((w) => (w.id === a.id ? merged : w));
  const nextOpenings = openings.map((o) => {
    if (o.wallId === a.id) {
      return {
        ...o,
        wallId: merged.id,
        offset: aFlip ? lenA - o.offset : o.offset,
      };
    }
    if (o.wallId === b.id) {
      const bOffset = bFlip ? lenB - o.offset : o.offset;
      return {
        ...o,
        wallId: merged.id,
        offset: lenA + bOffset,
      };
    }
    return o;
  });

  return { walls: nextWalls, openings: nextOpenings, mergedWallId: merged.id };
}

/**
 * Inserts a new wall onto its floor while maintaining the wall-graph invariant:
 * - Merges endpoints within 1 mm of existing endpoints
 * - Rejects collinear overlaps > 1 mm
 * - Splits existing walls at T-junctions and crossings
 * - Splits the new wall at any intermediate intersections with existing walls
 */
export function insertWallIntoGraph(
  existingWalls: readonly Wall[],
  existingOpenings: readonly Opening[],
  candidateInput: Wall,
): { walls: Wall[]; openings: Opening[]; addedWallIds: string[] } {
  const floorWalls = existingWalls.filter((w) => w.floorId === candidateInput.floorId);
  const otherFloorWalls = existingWalls.filter((w) => w.floorId !== candidateInput.floorId);

  // Snap candidate endpoints to existing endpoints within MERGE_EPS
  const snapToExisting = (pt: Vec2): Vec2 => {
    for (const w of floorWalls) {
      if (dist(pt, w.start) <= MERGE_EPS) return { ...w.start };
      if (dist(pt, w.end) <= MERGE_EPS) return { ...w.end };
    }
    return { ...pt };
  };

  const candidate: Wall = {
    ...candidateInput,
    start: snapToExisting(candidateInput.start),
    end: snapToExisting(candidateInput.end),
  };

  const candLen = wallLength(candidate.start, candidate.end);
  if (candLen < 0.05) {
    throw new GeometryError('Wall must be at least 0.05 m long.');
  }

  // Check collinear overlap against every wall on this floor
  for (const w of floorWalls) {
    if (segmentsCollinearOverlap(candidate.start, candidate.end, w.start, w.end)) {
      throw new GeometryError('Wall overlaps an existing wall collinearly.');
    }
  }

  // Collect splits for existing walls and for the candidate wall
  const workingFloorWalls: Wall[] = [...floorWalls];
  let workingOpenings: Opening[] = [...existingOpenings];
  const candidateSplitParams: { t: number; point: Vec2 }[] = [];

  // Process intersections and T-junctions against existing walls
  const splitExistingWall = (wallId: string, splitPoints: { t: number; point: Vec2 }[]) => {
    // Deduplicate and sort descending so splitting doesn't shift earlier params
    const sorted = splitPoints
      .filter((sp) => sp.t > 0 && sp.t < 1)
      .sort((a, b) => b.t - a.t);
    const deduped: { t: number; point: Vec2 }[] = [];
    for (const sp of sorted) {
      if (!deduped.some((d) => dist(d.point, sp.point) <= MERGE_EPS)) {
        deduped.push(sp);
      }
    }
    for (const sp of deduped) {
      const idx = workingFloorWalls.findIndex((w) => w.id === wallId);
      if (idx === -1) break;
      const target = workingFloorWalls[idx];
      const len = wallLength(target.start, target.end);
      const tCur = dist(target.start, sp.point) / len;
      if (tCur * len <= MERGE_EPS || (1 - tCur) * len <= MERGE_EPS) continue;
      const { wallA, wallB, updatedOpenings } = splitWallAtT(target, workingOpenings, tCur, sp.point);
      workingFloorWalls.splice(idx, 1, wallA, wallB);
      workingOpenings = updatedOpenings;
    }
  };

  for (const w of [...workingFloorWalls]) {
    const existingSplits: { t: number; point: Vec2 }[] = [];

    // 1. Candidate endpoints lying on interior of w (T-junction)
    for (const endPt of [candidate.start, candidate.end]) {
      const proj = projectPointOnSegment(endPt, w.start, w.end);
      if (proj.dist <= MERGE_EPS && dist(proj.point, w.start) > MERGE_EPS && dist(proj.point, w.end) > MERGE_EPS) {
        existingSplits.push({ t: proj.t, point: proj.point });
      }
    }

    // 2. Existing wall endpoints lying on interior of candidate (T-junction on new wall)
    for (const endPt of [w.start, w.end]) {
      const proj = projectPointOnSegment(endPt, candidate.start, candidate.end);
      if (
        proj.dist <= MERGE_EPS &&
        dist(proj.point, candidate.start) > MERGE_EPS &&
        dist(proj.point, candidate.end) > MERGE_EPS
      ) {
        candidateSplitParams.push({ t: proj.t, point: { ...endPt } });
      }
    }

    // 3. Proper crossing between candidate and w
    const inter = segmentProperIntersection(candidate.start, candidate.end, w.start, w.end);
    if (inter) {
      if (dist(inter.point, w.start) > MERGE_EPS && dist(inter.point, w.end) > MERGE_EPS) {
        existingSplits.push({ t: inter.tB, point: inter.point });
      }
      if (dist(inter.point, candidate.start) > MERGE_EPS && dist(inter.point, candidate.end) > MERGE_EPS) {
        candidateSplitParams.push({ t: inter.tA, point: inter.point });
      }
    }

    if (existingSplits.length > 0) {
      splitExistingWall(w.id, existingSplits);
    }
  }

  // Split candidate wall into clean graph edges between consecutive intersection points
  const orderedPts: Vec2[] = [candidate.start];
  const sortedCandSplits = [...candidateSplitParams].sort((a, b) => a.t - b.t);
  for (const sp of sortedCandSplits) {
    if (dist(orderedPts[orderedPts.length - 1], sp.point) > MERGE_EPS && dist(sp.point, candidate.end) > MERGE_EPS) {
      orderedPts.push(sp.point);
    }
  }
  orderedPts.push(candidate.end);

  const addedWalls: Wall[] = [];
  for (let i = 0; i < orderedPts.length - 1; i++) {
    const segStart = orderedPts[i];
    const segEnd = orderedPts[i + 1];
    if (wallLength(segStart, segEnd) < 0.05) {
      throw new GeometryError('Intersection creates a wall segment shorter than 0.05 m.');
    }
    addedWalls.push({
      ...candidate,
      id: i === 0 ? candidate.id : newId(),
      start: { ...segStart },
      end: { ...segEnd },
    });
  }

  return {
    walls: [...otherFloorWalls, ...workingFloorWalls, ...addedWalls],
    openings: workingOpenings,
    addedWallIds: addedWalls.map((w) => w.id),
  };
}

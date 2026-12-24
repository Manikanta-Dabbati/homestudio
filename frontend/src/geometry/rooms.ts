import { newId } from '../scene/ids';
import type { Room, Scene, Vec2, Wall } from '../scene/types';
import { computeWallFootprints, type WallFootprint } from './joints';
import { dist, MERGE_EPS, pointInPolygon, polygonArea, signedPolygonArea } from './vec2';

export interface RoomWallSideRef {
  wallId: string;
  side: 'left' | 'right';
}

export interface DetectedRoom {
  floorId: string;
  centerlinePolygon: Vec2[];
  interiorPolygon: Vec2[];
  netArea: number;
  anchor: Vec2;
  wallSides: RoomWallSideRef[];
}

export interface FloorTopology {
  floorId: string;
  footprints: Map<string, WallFootprint>;
  rooms: DetectedRoom[];
  outerOutline: Vec2[] | null;
  /** Maps wallId -> { left: roomIndex | null, right: roomIndex | null } */
  wallSideToRoomIndex: Map<string, { left: number | null; right: number | null }>;
}

interface VertexNode {
  key: string;
  pos: Vec2;
  outgoing: HalfEdge[];
}

interface HalfEdge {
  id: string;
  wall: Wall;
  from: string;
  to: string;
  /** Which side of wall faces the RIGHT of this directed half-edge (the interior of a CW face in y-down coords) */
  interiorWallSide: 'left' | 'right';
  angle: number;
  twinId: string;
}

function vKey(p: Vec2): string {
  return `${Math.round(p.x / MERGE_EPS)}:${Math.round(p.y / MERGE_EPS)}`;
}

/**
 * Computes a point guaranteed to lie strictly inside a simple polygon.
 * Prefers the area-weighted centroid when inside, falling back to an interior scanline midpoint.
 */
export function computeInteriorAnchor(poly: readonly Vec2[]): Vec2 {
  if (poly.length === 0) return { x: 0, y: 0 };

  // Area-weighted centroid
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const f = a.x * b.y - b.x * a.y;
    twiceArea += f;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
  }
  if (Math.abs(twiceArea) > 1e-6) {
    const centroid = { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea) };
    if (pointInPolygon(centroid, poly)) {
      return centroid;
    }
  }

  // Fallback: horizontal scanline grid inside bounding box, picking point furthest from boundary
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  let best: Vec2 = poly[0];
  let bestScore = -1;
  const steps = 12;
  for (let iy = 1; iy < steps; iy++) {
    const y = minY + ((maxY - minY) * iy) / steps;
    for (let ix = 1; ix < steps; ix++) {
      const x = minX + ((maxX - minX) * ix) / steps;
      const pt = { x, y };
      if (!pointInPolygon(pt, poly)) continue;
      let minEdgeDist = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
        const d = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
        if (d < minEdgeDist) minEdgeDist = d;
      }
      if (minEdgeDist > bestScore) {
        bestScore = minEdgeDist;
        best = pt;
      }
    }
  }
  return best;
}

function dedupeSequentialPoints(pts: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    if (out.length === 0 || dist(out[out.length - 1], p) > 1e-4) {
      out.push(p);
    }
  }
  if (out.length > 1 && dist(out[0], out[out.length - 1]) <= 1e-4) {
    out.pop();
  }
  return out;
}

/**
 * Extracts rooms and outer building outline for a single floor using planar half-edge face traversal.
 * Only `kind === 'building'` walls participate in rooms and auto slabs.
 */
export function detectFloorTopology(allFloorWalls: readonly Wall[], floorId: string): FloorTopology {
  const footprints = computeWallFootprints(allFloorWalls);
  const buildingWalls = allFloorWalls.filter((w) => w.kind === 'building');
  const wallSideToRoomIndex = new Map<string, { left: number | null; right: number | null }>();
  for (const w of allFloorWalls) {
    wallSideToRoomIndex.set(w.id, { left: null, right: null });
  }

  if (buildingWalls.length < 3) {
    return { floorId, footprints, rooms: [], outerOutline: null, wallSideToRoomIndex };
  }

  // Iteratively prune degree-1 dangling walls before face extraction
  let coreWalls = [...buildingWalls];
  let pruned = true;
  while (pruned) {
    pruned = false;
    const deg = new Map<string, number>();
    for (const w of coreWalls) {
      const ks = vKey(w.start);
      const ke = vKey(w.end);
      deg.set(ks, (deg.get(ks) ?? 0) + 1);
      deg.set(ke, (deg.get(ke) ?? 0) + 1);
    }
    const next = coreWalls.filter((w) => (deg.get(vKey(w.start)) ?? 0) >= 2 && (deg.get(vKey(w.end)) ?? 0) >= 2);
    if (next.length !== coreWalls.length) {
      coreWalls = next;
      pruned = true;
    }
  }

  if (coreWalls.length < 3) {
    return { floorId, footprints, rooms: [], outerOutline: null, wallSideToRoomIndex };
  }

  // Build vertices and directed half-edges
  const vertices = new Map<string, VertexNode>();
  const halfEdges = new Map<string, HalfEdge>();

  const getVertex = (p: Vec2): VertexNode => {
    const key = vKey(p);
    let v = vertices.get(key);
    if (!v) {
      v = { key, pos: p, outgoing: [] };
      vertices.set(key, v);
    }
    return v;
  };

  for (const w of coreWalls) {
    const vs = getVertex(w.start);
    const ve = getVertex(w.end);
    if (vs.key === ve.key) continue;

    const fwdId = `${w.id}:fwd`;
    const revId = `${w.id}:rev`;
    const fwd: HalfEdge = {
      id: fwdId,
      wall: w,
      from: vs.key,
      to: ve.key,
      // In y-down plan coords, CW bounded face lies to the RIGHT of half-edge:
      // walking start -> end, RIGHT of half-edge is wall.right.
      interiorWallSide: 'right',
      angle: Math.atan2(ve.pos.y - vs.pos.y, ve.pos.x - vs.pos.x),
      twinId: revId,
    };
    const rev: HalfEdge = {
      id: revId,
      wall: w,
      from: ve.key,
      to: vs.key,
      // walking end -> start, RIGHT of half-edge is wall.left.
      interiorWallSide: 'left',
      angle: Math.atan2(vs.pos.y - ve.pos.y, vs.pos.x - ve.pos.x),
      twinId: fwdId,
    };
    halfEdges.set(fwdId, fwd);
    halfEdges.set(revId, rev);
    vs.outgoing.push(fwd);
    ve.outgoing.push(rev);
  }

  // Sort outgoing half-edges at each vertex by ascending angle (clockwise in y-down coords)
  for (const v of vertices.values()) {
    v.outgoing.sort((a, b) => a.angle - b.angle);
  }

  const visited = new Set<string>();
  const rooms: DetectedRoom[] = [];
  let largestOuterArea = 0;
  let outerOutline: Vec2[] | null = null;

  // For each half-edge, traverse its face by turning most clockwise at each arrival vertex:
  // at vertex `to`, find `twin` in `to.outgoing`, then pick index `(idx - 1 + len) % len`.
  for (const startEdge of halfEdges.values()) {
    if (visited.has(startEdge.id)) continue;

    const cycle: HalfEdge[] = [];
    let curr: HalfEdge | undefined = startEdge;
    let guard = 0;

    while (curr && !visited.has(curr.id) && guard < 2000) {
      guard += 1;
      visited.add(curr.id);
      cycle.push(curr);

      const vTo = vertices.get(curr.to);
      if (!vTo || vTo.outgoing.length === 0) break;
      const twinIdx = vTo.outgoing.findIndex((e) => e.id === curr!.twinId);
      if (twinIdx === -1) break;
      const nextIdx = (twinIdx - 1 + vTo.outgoing.length) % vTo.outgoing.length;
      curr = vTo.outgoing[nextIdx];
      if (curr.id === startEdge.id) break;
    }

    if (cycle.length < 3) continue;

    // Ensure it closed properly
    if (cycle[cycle.length - 1].to !== cycle[0].from) continue;

    // Skip faces containing bridge edges (both an edge and its twin in same face)
    const edgeSet = new Set(cycle.map((e) => e.id));
    const cleanedCycle = cycle.filter((e) => !edgeSet.has(e.twinId));
    if (cleanedCycle.length < 3) continue;

    const centerlinePolygon = dedupeSequentialPoints(cleanedCycle.map((e) => vertices.get(e.from)!.pos));
    if (centerlinePolygon.length < 3) continue;

    const signedArea = signedPolygonArea(centerlinePolygon);

    if (signedArea > 0.5) {
      // Bounded minimal room face (CW in y-down coords -> interior is on RIGHT of each half-edge)
      const interiorPts: Vec2[] = [];
      const wallSides: RoomWallSideRef[] = [];

      for (const e of cleanedCycle) {
        const fp = footprints.get(e.wall.id);
        wallSides.push({ wallId: e.wall.id, side: e.interiorWallSide });
        if (fp) {
          if (e.interiorWallSide === 'right') {
            // Half-edge goes wall.start -> wall.end; interior corner at `from` is startRight
            interiorPts.push(fp.startRight);
          } else {
            // Half-edge goes wall.end -> wall.start; interior corner at `from` is endLeft
            interiorPts.push(fp.endLeft);
          }
        } else {
          interiorPts.push(vertices.get(e.from)!.pos);
        }
      }

      const interiorPolygon = dedupeSequentialPoints(interiorPts);
      const netArea = polygonArea(interiorPolygon);
      if (netArea > 0.5 && interiorPolygon.length >= 3) {
        const roomIdx = rooms.length;
        for (const ws of wallSides) {
          const mapEntry = wallSideToRoomIndex.get(ws.wallId);
          if (mapEntry) {
            mapEntry[ws.side] = roomIdx;
          }
        }
        rooms.push({
          floorId,
          centerlinePolygon,
          interiorPolygon,
          netArea,
          anchor: computeInteriorAnchor(interiorPolygon),
          wallSides,
        });
      }
    } else if (signedArea < -0.5) {
      // Unbounded outer face of a connected building component
      const outerPts: Vec2[] = [];
      for (const e of cleanedCycle) {
        const fp = footprints.get(e.wall.id);
        if (fp) {
          // Outer face traverses CCW around building; exterior is on RIGHT of each outer half-edge
          outerPts.push(e.interiorWallSide === 'right' ? fp.startRight : fp.endLeft);
        } else {
          outerPts.push(vertices.get(e.from)!.pos);
        }
      }
      const dedupedOuter = dedupeSequentialPoints(outerPts).reverse();
      const area = polygonArea(dedupedOuter);
      if (area > largestOuterArea && dedupedOuter.length >= 3) {
        largestOuterArea = area;
        outerOutline = dedupedOuter;
      }
    }
  }

  return { floorId, footprints, rooms, outerOutline, wallSideToRoomIndex };
}

/**
 * Reconciles stored scene.rooms against currently detected closed faces on every floor.
 * Preserves room IDs, names, and finishes via anchor matching; creates "Room N" for newly closed loops;
 * removes stored rooms whose enclosing walls were opened or deleted.
 */
export function reconcileSceneRooms(scene: Scene): void {
  const nextRooms: Room[] = [];
  let maxRoomNumber = 0;
  for (const r of scene.rooms) {
    const m = r.name.match(/^Room\s+(\d+)$/i);
    if (m) {
      maxRoomNumber = Math.max(maxRoomNumber, Number.parseInt(m[1], 10));
    }
  }

  for (const floor of scene.floors) {
    const floorWalls = scene.walls.filter((w) => w.floorId === floor.id);
    const topo = detectFloorTopology(floorWalls, floor.id);
    const existingFloorRooms = scene.rooms.filter((r) => r.floorId === floor.id);
    const usedExisting = new Set<string>();

    for (const detected of topo.rooms) {
      // Match existing room whose anchor falls inside detected interior polygon
      const matched = existingFloorRooms.find(
        (r) => !usedExisting.has(r.id) && pointInPolygon(r.anchor, detected.interiorPolygon),
      );
      if (matched) {
        usedExisting.add(matched.id);
        nextRooms.push({
          ...matched,
          anchor: detected.anchor,
        });
      } else {
        maxRoomNumber += 1;
        nextRooms.push({
          id: newId(),
          floorId: floor.id,
          name: `Room ${maxRoomNumber}`,
          anchor: detected.anchor,
          floorMaterialId: 'mat-wood-oak',
          ceilingMaterialId: 'mat-paint-white',
          ceilingHeight: null,
        });
      }
    }
  }

  scene.rooms = nextRooms;
}

/**
 * Resolves each stored Room to its live derived geometry on a given floor.
 */
export function resolveFloorRooms(
  scene: Scene,
  floorId: string,
): {
  topology: FloorTopology;
  rooms: Array<{ room: Room; detected: DetectedRoom }>;
  wallSideToRoomId: Map<string, { left: string | null; right: string | null }>;
} {
  const floorWalls = scene.walls.filter((w) => w.floorId === floorId);
  const topology = detectFloorTopology(floorWalls, floorId);
  const floorRooms = scene.rooms.filter((r) => r.floorId === floorId);
  const matchedPairs: Array<{ room: Room; detected: DetectedRoom }> = [];
  const detectedIndexToRoomId = new Map<number, string>();
  const usedRooms = new Set<string>();

  topology.rooms.forEach((detected, idx) => {
    const room = floorRooms.find((r) => !usedRooms.has(r.id) && pointInPolygon(r.anchor, detected.interiorPolygon));
    if (room) {
      usedRooms.add(room.id);
      matchedPairs.push({ room, detected });
      detectedIndexToRoomId.set(idx, room.id);
    }
  });

  const wallSideToRoomId = new Map<string, { left: string | null; right: string | null }>();
  for (const [wallId, sides] of topology.wallSideToRoomIndex.entries()) {
    wallSideToRoomId.set(wallId, {
      left: sides.left !== null ? (detectedIndexToRoomId.get(sides.left) ?? null) : null,
      right: sides.right !== null ? (detectedIndexToRoomId.get(sides.right) ?? null) : null,
    });
  }

  return { topology, rooms: matchedPairs, wallSideToRoomId };
}

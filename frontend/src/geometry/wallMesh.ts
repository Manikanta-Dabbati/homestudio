import { wallDirection, wallLeftNormal, wallLength } from '../scene/coords';
import type { Opening, Vec2, Wall } from '../scene/types';
import type { WallFootprint } from './joints';

export type Vec3 = [number, number, number];
export type WallFaceKind = 'left' | 'right' | 'top' | 'end' | 'reveal';

export interface WallQuad {
  /** 4 world-space vertices [bl, br, tr, tl] wound CCW when viewed from outside */
  vertices: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
  uvs: [Vec2, Vec2, Vec2, Vec2];
  face: WallFaceKind;
}

function computeQuadNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function makeQuad(
  bl: Vec3,
  br: Vec3,
  tr: Vec3,
  tl: Vec3,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  face: WallFaceKind,
): WallQuad {
  return {
    vertices: [bl, br, tr, tl],
    normal: computeQuadNormal(bl, br, tr),
    uvs: [
      { x: u0, y: v0 },
      { x: u1, y: v0 },
      { x: u1, y: v1 },
      { x: u0, y: v1 },
    ],
    face,
  };
}

/**
 * Generates watertight 3D wall quads with real door/window/gate/passage cutouts,
 * 4 reveal quads per opening, top face, and end caps on free ends only.
 * World coordinates follow coords.ts: X = plan.x, Y = up, Z = plan.y.
 */
export function buildWallMeshQuads(
  wall: Wall,
  footprint: WallFootprint,
  wallHeight: number,
  openings: readonly Opening[],
  elevationY: number,
): WallQuad[] {
  const quads: WallQuad[] = [];
  const len = wallLength(wall.start, wall.end);
  if (len < 1e-4 || wallHeight < 1e-4) return quads;

  const dir = wallDirection(wall.start, wall.end);
  const leftN = wallLeftNormal(wall.start, wall.end);
  const halfT = wall.thickness / 2;

  // Map a centerline distance s in [0, len] to left-face and right-face plan points.
  // At endpoints s=0 and s=len, use mitered footprint corners so walls join seamlessly.
  const leftPtAt = (s: number): Vec2 => {
    if (s <= 1e-5) return footprint.startLeft;
    if (s >= len - 1e-5) return footprint.endLeft;
    return {
      x: wall.start.x + dir.x * s + leftN.x * halfT,
      y: wall.start.y + dir.y * s + leftN.y * halfT,
    };
  };

  const rightPtAt = (s: number): Vec2 => {
    if (s <= 1e-5) return footprint.startRight;
    if (s >= len - 1e-5) return footprint.endRight;
    return {
      x: wall.start.x + dir.x * s - leftN.x * halfT,
      y: wall.start.y + dir.y * s - leftN.y * halfT,
    };
  };

  const toW = (p: Vec2, y: number): Vec3 => [p.x, y, p.y];

  // Filter & sort openings belonging to this wall
  const wallOpenings = openings
    .filter((o) => o.wallId === wall.id)
    .map((o) => ({
      opening: o,
      s0: Math.max(0.01, o.offset - o.width / 2),
      s1: Math.min(len - 0.01, o.offset + o.width / 2),
    }))
    .filter((item) => item.s1 > item.s0 + 1e-4)
    .sort((a, b) => a.s0 - b.s0);

  // Build ordered intervals across [0, len]
  interface Interval {
    s0: number;
    s1: number;
    opening: Opening | null;
  }
  const intervals: Interval[] = [];
  let cursor = 0;
  for (const item of wallOpenings) {
    if (item.s0 > cursor + 1e-4) {
      intervals.push({ s0: cursor, s1: item.s0, opening: null });
    }
    intervals.push({ s0: item.s0, s1: item.s1, opening: item.opening });
    cursor = item.s1;
  }
  if (len > cursor + 1e-4) {
    intervals.push({ s0: cursor, s1: len, opening: null });
  }

  // Emit left face (outward normal = leftN).
  // Viewing from leftN looking toward wall: right-to-left along wall is s1 -> s0 so CCW outward is [L(s1,y0), L(s0,y0), L(s0,y1), L(s1,y1)].
  const emitLeft = (s0: number, s1: number, y0: number, y1: number) => {
    if (y1 <= y0 + 1e-4 || s1 <= s0 + 1e-4) return;
    const p0 = leftPtAt(s0);
    const p1 = leftPtAt(s1);
    quads.push(
      makeQuad(
        toW(p1, elevationY + y0),
        toW(p0, elevationY + y0),
        toW(p0, elevationY + y1),
        toW(p1, elevationY + y1),
        len - s1,
        len - s0,
        y0,
        y1,
        'left',
      ),
    );
  };

  // Emit right face (outward normal = -leftN).
  // Viewing from right side looking toward wall: left-to-right is s0 -> s1 so CCW outward is [R(s0,y0), R(s1,y0), R(s1,y1), R(s0,y1)].
  const emitRight = (s0: number, s1: number, y0: number, y1: number) => {
    if (y1 <= y0 + 1e-4 || s1 <= s0 + 1e-4) return;
    const p0 = rightPtAt(s0);
    const p1 = rightPtAt(s1);
    quads.push(
      makeQuad(
        toW(p0, elevationY + y0),
        toW(p1, elevationY + y0),
        toW(p1, elevationY + y1),
        toW(p0, elevationY + y1),
        s0,
        s1,
        y0,
        y1,
        'right',
      ),
    );
  };

  for (const seg of intervals) {
    if (!seg.opening) {
      emitLeft(seg.s0, seg.s1, 0, wallHeight);
      emitRight(seg.s0, seg.s1, 0, wallHeight);
    } else {
      const o = seg.opening;
      const sillY = Math.max(0, Math.min(wallHeight, o.sill));
      const headY = Math.max(sillY, Math.min(wallHeight, o.sill + o.height));

      // Below sill
      if (sillY > 1e-4) {
        emitLeft(seg.s0, seg.s1, 0, sillY);
        emitRight(seg.s0, seg.s1, 0, sillY);
      }
      // Above head
      if (headY < wallHeight - 1e-4) {
        emitLeft(seg.s0, seg.s1, headY, wallHeight);
        emitRight(seg.s0, seg.s1, headY, wallHeight);
      }

      // 4 reveal quads inside the opening hole
      const l0 = leftPtAt(seg.s0);
      const l1 = leftPtAt(seg.s1);
      const r0 = rightPtAt(seg.s0);
      const r1 = rightPtAt(seg.s1);

      // Start jamb (faces +dir into opening)
      quads.push(
        makeQuad(
          toW(l0, elevationY + sillY),
          toW(r0, elevationY + sillY),
          toW(r0, elevationY + headY),
          toW(l0, elevationY + headY),
          0,
          wall.thickness,
          sillY,
          headY,
          'reveal',
        ),
      );
      // End jamb (faces -dir into opening)
      quads.push(
        makeQuad(
          toW(r1, elevationY + sillY),
          toW(l1, elevationY + sillY),
          toW(l1, elevationY + headY),
          toW(r1, elevationY + headY),
          0,
          wall.thickness,
          sillY,
          headY,
          'reveal',
        ),
      );
      // Head reveal (faces -Y downward into opening)
      quads.push(
        makeQuad(
          toW(l0, elevationY + headY),
          toW(r0, elevationY + headY),
          toW(r1, elevationY + headY),
          toW(l1, elevationY + headY),
          0,
          wall.thickness,
          seg.s0,
          seg.s1,
          'reveal',
        ),
      );
      // Sill reveal (faces +Y upward into opening; emitted even when sill=0 as threshold strip or when sill>0)
      if (sillY > 1e-4) {
        quads.push(
          makeQuad(
            toW(r0, elevationY + sillY),
            toW(l0, elevationY + sillY),
            toW(l1, elevationY + sillY),
            toW(r1, elevationY + sillY),
            0,
            wall.thickness,
            seg.s0,
            seg.s1,
            'reveal',
          ),
        );
      }
    }
  }

  // Top face (faces +Y upward)
  quads.push(
    makeQuad(
      toW(footprint.startRight, elevationY + wallHeight),
      toW(footprint.endRight, elevationY + wallHeight),
      toW(footprint.endLeft, elevationY + wallHeight),
      toW(footprint.startLeft, elevationY + wallHeight),
      0,
      len,
      0,
      wall.thickness,
      'top',
    ),
  );

  // End caps at free ends only
  if (footprint.startCapped) {
    quads.push(
      makeQuad(
        toW(footprint.startLeft, elevationY),
        toW(footprint.startRight, elevationY),
        toW(footprint.startRight, elevationY + wallHeight),
        toW(footprint.startLeft, elevationY + wallHeight),
        0,
        wall.thickness,
        0,
        wallHeight,
        'end',
      ),
    );
  }
  if (footprint.endCapped) {
    quads.push(
      makeQuad(
        toW(footprint.endRight, elevationY),
        toW(footprint.endLeft, elevationY),
        toW(footprint.endLeft, elevationY + wallHeight),
        toW(footprint.endRight, elevationY + wallHeight),
        0,
        wall.thickness,
        0,
        wallHeight,
        'end',
      ),
    );
  }

  return quads;
}

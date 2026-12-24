import { degToRad } from '../scene/coords';
import type { Roof, Vec2, Wall } from '../scene/types';
import { computeWallFootprints } from './joints';
import type { Vec3 } from './wallMesh';

export type RoofPartTag = 'surface' | 'gable' | 'fascia';

export interface RoofTriangle {
  vertices: [Vec3, Vec3, Vec3];
  normal: Vec3;
  uvs: [Vec2, Vec2, Vec2];
  tag: RoofPartTag;
}

export interface RoofBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function resolveRoofBounds(roof: Roof, floorWalls: readonly Wall[]): RoofBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  if (roof.footprint.mode === 'rect') {
    minX = roof.footprint.x;
    maxX = roof.footprint.x + roof.footprint.width;
    minY = roof.footprint.y;
    maxY = roof.footprint.y + roof.footprint.depth;
  } else {
    const building = floorWalls.filter((w) => w.floorId === roof.floorId && w.kind === 'building');
    if (building.length === 0) return null;
    const fps = computeWallFootprints(building);
    for (const fp of fps.values()) {
      for (const p of fp.polygon) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
  }

  if (!Number.isFinite(minX) || maxX - minX < 0.2 || maxY - minY < 0.2) return null;

  return {
    minX: minX - roof.overhang,
    maxX: maxX + roof.overhang,
    minY: minY - roof.overhang,
    maxY: maxY + roof.overhang,
  };
}

function triNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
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

function pushTri(out: RoofTriangle[], a: Vec3, b: Vec3, c: Vec3, tag: RoofPartTag): void {
  const n = triNormal(a, b, c);
  // World-space planar UVs in meters
  const projUv = (v: Vec3): Vec2 =>
    Math.abs(n[1]) > 0.4 ? { x: v[0], y: v[2] } : Math.abs(n[0]) > 0.5 ? { x: v[2], y: v[1] } : { x: v[0], y: v[1] };
  out.push({
    vertices: [a, b, c],
    normal: n,
    uvs: [projUv(a), projUv(b), projUv(c)],
    tag,
  });
}

function pushQuad(out: RoofTriangle[], a: Vec3, b: Vec3, c: Vec3, d: Vec3, tag: RoofPartTag): void {
  pushTri(out, a, b, c, tag);
  pushTri(out, a, c, d, tag);
}

/**
 * Generates parametric roof triangles (gable, hip, shed, flat) tagged as surface | gable | fascia.
 */
export function buildRoofTriangles(roof: Roof, floorWalls: readonly Wall[], baseElevationY: number): RoofTriangle[] {
  const bounds = resolveRoofBounds(roof, floorWalls);
  if (!bounds) return [];

  const { minX, maxX, minY, maxY } = bounds;
  const width = maxX - minX;
  const depth = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const y0 = baseElevationY;
  const t = Math.max(0.08, roof.thickness);
  const tris: RoofTriangle[] = [];

  if (roof.type === 'flat' || roof.pitchDeg < 0.5) {
    const yTop = y0 + t;
    // Top roof deck
    pushQuad(tris, [minX, yTop, maxY], [maxX, yTop, maxY], [maxX, yTop, minY], [minX, yTop, minY], 'surface');
    // Bottom soffit
    pushQuad(tris, [minX, y0, minY], [maxX, y0, minY], [maxX, y0, maxY], [minX, y0, maxY], 'fascia');
    // Parapet / fascia perimeter (0.25m high parapet lip)
    const yParapet = yTop + 0.22;
    pushQuad(tris, [minX, y0, maxY], [maxX, y0, maxY], [maxX, yParapet, maxY], [minX, yParapet, maxY], 'fascia');
    pushQuad(tris, [maxX, y0, minY], [minX, y0, minY], [minX, yParapet, minY], [maxX, yParapet, minY], 'fascia');
    pushQuad(tris, [maxX, y0, maxY], [maxX, y0, minY], [maxX, yParapet, minY], [maxX, yParapet, maxY], 'fascia');
    pushQuad(tris, [minX, y0, minY], [minX, y0, maxY], [minX, yParapet, maxY], [minX, yParapet, minY], 'fascia');
    return tris;
  }

  const tanPitch = Math.tan(degToRad(Math.min(65, Math.max(2, roof.pitchDeg))));
  const ridgeAlongX = roof.ridgeAxis === 'x' || (roof.ridgeAxis === 'auto' && width >= depth);

  if (roof.type === 'gable') {
    const halfSpan = (ridgeAlongX ? depth : width) / 2;
    const rise = halfSpan * tanPitch;
    const yPeak = y0 + t + rise;
    const yEave = y0 + t;

    if (ridgeAlongX) {
      // Ridge runs along X from minX..maxX at Z=cy
      const r0: Vec3 = [minX, yPeak, cy];
      const r1: Vec3 = [maxX, yPeak, cy];
      // South slope (+Z)
      pushQuad(tris, [minX, yEave, maxY], [maxX, yEave, maxY], r1, r0, 'surface');
      // North slope (-Z)
      pushQuad(tris, [maxX, yEave, minY], [minX, yEave, minY], r0, r1, 'surface');
      // West gable triangle (-X)
      pushTri(tris, [minX, yEave, minY], [minX, yEave, maxY], r0, 'gable');
      // East gable triangle (+X)
      pushTri(tris, [maxX, yEave, maxY], [maxX, yEave, minY], r1, 'gable');
    } else {
      // Ridge runs along Z from minY..maxY at X=cx
      const r0: Vec3 = [cx, yPeak, minY];
      const r1: Vec3 = [cx, yPeak, maxY];
      // East slope (+X)
      pushQuad(tris, [maxX, yEave, maxY], [maxX, yEave, minY], r0, r1, 'surface');
      // West slope (-X)
      pushQuad(tris, [minX, yEave, minY], [minX, yEave, maxY], r1, r0, 'surface');
      // North gable (-Z)
      pushTri(tris, [maxX, yEave, minY], [minX, yEave, minY], r0, 'gable');
      // South gable (+Z)
      pushTri(tris, [minX, yEave, maxY], [maxX, yEave, maxY], r1, 'gable');
    }

    // Perimeter fascia & underside soffit
    pushQuad(tris, [minX, y0, maxY], [maxX, y0, maxY], [maxX, yEave, maxY], [minX, yEave, maxY], 'fascia');
    pushQuad(tris, [maxX, y0, minY], [minX, y0, minY], [minX, yEave, minY], [maxX, yEave, minY], 'fascia');
    pushQuad(tris, [maxX, y0, maxY], [maxX, y0, minY], [maxX, yEave, minY], [maxX, yEave, maxY], 'fascia');
    pushQuad(tris, [minX, y0, minY], [minX, y0, maxY], [minX, yEave, maxY], [minX, yEave, minY], 'fascia');
    pushQuad(tris, [minX, y0, minY], [maxX, y0, minY], [maxX, y0, maxY], [minX, y0, maxY], 'fascia');
    return tris;
  }

  if (roof.type === 'hip') {
    const shortSpan = Math.min(width, depth);
    const halfSpan = shortSpan / 2;
    const rise = halfSpan * tanPitch;
    const yEave = y0 + t;
    const yPeak = yEave + rise;

    const sw: Vec3 = [minX, yEave, maxY];
    const se: Vec3 = [maxX, yEave, maxY];
    const ne: Vec3 = [maxX, yEave, minY];
    const nw: Vec3 = [minX, yEave, minY];

    if (Math.abs(width - depth) < 0.05) {
      // Pyramid hip roof
      const apex: Vec3 = [cx, yPeak, cy];
      pushTri(tris, sw, se, apex, 'surface');
      pushTri(tris, se, ne, apex, 'surface');
      pushTri(tris, ne, nw, apex, 'surface');
      pushTri(tris, nw, sw, apex, 'surface');
    } else if (width > depth) {
      const r0: Vec3 = [minX + halfSpan, yPeak, cy];
      const r1: Vec3 = [maxX - halfSpan, yPeak, cy];
      pushQuad(tris, sw, se, r1, r0, 'surface');
      pushQuad(tris, ne, nw, r0, r1, 'surface');
      pushTri(tris, se, ne, r1, 'surface');
      pushTri(tris, nw, sw, r0, 'surface');
    } else {
      const r0: Vec3 = [cx, yPeak, minY + halfSpan];
      const r1: Vec3 = [cx, yPeak, maxY - halfSpan];
      pushQuad(tris, se, ne, r0, r1, 'surface');
      pushQuad(tris, nw, sw, r1, r0, 'surface');
      pushTri(tris, sw, se, r1, 'surface');
      pushTri(tris, ne, nw, r0, 'surface');
    }

    pushQuad(tris, [minX, y0, maxY], [maxX, y0, maxY], se, sw, 'fascia');
    pushQuad(tris, [maxX, y0, minY], [minX, y0, minY], nw, ne, 'fascia');
    pushQuad(tris, [maxX, y0, maxY], [maxX, y0, minY], ne, se, 'fascia');
    pushQuad(tris, [minX, y0, minY], [minX, y0, maxY], sw, nw, 'fascia');
    pushQuad(tris, [minX, y0, minY], [maxX, y0, minY], [maxX, y0, maxY], [minX, y0, maxY], 'fascia');
    return tris;
  }

  // Shed roof: slopes upward across the shorter dimension (or according to ridgeAxis)
  const yEave = y0 + t;
  if (ridgeAlongX) {
    // High along north (minY), low along south (maxY)
    const yHigh = yEave + depth * tanPitch;
    const sw: Vec3 = [minX, yEave, maxY];
    const se: Vec3 = [maxX, yEave, maxY];
    const ne: Vec3 = [maxX, yHigh, minY];
    const nw: Vec3 = [minX, yHigh, minY];
    pushQuad(tris, sw, se, ne, nw, 'surface');
    pushQuad(tris, [maxX, y0, minY], [minX, y0, minY], nw, ne, 'gable');
    pushTri(tris, [minX, yEave, minY], sw, nw, 'gable');
    pushTri(tris, se, [maxX, yEave, minY], ne, 'gable');
  } else {
    // High along west (minX), low along east (maxX)
    const yHigh = yEave + width * tanPitch;
    const sw: Vec3 = [minX, yHigh, maxY];
    const se: Vec3 = [maxX, yEave, maxY];
    const ne: Vec3 = [maxX, yEave, minY];
    const nw: Vec3 = [minX, yHigh, minY];
    pushQuad(tris, sw, se, ne, nw, 'surface');
    pushQuad(tris, [minX, y0, minY], [minX, y0, maxY], sw, nw, 'gable');
    pushTri(tris, [minX, yEave, maxY], se, sw, 'gable');
    pushTri(tris, ne, [minX, yEave, minY], nw, 'gable');
  }

  pushQuad(tris, [minX, y0, maxY], [maxX, y0, maxY], [maxX, yEave, maxY], [minX, yEave, maxY], 'fascia');
  pushQuad(tris, [maxX, y0, minY], [minX, y0, minY], [minX, yEave, minY], [maxX, yEave, minY], 'fascia');
  pushQuad(tris, [maxX, y0, maxY], [maxX, y0, minY], [maxX, yEave, minY], [maxX, yEave, maxY], 'fascia');
  pushQuad(tris, [minX, y0, minY], [minX, y0, maxY], [minX, yEave, maxY], [minX, yEave, minY], 'fascia');
  pushQuad(tris, [minX, y0, minY], [maxX, y0, minY], [maxX, y0, maxY], [minX, y0, maxY], 'fascia');
  return tris;
}

export function computeRoofSurfaceArea(tris: readonly RoofTriangle[]): number {
  let area = 0;
  for (const t of tris) {
    if (t.tag !== 'surface') continue;
    const [a, b, c] = t.vertices;
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    area += 0.5 * Math.hypot(cx, cy, cz);
  }
  return area;
}

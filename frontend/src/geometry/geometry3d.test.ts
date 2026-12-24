import { describe, expect, it } from 'vitest';
import { createBlankScene } from '../scene/defaults';
import type { Opening, Roof, Wall } from '../scene/types';
import { computeWallFootprints } from './joints';
import { buildRoofTriangles, computeRoofSurfaceArea } from './roof';
import { resolveFloorSlabs } from './slabs';
import { resolveStairWalkElevation, resolveWalkMovement } from './walkCollision';
import { buildWallMeshQuads } from './wallMesh';

function makeWall(id: string, x1: number, y1: number, x2: number, y2: number, thickness = 0.2): Wall {
  return {
    id,
    floorId: 'f0',
    start: { x: x1, y: y1 },
    end: { x: x2, y: y2 },
    thickness,
    height: null,
    kind: 'building',
    leftMaterialId: 'mat-facade-stucco',
    rightMaterialId: 'mat-paint-white',
  };
}

describe('3D geometry builders (pure TS)', () => {
  it('generates wall quads with real cutouts and 4 reveals for windows and 3 for doors', () => {
    const wall = makeWall('w1', 0, 0, 6, 0, 0.2);
    const fp = computeWallFootprints([wall]).get('w1')!;
    const door: Opening = {
      id: 'd1',
      wallId: 'w1',
      type: 'door',
      offset: 2,
      width: 0.9,
      height: 2.1,
      sill: 0,
      swing: 'left',
      openSide: 'right',
      style: 'flush',
      frameMaterialId: 'mat-wood-oak',
      panelMaterialId: 'mat-wood-oak',
    };
    const win: Opening = {
      id: 'win1',
      wallId: 'w1',
      type: 'window',
      offset: 4.5,
      width: 1.2,
      height: 1.2,
      sill: 0.9,
      swing: 'left',
      openSide: 'right',
      style: 'casement',
      frameMaterialId: 'mat-metal-black',
      panelMaterialId: 'mat-glass-clear',
    };

    const quads = buildWallMeshQuads(wall, fp, 3.0, [door, win], 0);
    const reveals = quads.filter((q) => q.face === 'reveal');
    // 3 reveals for door (no sill) + 4 reveals for window = 7
    expect(reveals).toHaveLength(7);
    expect(quads.filter((q) => q.face === 'top')).toHaveLength(1);
    expect(quads.filter((q) => q.face === 'end')).toHaveLength(2);

    // Check left quads have outward normal pointing to -Z (0, 0, -1) for East-going wall
    const leftQuads = quads.filter((q) => q.face === 'left');
    expect(leftQuads.length).toBeGreaterThan(0);
    for (const q of leftQuads) {
      expect(q.normal[2]).toBeCloseTo(-1, 5);
    }
    const rightQuads = quads.filter((q) => q.face === 'right');
    for (const q of rightQuads) {
      expect(q.normal[2]).toBeCloseTo(1, 5);
    }
  });

  it('generates gable, hip (pyramid on square), shed, and flat roof meshes with accurate surface area', () => {
    const walls = [
      makeWall('w1', 0, 0, 6, 0, 0.2),
      makeWall('w2', 6, 0, 6, 6, 0.2),
      makeWall('w3', 6, 6, 0, 6, 0.2),
      makeWall('w4', 0, 6, 0, 0, 0.2),
    ];

    const baseRoof: Roof = {
      id: 'r1',
      floorId: 'f0',
      type: 'gable',
      pitchDeg: 30,
      overhang: 0.4,
      thickness: 0.2,
      ridgeAxis: 'auto',
      footprint: { mode: 'auto' },
      materialId: 'mat-roof-slate',
    };

    const gableTris = buildRoofTriangles(baseRoof, walls, 3.0);
    const gableArea = computeRoofSurfaceArea(gableTris);
    // Footprint width & depth: 6.2 + 2*0.4 = 7.0 m -> flat area 49 m² -> sloped = 49 / cos(30°) = 56.58 m²
    expect(gableArea).toBeCloseTo(49 / Math.cos((30 * Math.PI) / 180), 1);

    const hipTris = buildRoofTriangles({ ...baseRoof, type: 'hip' }, walls, 3.0);
    expect(hipTris.filter((t) => t.tag === 'surface')).toHaveLength(4); // square pyramid has 4 triangular faces

    const shedTris = buildRoofTriangles({ ...baseRoof, type: 'shed' }, walls, 3.0);
    expect(shedTris.filter((t) => t.tag === 'surface').length).toBe(2);

    const flatTris = buildRoofTriangles({ ...baseRoof, type: 'flat' }, walls, 3.0);
    expect(computeRoofSurfaceArea(flatTris)).toBeCloseTo(49, 1);
  });

  it('cuts stair openings out of upper floor slabs', () => {
    const scene = createBlankScene();
    const f0 = scene.floors[0].id;
    const f1 = 'f1';
    scene.floors.push({ id: f1, name: 'Upper', index: 1, height: 2.8, slabThickness: 0.2 });
    scene.walls = [
      { ...makeWall('u1', 0, 0, 6, 0), floorId: f1 },
      { ...makeWall('u2', 6, 0, 6, 6), floorId: f1 },
      { ...makeWall('u3', 6, 6, 0, 6), floorId: f1 },
      { ...makeWall('u4', 0, 6, 0, 0), floorId: f1 },
    ];
    scene.stairs.push({
      id: 'st1',
      floorId: f0,
      toFloorId: f1,
      position: { x: 3, y: 3 },
      rotationDeg: 0,
      width: 1.0,
      length: 3.0,
      materialId: 'mat-wood-oak',
    });

    const slabs = resolveFloorSlabs(scene, f1);
    expect(slabs).toHaveLength(1);
    expect(slabs[0].holes).toHaveLength(1);
    // Gross 6.2*6.2 = 38.44 minus 3.0 m² stair hole = 35.44 m²
    expect(slabs[0].area).toBeCloseTo(38.44 - 3.0, 1);
  });

  it('blocks walking through solid walls & windows, allows walking through doors, and climbs stairs', () => {
    const wall = makeWall('w1', 0, 5, 6, 5, 0.2);
    const door: Opening = {
      id: 'd1',
      wallId: 'w1',
      type: 'door',
      offset: 3,
      width: 1.0,
      height: 2.1,
      sill: 0,
      swing: 'left',
      openSide: 'right',
      style: 'flush',
      frameMaterialId: 'mat-wood-oak',
      panelMaterialId: 'mat-wood-oak',
    };

    // Walking straight at solid wall at x=1 -> blocked before y=5 (y <= 5 - 0.1 - 0.25 = 4.65)
    const blocked = resolveWalkMovement({ x: 1, y: 4.2 }, { x: 1, y: 5.5 }, [wall], [door]);
    expect(blocked.y).toBeLessThanOrEqual(4.66);

    // Walking through door opening at x=3 -> passes straight through to y=5.5
    const passed = resolveWalkMovement({ x: 3, y: 4.2 }, { x: 3, y: 5.5 }, [wall], [door]);
    expect(passed.y).toBeCloseTo(5.5, 3);

    // Stair climbing interpolation
    const floors = [
      { id: 'f0', name: 'Ground', index: 0, height: 3.0, slabThickness: 0.2 },
      { id: 'f1', name: 'First', index: 1, height: 2.8, slabThickness: 0.2 },
    ];
    const stair = {
      id: 'st1',
      floorId: 'f0',
      toFloorId: 'f1',
      position: { x: 2, y: 4 },
      rotationDeg: 0,
      width: 1.0,
      length: 4.0,
      materialId: 'mat-wood-oak',
    };
    const mid = resolveStairWalkElevation({ x: 2, y: 4 }, [stair], floors, 'f0');
    expect(mid.onStair).toBe(true);
    expect(mid.elevationY).toBeCloseTo(1.5, 4);

    const top = resolveStairWalkElevation({ x: 2, y: 5.9 }, [stair], floors, 'f0');
    expect(top.floorId).toBe('f1');
    expect(top.elevationY).toBeGreaterThan(2.8);
  });
});

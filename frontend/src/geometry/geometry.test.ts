import { describe, expect, it } from 'vitest';
import { createBlankScene } from '../scene/defaults';
import type { Opening, Wall } from '../scene/types';
import { computeWallFootprints } from './joints';
import { clampOpeningOffset, validateOpeningOnWall } from './openings';
import { detectFloorTopology, reconcileSceneRooms } from './rooms';
import { snapPlanPoint } from './snap';
import { computeStairMetrics, stairFootprintPolygon } from './stairs';
import { pointInPolygon } from './vec2';
import {
  GeometryError,
  insertWallIntoGraph,
  joinTwoWalls,
  polygonSelfIntersects,
  splitWallAtT,
} from './walls';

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

function makeDoor(id: string, wallId: string, offset: number, width = 0.9): Opening {
  return {
    id,
    wallId,
    type: 'door',
    offset,
    width,
    height: 2.1,
    sill: 0,
    swing: 'left',
    openSide: 'right',
    style: 'flush',
    frameMaterialId: 'mat-wood-oak',
    panelMaterialId: 'mat-wood-oak',
  };
}

describe('wall-graph operations', () => {
  it('splits both walls at an X-crossing and preserves openings on sub-segments', () => {
    const w1 = makeWall('w1', 0, 2, 6, 2);
    const door = makeDoor('d1', 'w1', 1.2, 0.9);
    const w2 = makeWall('w2', 3, 0, 3, 4);

    const res = insertWallIntoGraph([w1], [door], w2);
    expect(res.walls).toHaveLength(4);
    expect(res.openings).toHaveLength(1);
    expect(res.openings[0].offset).toBeCloseTo(1.2, 5);
  });

  it('splits existing wall at a T-junction and shifts openings on the second half', () => {
    const host = makeWall('w1', 0, 0, 8, 0);
    const door = makeDoor('d1', 'w1', 6, 0.9);
    const branch = makeWall('w2', 4, 0, 4, 3);

    const res = insertWallIntoGraph([host], [door], branch);
    expect(res.walls).toHaveLength(3);
    const secondHalf = res.walls.find((w) => w.start.x === 4 && w.end.x === 8)!;
    expect(secondHalf).toBeDefined();
    expect(res.openings[0].wallId).toBe(secondHalf.id);
    expect(res.openings[0].offset).toBeCloseTo(2, 5);
  });

  it('rejects collinear wall overlaps > 1 mm', () => {
    const w1 = makeWall('w1', 0, 0, 4, 0);
    const wOverlap = makeWall('w2', 2, 0, 6, 0);
    expect(() => insertWallIntoGraph([w1], [], wOverlap)).toThrow(GeometryError);
  });

  it('splits and joins walls while preserving openings', () => {
    const w1 = makeWall('w1', 0, 0, 8, 0);
    const d1 = makeDoor('d1', 'w1', 2, 0.9);
    const d2 = makeDoor('d2', 'w1', 6, 0.9);

    const split = splitWallAtT(w1, [d1, d2], 0.5);
    expect(split.updatedOpenings.find((o) => o.id === 'd1')!.wallId).toBe(split.wallA.id);
    expect(split.updatedOpenings.find((o) => o.id === 'd2')!.wallId).toBe(split.wallB.id);
    expect(split.updatedOpenings.find((o) => o.id === 'd2')!.offset).toBeCloseTo(2, 5);

    const joined = joinTwoWalls([split.wallA, split.wallB], split.updatedOpenings, split.wallA.id, split.wallB.id);
    expect(joined.walls).toHaveLength(1);
    expect(joined.openings.find((o) => o.id === 'd2')!.offset).toBeCloseTo(6, 5);
  });

  it('rejects splitting directly through an opening', () => {
    const w1 = makeWall('w1', 0, 0, 6, 0);
    const d1 = makeDoor('d1', 'w1', 3, 1.0);
    expect(() => splitWallAtT(w1, [d1], 0.5)).toThrow(GeometryError);
  });

  it('detects self-intersecting polygons (bowtie) and accepts simple L-shapes', () => {
    const bowtie = [
      { x: 0, y: 0 },
      { x: 4, y: 4 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ];
    expect(polygonSelfIntersects(bowtie)).toBe(true);

    const lShape = [
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 6 },
      { x: 0, y: 6 },
    ];
    expect(polygonSelfIntersects(lShape)).toBe(false);
  });
});

describe('miter joints and half-edge room detection', () => {
  it('computes exact 18.24 m² net area for a 4x5 centerline room with 0.2 m walls', () => {
    const walls = [
      makeWall('w1', 0, 0, 4, 0, 0.2),
      makeWall('w2', 4, 0, 4, 5, 0.2),
      makeWall('w3', 4, 5, 0, 5, 0.2),
      makeWall('w4', 0, 5, 0, 0, 0.2),
    ];

    const footprints = computeWallFootprints(walls);
    expect(footprints.get('w1')!.startCapped).toBe(false);
    expect(footprints.get('w1')!.startRight.x).toBeCloseTo(0.1, 5);
    expect(footprints.get('w1')!.startRight.y).toBeCloseTo(0.1, 5);

    const topo = detectFloorTopology(walls, 'f0');
    expect(topo.rooms).toHaveLength(1);
    expect(topo.rooms[0].netArea).toBeCloseTo(18.24, 2);
    expect(pointInPolygon(topo.rooms[0].anchor, topo.rooms[0].interiorPolygon)).toBe(true);
    expect(topo.outerOutline).not.toBeNull();
  });

  it('ignores dangling spur walls while detecting the enclosing room', () => {
    const walls = [
      makeWall('w1', 0, 0, 4, 0, 0.2),
      makeWall('w2', 4, 0, 4, 5, 0.2),
      makeWall('w3', 4, 5, 0, 5, 0.2),
      makeWall('w4', 0, 5, 0, 0, 0.2),
      // Dangling wall sticking outward from corner (4, 0)
      makeWall('w5', 4, 0, 6, 0, 0.2),
    ];
    const topo = detectFloorTopology(walls, 'f0');
    expect(topo.rooms).toHaveLength(1);
    expect(topo.rooms[0].netArea).toBeCloseTo(18.24, 2);
  });

  it('detects an L-shaped concave room with anchor strictly inside', () => {
    const walls = [
      makeWall('w1', 0, 0, 6, 0, 0.2),
      makeWall('w2', 6, 0, 6, 3, 0.2),
      makeWall('w3', 6, 3, 3, 3, 0.2),
      makeWall('w4', 3, 3, 3, 6, 0.2),
      makeWall('w5', 3, 6, 0, 6, 0.2),
      makeWall('w6', 0, 6, 0, 0, 0.2),
    ];
    const topo = detectFloorTopology(walls, 'f0');
    expect(topo.rooms).toHaveLength(1);
    expect(pointInPolygon(topo.rooms[0].anchor, topo.rooms[0].interiorPolygon)).toBe(true);
    // Gross L-area is 6*3 + 3*3 = 27; subtracting wall half-thickness perimeter (~24 * 0.1 = 2.4) gives ~24.64
    expect(topo.rooms[0].netArea).toBeGreaterThan(24.4);
    expect(topo.rooms[0].netArea).toBeLessThan(24.9);
  });

  it('detects two adjacent rooms separated by a shared wall with proper wall-side ownership', () => {
    const walls = [
      // Room 1: 0..4 x 0..5, Room 2: 4..8 x 0..5
      makeWall('top1', 0, 0, 4, 0, 0.2),
      makeWall('top2', 4, 0, 8, 0, 0.2),
      makeWall('right', 8, 0, 8, 5, 0.2),
      makeWall('bot2', 8, 5, 4, 5, 0.2),
      makeWall('bot1', 4, 5, 0, 5, 0.2),
      makeWall('left', 0, 5, 0, 0, 0.2),
      makeWall('shared', 4, 0, 4, 5, 0.2),
    ];
    const topo = detectFloorTopology(walls, 'f0');
    expect(topo.rooms).toHaveLength(2);
    expect(topo.rooms[0].netArea).toBeCloseTo(18.24, 2);
    expect(topo.rooms[1].netArea).toBeCloseTo(18.24, 2);

    // Shared wall has a room on BOTH sides; exterior top1 has room on right only (left is exterior null)
    const sharedSides = topo.wallSideToRoomIndex.get('shared')!;
    expect(sharedSides.left).not.toBeNull();
    expect(sharedSides.right).not.toBeNull();
    expect(sharedSides.left).not.toBe(sharedSides.right);

    const top1Sides = topo.wallSideToRoomIndex.get('top1')!;
    expect(top1Sides.left).toBeNull(); // exterior
    expect(top1Sides.right).not.toBeNull(); // interior
  });

  it('reconciles room names across edits and deletes rooms when wall is removed', () => {
    const scene = createBlankScene();
    const fid = scene.floors[0].id;
    scene.walls = [
      { ...makeWall('w1', 0, 0, 4, 0), floorId: fid },
      { ...makeWall('w2', 4, 0, 4, 5), floorId: fid },
      { ...makeWall('w3', 4, 5, 0, 5), floorId: fid },
      { ...makeWall('w4', 0, 5, 0, 0), floorId: fid },
    ];
    reconcileSceneRooms(scene);
    expect(scene.rooms).toHaveLength(1);
    scene.rooms[0].name = 'Living Room';

    // Move wall slightly — room identity and name persist
    scene.walls[1].start.x = 5;
    scene.walls[1].end.x = 5;
    scene.walls[0].end.x = 5;
    scene.walls[2].start.x = 5;
    reconcileSceneRooms(scene);
    expect(scene.rooms).toHaveLength(1);
    expect(scene.rooms[0].name).toBe('Living Room');

    // Remove one wall — room disappears
    scene.walls.pop();
    reconcileSceneRooms(scene);
    expect(scene.rooms).toHaveLength(0);
  });
});

describe('snapping, openings, and stairs', () => {
  it('prioritizes endpoint over midpoint and grid', () => {
    const walls = [makeWall('w1', 1, 1, 5, 1)];
    const nearEnd = snapPlanPoint({ x: 1.05, y: 1.04 }, { walls, zoom: 50, gridStep: 0.5, snapEnabled: true });
    expect(nearEnd.kind).toBe('endpoint');
    expect(nearEnd.point).toEqual({ x: 1, y: 1 });

    const nearMid = snapPlanPoint({ x: 3.04, y: 1.03 }, { walls, zoom: 50, gridStep: 0.5, snapEnabled: true });
    expect(nearMid.kind).toBe('midpoint');
    expect(nearMid.point).toEqual({ x: 3, y: 1 });

    const onGrid = snapPlanPoint({ x: 8.12, y: 7.88 }, { walls, zoom: 50, gridStep: 0.5, snapEnabled: true });
    expect(onGrid.kind).toBe('grid');
    expect(onGrid.point).toEqual({ x: 8, y: 8 });
  });

  it('validates opening margins, sill, height, and non-overlap', () => {
    const wall = makeWall('w1', 0, 0, 4, 0, 0.2);
    const floor = { id: 'f0', name: 'Ground', index: 0, height: 3, slabThickness: 0.2 };
    const d1 = makeDoor('d1', 'w1', 2, 0.9);
    expect(() => validateOpeningOnWall(d1, wall, floor, [d1])).not.toThrow();

    // Door wider than wall
    expect(() => clampOpeningOffset(wall, 4.0, 2)).toThrow(GeometryError);

    // Overlapping second door
    const d2 = makeDoor('d2', 'w1', 2.4, 0.9);
    expect(() => validateOpeningOnWall(d2, wall, floor, [d1, d2])).toThrow(GeometryError);
  });

  it('computes stair risers, tread depth warning, and 4-corner footprint', () => {
    const floor = { id: 'f0', name: 'Ground', index: 0, height: 3.0, slabThickness: 0.2 };
    const shortStair = {
      id: 'st1',
      floorId: 'f0',
      toFloorId: 'f1',
      position: { x: 5, y: 5 },
      rotationDeg: 0,
      width: 1.0,
      length: 3.0,
      materialId: 'mat-wood-oak',
    };
    const m = computeStairMetrics(shortStair, floor);
    expect(m.risers).toBe(17); // ceil(3.0 / 0.18) = 17
    expect(m.treadDepth).toBeCloseTo(3.0 / 17, 4);
    expect(m.warning).not.toBeNull();

    const fp = stairFootprintPolygon(shortStair);
    expect(fp).toHaveLength(4);
    expect(fp[0]).toEqual({ x: 4.5, y: 3.5 });
    expect(fp[2]).toEqual({ x: 5.5, y: 6.5 });
  });
});

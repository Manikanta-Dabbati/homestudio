import { describe, expect, it } from 'vitest';
import {
  degToRad,
  floorElevation,
  planDegToWorldYaw,
  planToWorld,
  wallLeftNormal,
  wallRightNormal,
  worldToPlan,
  worldYawToPlanDeg,
} from './coords';

describe('coords', () => {
  it('maps plan (x,y) to Three.js world (x, elevation, y) and back', () => {
    const world = planToWorld({ x: 3.5, y: 7.25 }, 2.8);
    expect(world).toEqual([3.5, 2.8, 7.25]);
    expect(worldToPlan(world)).toEqual({ x: 3.5, y: 7.25 });
  });

  it('converts clockwise plan rotationDeg to negative world yaw radians', () => {
    expect(planDegToWorldYaw(90)).toBeCloseTo(-degToRad(90), 8);
    expect(worldYawToPlanDeg(planDegToWorldYaw(45))).toBeCloseTo(45, 8);
  });

  it('computes visual left normal in y-down plan coordinates', () => {
    // Walking east (+x): visual left is north (-y)
    const eastLeft = wallLeftNormal({ x: 0, y: 0 }, { x: 5, y: 0 });
    expect(eastLeft.x).toBeCloseTo(0, 8);
    expect(eastLeft.y).toBeCloseTo(-1, 8);

    // Walking south (+y): visual left is east (+x)
    const southLeft = wallLeftNormal({ x: 0, y: 0 }, { x: 0, y: 4 });
    expect(southLeft.x).toBeCloseTo(1, 8);
    expect(southLeft.y).toBeCloseTo(0, 8);

    const eastRight = wallRightNormal({ x: 0, y: 0 }, { x: 5, y: 0 });
    expect(eastRight.x).toBeCloseTo(0, 8);
    expect(eastRight.y).toBeCloseTo(1, 8);
  });

  it('computes floor elevation as sum of lower floor heights', () => {
    const floors = [
      { id: 'f0', name: 'Ground', index: 0, height: 3.1, slabThickness: 0.2 },
      { id: 'f1', name: 'First', index: 1, height: 2.8, slabThickness: 0.2 },
      { id: 'f2', name: 'Attic', index: 2, height: 2.5, slabThickness: 0.2 },
    ];
    expect(floorElevation(floors, 'f0')).toBeCloseTo(0, 8);
    expect(floorElevation(floors, 'f1')).toBeCloseTo(3.1, 8);
    expect(floorElevation(floors, 'f2')).toBeCloseTo(5.9, 8);
  });
});

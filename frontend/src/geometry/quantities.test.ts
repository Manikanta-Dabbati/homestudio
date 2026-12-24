import { describe, expect, it } from 'vitest';
import { addOpeningCommand } from '../editor/commands/openings';
import { addRoofCommand } from '../editor/commands/roofs';
import { createStarterScene } from '../editor/store';
import { createSampleHouseScene } from '../scene/sampleHouse';
import { computeProjectQuantities, ESTIMATE_DISCLAIMER, quantitiesToCsv } from './quantities';

describe('project quantities and local cost estimator', () => {
  it('subtracts openings from wall paint area, computes 2-coat paint litres, applies 10% tile waste, and sums costs', () => {
    const scene = createStarterScene();
    // Starter room: 6m x 5m centerline, 0.2m walls -> 5.8 x 4.8 = 27.84 m² net area
    // Change room floor to ceramic tile to verify 10% waste factor
    scene.rooms[0].floorMaterialId = 'mat-tile-ceramic';
    // Add 1m x 2m door on wall-north (subtracts 2 m² from each side of wall-north)
    addOpeningCommand(scene, {
      wallId: 'wall-north',
      type: 'door',
      offset: 3,
      width: 1.0,
      height: 2.0,
    });
    addRoofCommand(scene, { floorId: scene.floors[0].id, type: 'gable', pitchDeg: 30, overhang: 0.4 });

    const report = computeProjectQuantities(scene);
    expect(report.estimateDisclaimer).toBe(ESTIMATE_DISCLAIMER);
    expect(report.totalNetFloorAreaSqm).toBeCloseTo(27.84, 2);
    expect(report.counts.doors).toBe(1);

    // Total wall perimeter = 6+5+6+5 = 22 m, height = 3 m -> 66 m² per side minus 2 m² door = 64 m² per side
    const whiteWallLine = report.materialLines.find(
      (l) => l.materialId === 'mat-paint-white' && l.usage === 'wall-finish',
    )!;
    expect(whiteWallLine.quantity).toBeCloseTo(64, 1);
    // Paint litres: 64 / 10 * 2 coats = 12.8 L
    expect(whiteWallLine.paintLitres).toBeCloseTo(12.8, 2);

    // Flooring tile: 27.84 * 1.10 = 30.624 m²
    const tileFloorLine = report.materialLines.find(
      (l) => l.materialId === 'mat-tile-ceramic' && l.usage === 'flooring',
    )!;
    expect(tileFloorLine.quantity).toBeCloseTo(27.84 * 1.1, 1);
    expect(tileFloorLine.note).toContain('10%');

    expect(report.totalRoofAreaSqm).toBeGreaterThan(40);
    expect(report.totalConcreteVolumeM3).toBeGreaterThan(5);
    expect(report.totalEstimatedCost).toBeGreaterThan(0);

    const csv = quantitiesToCsv(report, scene.name);
    expect(csv).toContain(ESTIMATE_DISCLAIMER);
    expect(csv).toContain('Living Room');
  });

  it('produces complete quantity breakdown for the Two-Story Sample House', () => {
    const sample = createSampleHouseScene();
    const report = computeProjectQuantities(sample);
    expect(report.rooms).toHaveLength(10);
    expect(report.floors).toHaveLength(2);
    expect(report.counts.doors + report.counts.gates).toBeGreaterThanOrEqual(8);
    expect(report.counts.windows).toBeGreaterThanOrEqual(10);
    expect(report.totalNetFloorAreaSqm).toBeGreaterThan(180);
  });
});

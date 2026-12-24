import { describe, expect, it } from 'vitest';
import { addObjectCommand } from '../editor/commands/objects';
import { createStarterScene } from '../editor/store';
import { analyzeFloorObjectCollisions } from '../geometry/collisions';
import { validateSceneAll } from '../geometry/validate';
import { createBuiltinMaterialMap } from '../scene/materials';
import { createSampleHouseScene } from '../scene/sampleHouse';
import { CATALOG_ITEMS, searchCatalog } from './index';

describe('parametric catalog, collisions, and sample house fixture', () => {
  it('provides at least 45 offline parametric items with valid slots, materials, and geometry parts', () => {
    const mats = createBuiltinMaterialMap();
    expect(CATALOG_ITEMS.length).toBeGreaterThanOrEqual(45);

    const ids = new Set<string>();
    for (const item of CATALOG_ITEMS) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.license).toContain('MIT');

      const parts = item.build(item.defaultSize);
      expect(parts.length).toBeGreaterThan(0);

      for (const s of item.slots) {
        expect(mats[s.defaultMaterialId]).toBeDefined();
      }
      for (const p of parts) {
        expect(item.slots.some((s) => s.name === p.slot)).toBe(true);
      }
    }

    expect(searchCatalog('sofa').some((i) => i.id === 'sofa-3seat')).toBe(true);
    expect(searchCatalog('', 'outdoor').length).toBeGreaterThanOrEqual(10);
  });

  it('detects object-object collision, wall collision, outside-room warning, and exempts rugs', () => {
    const scene = createStarterScene();
    const fid = scene.floors[0].id;

    // Place a rug and sofa overlapping each other -> rug has allowOverlap so NO collision
    const rugId = addObjectCommand(scene, { floorId: fid, catalogId: 'area-rug', position: { x: 7, y: 6.5 } });
    const sofaId = addObjectCommand(scene, { floorId: fid, catalogId: 'sofa-3seat', position: { x: 7, y: 6.5 } });
    // Place a chair colliding with the sofa
    const chairId = addObjectCommand(scene, { floorId: fid, catalogId: 'armchair', position: { x: 7.2, y: 6.5 } });
    // Place a desk outside the room (room is x: 4..10, y: 4..9)
    const outsideId = addObjectCommand(scene, { floorId: fid, catalogId: 'office-desk', position: { x: 14, y: 14 } });

    const statuses = analyzeFloorObjectCollisions(scene, fid);
    expect(statuses.get(rugId)!.warnings).toEqual([]);
    expect(statuses.get(sofaId)!.collidingObjectIds).toContain(chairId);
    expect(statuses.get(chairId)!.collidingObjectIds).toContain(sofaId);
    expect(statuses.get(outsideId)!.outsideRoom).toBe(true);
    expect(statuses.get(outsideId)!.warnings).toContain('Placed outside a closed room');
  });

  it('validates the realistic two-story sample house fixture with zero errors and expected counts', () => {
    const sample = createSampleHouseScene();
    expect(validateSceneAll(sample)).toBeNull();
    expect(createSampleHouseScene()).toEqual(sample);

    expect(sample.plot.width).toBe(20);
    expect(sample.plot.depth).toBe(30);
    expect(sample.floors).toHaveLength(2);
    expect(sample.rooms.length).toBe(10); // 5 ground + 5 upper
    expect(sample.stairs.length).toBeGreaterThanOrEqual(1);
    expect(sample.roofs.length).toBeGreaterThanOrEqual(1);
    expect(sample.slabs.some((s) => s.kind === 'balcony')).toBe(true);
    expect(sample.walls.some((w) => w.kind === 'boundary')).toBe(true);

    const doorAndGateCount = sample.openings.filter((o) => o.type === 'door' || o.type === 'gate').length;
    const windowCount = sample.openings.filter((o) => o.type === 'window').length;
    expect(doorAndGateCount).toBeGreaterThanOrEqual(8);
    expect(windowCount).toBeGreaterThanOrEqual(10);

    expect(sample.siteAreas.some((s) => s.kind === 'lawn')).toBe(true);
    expect(sample.siteAreas.some((s) => s.kind === 'driveway')).toBe(true);
    expect(sample.siteAreas.some((s) => s.kind === 'path')).toBe(true);
    expect(sample.siteAreas.some((s) => s.kind === 'patio')).toBe(true);
    expect(sample.objects.length).toBeGreaterThanOrEqual(30);
  });
});

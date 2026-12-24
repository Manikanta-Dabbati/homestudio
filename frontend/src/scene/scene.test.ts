import { describe, expect, it } from 'vitest';
import { createBlankScene } from './defaults';
import { checkSceneIntegrity } from './integrity';
import { migrateScene, MigrationError } from './migrations';
import { SceneSchema } from './schema';

describe('scene schema, integrity, and migrations', () => {
  it('validates a freshly created blank scene with zero integrity issues', () => {
    const scene = createBlankScene({ name: 'Test House' });
    const parsed = SceneSchema.safeParse(scene);
    expect(parsed.success).toBe(true);
    expect(checkSceneIntegrity(scene)).toEqual([]);
  });

  it('detects broken references, duplicate IDs, and boundary walls on upper floors', () => {
    const scene = createBlankScene();
    const f0 = scene.floors[0].id;
    const f1 = 'floor-1';
    scene.floors.push({ id: f1, name: 'Upper', index: 1, height: 2.8, slabThickness: 0.2 });
    scene.walls.push(
      {
        id: 'w1',
        floorId: f1,
        start: { x: 0, y: 0 },
        end: { x: 4, y: 0 },
        thickness: 0.2,
        height: null,
        kind: 'boundary',
        leftMaterialId: 'mat-paint-white',
        rightMaterialId: 'mat-missing',
      },
      {
        id: 'w1',
        floorId: 'missing-floor',
        start: { x: 0, y: 0 },
        end: { x: 0.01, y: 0 },
        thickness: 0.2,
        height: null,
        kind: 'building',
        leftMaterialId: 'mat-paint-white',
        rightMaterialId: 'mat-paint-white',
      },
    );
    const issues = checkSceneIntegrity(scene);
    expect(issues.some((i) => i.message.includes('Boundary walls'))).toBe(true);
    expect(issues.some((i) => i.message.includes('mat-missing'))).toBe(true);
    expect(issues.some((i) => i.message.includes('Duplicate ID'))).toBe(true);
    expect(issues.some((i) => i.message.includes('missing-floor'))).toBe(true);
    expect(issues.some((i) => i.message.includes('at least 0.05'))).toBe(true);
    expect(f0).toBeTruthy();
  });

  it('migrates legacy v0 scene format to schemaVersion 1', () => {
    const v0 = {
      schemaVersion: 0,
      id: 'legacy-1',
      name: 'Old Plan',
      walls: [{ id: 'lw1', x1: 1, y1: 2, x2: 5, y2: 2, thickness: 0.25 }],
    };
    const migrated = migrateScene(v0);
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.name).toBe('Old Plan');
    expect(migrated.walls).toHaveLength(1);
    expect(migrated.walls[0].start).toEqual({ x: 1, y: 2 });
    expect(migrated.walls[0].end).toEqual({ x: 5, y: 2 });
    expect(migrated.walls[0].thickness).toBe(0.25);
    expect(checkSceneIntegrity(migrated)).toEqual([]);
  });

  it('rejects unsupported future schema versions clearly', () => {
    expect(() => migrateScene({ schemaVersion: 99 })).toThrow(MigrationError);
  });
});

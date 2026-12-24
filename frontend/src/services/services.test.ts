import { describe, expect, it } from 'vitest';
import { addObjectCommand } from '../editor/commands/objects';
import { createStarterScene } from '../editor/store';
import { diffScenes } from '../scene/diff';
import { createSampleHouseScene } from '../scene/sampleHouse';
import { parseProjectFileText, serializeProjectFile } from './projectFile';

describe('scene diff and project file round-trip', () => {
  it('computes accurate diffs between two versions of a scene', () => {
    const v1 = createStarterScene();
    const v2 = structuredClone(v1);
    addObjectCommand(v2, { floorId: v2.floors[0].id, catalogId: 'sofa-3seat', position: { x: 7, y: 6.5 } });
    v2.walls[0].leftMaterialId = 'mat-facade-brick';

    const d = diffScenes(v1, v2);
    expect(d.objects.added).toBe(1);
    expect(d.walls.changed).toBe(1);
    expect(d.walls.added).toBe(0);
    expect(d.netAreaDelta).toBeCloseTo(0, 4);
  });

  it('round-trips the sample house cleanly through .homestudio.json serialization and rejects invalid payloads', () => {
    const sample = createSampleHouseScene();
    const text = serializeProjectFile(sample);
    const parsed = parseProjectFileText(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.scene).toEqual(sample);
    }

    const badFormat = parseProjectFileText(JSON.stringify({ format: 'other', formatVersion: 1, scene: {} }));
    expect(badFormat.ok).toBe(false);

    const badVersion = parseProjectFileText(JSON.stringify({ format: 'homestudio-project', formatVersion: 99, scene: sample }));
    expect(badVersion.ok).toBe(false);

    const corruptJson = parseProjectFileText('{invalid json');
    expect(corruptJson.ok).toBe(false);
  });
});

import { checkSceneIntegrity } from '../scene/integrity';
import { SceneSchema } from '../scene/schema';
import type { Scene } from '../scene/types';
import { validateOpeningOnWall } from './openings';
import { segmentsCollinearOverlap } from './walls';

export function validateSceneAll(scene: Scene): string | null {
  const parsed = SceneSchema.safeParse(scene);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return `${first.path.join('.') || 'scene'}: ${first.message}`;
  }

  const integrityIssues = checkSceneIntegrity(scene);
  if (integrityIssues.length > 0) {
    return integrityIssues[0].message;
  }

  // Geometric checks per floor
  const floorById = new Map(scene.floors.map((f) => [f.id, f]));
  const wallById = new Map(scene.walls.map((w) => [w.id, w]));

  // Check no collinear wall overlaps on same floor
  for (const floor of scene.floors) {
    const fw = scene.walls.filter((w) => w.floorId === floor.id);
    for (let i = 0; i < fw.length; i++) {
      for (let j = i + 1; j < fw.length; j++) {
        if (segmentsCollinearOverlap(fw[i].start, fw[i].end, fw[j].start, fw[j].end)) {
          return 'Walls cannot overlap collinearly on the same floor.';
        }
      }
    }
  }

  // Check openings don't overlap and stay within margins
  for (const opening of scene.openings) {
    const wall = wallById.get(opening.wallId);
    if (!wall) return `Opening references unknown wall ${opening.wallId}`;
    const floor = floorById.get(wall.floorId);
    if (!floor) return `Wall references unknown floor ${wall.floorId}`;
    try {
      validateOpeningOnWall(opening, wall, floor, scene.openings);
    } catch (e) {
      return e instanceof Error ? e.message : 'Invalid opening placement.';
    }
  }

  return null;
}

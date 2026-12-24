import { resolveFloorRooms } from '../geometry/rooms';
import type { Scene } from './types';

export interface EntityDelta {
  added: number;
  removed: number;
  changed: number;
}

export interface SceneDiffSummary {
  walls: EntityDelta;
  openings: EntityDelta;
  objects: EntityDelta;
  floorsDelta: number;
  roomsDelta: number;
  materialsChanged: number;
  netAreaBefore: number;
  netAreaAfter: number;
  netAreaDelta: number;
}

function compareById<T extends { id: string }>(before: readonly T[], after: readonly T[]): EntityDelta {
  const bMap = new Map(before.map((item) => [item.id, JSON.stringify(item)]));
  const aMap = new Map(after.map((item) => [item.id, JSON.stringify(item)]));
  let added = 0;
  let removed = 0;
  let changed = 0;

  for (const [id, json] of aMap.entries()) {
    const prev = bMap.get(id);
    if (prev === undefined) added += 1;
    else if (prev !== json) changed += 1;
  }
  for (const id of bMap.keys()) {
    if (!aMap.has(id)) removed += 1;
  }
  return { added, removed, changed };
}

function totalNetArea(scene: Scene): number {
  let sum = 0;
  for (const f of scene.floors) {
    const { rooms } = resolveFloorRooms(scene, f.id);
    for (const r of rooms) sum += r.detected.netArea;
  }
  return sum;
}

export function diffScenes(before: Scene, after: Scene): SceneDiffSummary {
  const walls = compareById(before.walls, after.walls);
  const openings = compareById(before.openings, after.openings);
  const objects = compareById(before.objects, after.objects);

  const matKeys = new Set([...Object.keys(before.materials), ...Object.keys(after.materials)]);
  let materialsChanged = 0;
  for (const k of matKeys) {
    if (JSON.stringify(before.materials[k]) !== JSON.stringify(after.materials[k])) {
      materialsChanged += 1;
    }
  }

  const netAreaBefore = totalNetArea(before);
  const netAreaAfter = totalNetArea(after);

  return {
    walls,
    openings,
    objects,
    floorsDelta: after.floors.length - before.floors.length,
    roomsDelta: after.rooms.length - before.rooms.length,
    materialsChanged,
    netAreaBefore,
    netAreaAfter,
    netAreaDelta: netAreaAfter - netAreaBefore,
  };
}

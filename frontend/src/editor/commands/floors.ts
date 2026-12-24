import { resolveFloorRooms } from '../../geometry/rooms';
import { sortFloorsByIndex } from '../../scene/coords';
import { newId } from '../../scene/ids';
import type { Scene } from '../../scene/types';
import { CommandError } from './errors';

export interface AddFloorArgs {
  name?: string;
  height?: number;
  slabThickness?: number;
  copyOuterWalls?: boolean;
}

export function addFloorCommand(draft: Scene, args: AddFloorArgs = {}): string {
  if (draft.floors.length >= 20) {
    throw new CommandError('Maximum of 20 floors reached.');
  }
  const sorted = sortFloorsByIndex(draft.floors);
  const topFloor = sorted[sorted.length - 1];
  const nextIndex = topFloor ? topFloor.index + 1 : 0;
  const floorId = newId();
  const height = args.height ?? 2.8;
  if (height < 2 || height > 6) {
    throw new CommandError('Floor height must be between 2.00 m and 6.00 m.');
  }

  draft.floors.push({
    id: floorId,
    name: args.name?.trim() || (nextIndex === 1 ? 'First Floor' : `Floor ${nextIndex + 1}`),
    index: nextIndex,
    height,
    slabThickness: args.slabThickness ?? 0.2,
  });

  if (args.copyOuterWalls && topFloor) {
    const { wallSideToRoomId } = resolveFloorRooms(draft, topFloor.id);
    const outerWalls = draft.walls.filter((w) => {
      if (w.floorId !== topFloor.id || w.kind !== 'building') return false;
      const sides = wallSideToRoomId.get(w.id);
      // Copy walls that have at least one exterior side (or all building walls if none enclosed yet)
      return !sides || sides.left === null || sides.right === null;
    });
    for (const w of outerWalls) {
      draft.walls.push({
        ...w,
        id: newId(),
        floorId,
        start: { ...w.start },
        end: { ...w.end },
      });
    }
  }

  return floorId;
}

export interface UpdateFloorArgs {
  floorId: string;
  name?: string;
  height?: number;
  slabThickness?: number;
}

export function updateFloorCommand(draft: Scene, args: UpdateFloorArgs): void {
  const floor = draft.floors.find((f) => f.id === args.floorId);
  if (!floor) throw new CommandError('Floor not found.');

  if (args.name !== undefined) {
    const trimmed = args.name.trim();
    if (!trimmed) throw new CommandError('Floor name cannot be empty.');
    floor.name = trimmed;
  }
  if (args.height !== undefined) {
    if (!Number.isFinite(args.height) || args.height < 2 || args.height > 6) {
      throw new CommandError('Floor height must be between 2.00 m and 6.00 m.');
    }
    floor.height = args.height;
  }
  if (args.slabThickness !== undefined) {
    if (!Number.isFinite(args.slabThickness) || args.slabThickness < 0.05 || args.slabThickness > 1) {
      throw new CommandError('Slab thickness must be between 0.05 m and 1.00 m.');
    }
    floor.slabThickness = args.slabThickness;
  }
}

export function deleteFloorCommand(draft: Scene, floorId: string): string {
  if (draft.floors.length <= 1) {
    throw new CommandError('Cannot delete the only remaining floor.');
  }
  const target = draft.floors.find((f) => f.id === floorId);
  if (!target) throw new CommandError('Floor not found.');

  const removedWallIds = new Set(draft.walls.filter((w) => w.floorId === floorId).map((w) => w.id));
  draft.walls = draft.walls.filter((w) => w.floorId !== floorId);
  draft.openings = draft.openings.filter((o) => !removedWallIds.has(o.wallId));
  draft.rooms = draft.rooms.filter((r) => r.floorId !== floorId);
  draft.slabs = draft.slabs.filter((s) => s.floorId !== floorId);
  draft.roofs = draft.roofs.filter((r) => r.floorId !== floorId);
  draft.stairs = draft.stairs.filter((st) => st.floorId !== floorId && st.toFloorId !== floorId);
  draft.objects = draft.objects.filter((obj) => obj.floorId !== floorId);
  draft.tracingImages = draft.tracingImages.filter((t) => t.floorId !== floorId);

  // Re-index remaining floors consecutively from 0
  const remaining = sortFloorsByIndex(draft.floors.filter((f) => f.id !== floorId));
  remaining.forEach((f, idx) => {
    f.index = idx;
  });
  draft.floors = remaining;

  // Drop any stairs whose from/to floors are no longer consecutive
  const idxMap = new Map(remaining.map((f) => [f.id, f.index]));
  draft.stairs = draft.stairs.filter((st) => {
    const a = idxMap.get(st.floorId);
    const b = idxMap.get(st.toFloorId);
    return a !== undefined && b !== undefined && b === a + 1;
  });

  // Ensure no boundary walls ended up on index > 0
  for (const w of draft.walls) {
    if (w.kind === 'boundary' && (idxMap.get(w.floorId) ?? 0) !== 0) {
      w.kind = 'building';
    }
  }

  return remaining[Math.max(0, Math.min(target.index, remaining.length - 1))].id;
}

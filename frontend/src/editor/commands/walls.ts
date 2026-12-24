import { GeometryError, insertWallIntoGraph, joinTwoWalls, splitWallAtT } from '../../geometry/walls';
import { reconcileSceneRooms, resolveFloorRooms } from '../../geometry/rooms';
import { wallDirection, wallLength } from '../../scene/coords';
import { newId } from '../../scene/ids';
import type { Scene, Vec2, Wall, WallKind } from '../../scene/types';
import { CommandError } from './errors';

export interface AddWallArgs {
  floorId: string;
  start: Vec2;
  end: Vec2;
  thickness?: number;
  height?: number | null;
  kind?: WallKind;
  leftMaterialId?: string;
  rightMaterialId?: string;
}

export function applyDefaultSideMaterialsForWalls(draft: Scene, floorId: string, wallIds: readonly string[]): void {
  if (wallIds.length === 0) return;
  reconcileSceneRooms(draft);
  const { wallSideToRoomId } = resolveFloorRooms(draft, floorId);
  const targetSet = new Set(wallIds);
  for (const w of draft.walls) {
    if (!targetSet.has(w.id) || w.kind !== 'building') continue;
    const sides = wallSideToRoomId.get(w.id);
    if (!sides) continue;
    w.leftMaterialId = sides.left === null ? 'mat-facade-stucco' : 'mat-paint-white';
    w.rightMaterialId = sides.right === null ? 'mat-facade-stucco' : 'mat-paint-white';
  }
}

export function addWallCommand(draft: Scene, args: AddWallArgs): string[] {
  const floor = draft.floors.find((f) => f.id === args.floorId);
  if (!floor) {
    throw new CommandError('Selected floor does not exist.');
  }
  const kind = args.kind ?? 'building';
  if (kind === 'boundary' && floor.index !== 0) {
    throw new CommandError('Boundary walls can only be placed on the ground floor.');
  }
  const len = wallLength(args.start, args.end);
  if (len < 0.1) {
    throw new CommandError('Wall must be at least 0.10 m long.');
  }
  const thickness = args.thickness ?? 0.2;
  if (thickness < 0.05 || thickness > 1.0) {
    throw new CommandError('Wall thickness must be between 0.05 m and 1.00 m.');
  }

  const candidate: Wall = {
    id: newId(),
    floorId: args.floorId,
    start: { x: args.start.x, y: args.start.y },
    end: { x: args.end.x, y: args.end.y },
    thickness,
    height: args.height ?? (kind === 'boundary' ? 1.8 : null),
    kind,
    leftMaterialId: args.leftMaterialId ?? 'mat-facade-stucco',
    rightMaterialId: args.rightMaterialId ?? 'mat-paint-white',
  };

  try {
    const res = insertWallIntoGraph(draft.walls, draft.openings, candidate);
    draft.walls = res.walls;
    draft.openings = res.openings;
    if (!args.leftMaterialId && !args.rightMaterialId && kind === 'building') {
      applyDefaultSideMaterialsForWalls(draft, args.floorId, res.addedWallIds);
    }
    return res.addedWallIds;
  } catch (e) {
    if (e instanceof GeometryError) throw new CommandError(e.message);
    throw e;
  }
}

export function addWallsCommand(draft: Scene, items: readonly AddWallArgs[]): string[] {
  const allAdded: string[] = [];
  const floorIds = new Set<string>();
  for (const item of items) {
    const ids = addWallCommand(draft, item);
    allAdded.push(...ids);
    if (!item.leftMaterialId && !item.rightMaterialId && (item.kind ?? 'building') === 'building') {
      floorIds.add(item.floorId);
    }
  }
  for (const fid of floorIds) {
    applyDefaultSideMaterialsForWalls(draft, fid, allAdded);
  }
  return allAdded;
}

export interface TranslateWallArgs {
  wallId: string;
  dx: number;
  dy: number;
}

export function translateWallCommand(draft: Scene, args: TranslateWallArgs): void {
  const wall = draft.walls.find((w) => w.id === args.wallId);
  if (!wall) throw new CommandError('Wall not found.');
  wall.start = { x: wall.start.x + args.dx, y: wall.start.y + args.dy };
  wall.end = { x: wall.end.x + args.dx, y: wall.end.y + args.dy };
}

export interface MoveWallEndpointArgs {
  wallId: string;
  which: 'start' | 'end';
  position: Vec2;
  moveConnected?: boolean;
}

export function moveWallEndpointCommand(draft: Scene, args: MoveWallEndpointArgs): void {
  const wall = draft.walls.find((w) => w.id === args.wallId);
  if (!wall) throw new CommandError('Wall not found.');

  const oldPt = args.which === 'start' ? wall.start : wall.end;
  const otherPt = args.which === 'start' ? wall.end : wall.start;
  if (wallLength(args.position, otherPt) < 0.1) {
    throw new CommandError('Wall length cannot be less than 0.10 m.');
  }

  const moveConnected = args.moveConnected ?? true;
  if (moveConnected) {
    for (const w of draft.walls) {
      if (w.floorId !== wall.floorId) continue;
      if (Math.hypot(w.start.x - oldPt.x, w.start.y - oldPt.y) < 0.002) {
        if (wallLength(args.position, w.end) < 0.1) {
          throw new CommandError('Moving this corner would collapse an attached wall.');
        }
        w.start = { x: args.position.x, y: args.position.y };
      }
      if (Math.hypot(w.end.x - oldPt.x, w.end.y - oldPt.y) < 0.002) {
        if (wallLength(w.start, args.position) < 0.1) {
          throw new CommandError('Moving this corner would collapse an attached wall.');
        }
        w.end = { x: args.position.x, y: args.position.y };
      }
    }
  } else {
    wall[args.which] = { x: args.position.x, y: args.position.y };
  }
}

export interface SetWallPropsArgs {
  wallId: string;
  length?: number;
  thickness?: number;
  height?: number | null;
  kind?: WallKind;
  leftMaterialId?: string;
  rightMaterialId?: string;
}

export function setWallPropsCommand(draft: Scene, args: SetWallPropsArgs): void {
  const wall = draft.walls.find((w) => w.id === args.wallId);
  if (!wall) throw new CommandError('Wall not found.');

  if (args.length !== undefined) {
    if (!Number.isFinite(args.length) || args.length < 0.1 || args.length > 200) {
      throw new CommandError('Wall length must be between 0.10 m and 200 m.');
    }
    const dir = wallDirection(wall.start, wall.end);
    wall.end = {
      x: wall.start.x + dir.x * args.length,
      y: wall.start.y + dir.y * args.length,
    };
  }
  if (args.thickness !== undefined) {
    if (!Number.isFinite(args.thickness) || args.thickness < 0.05 || args.thickness > 1.0) {
      throw new CommandError('Wall thickness must be between 0.05 m and 1.00 m.');
    }
    wall.thickness = args.thickness;
  }
  if (args.height !== undefined) {
    if (args.height !== null && (!Number.isFinite(args.height) || args.height < 0.3 || args.height > 10)) {
      throw new CommandError('Wall height must be between 0.30 m and 10.0 m.');
    }
    wall.height = args.height;
  }
  if (args.kind !== undefined) {
    const floor = draft.floors.find((f) => f.id === wall.floorId);
    if (args.kind === 'boundary' && floor && floor.index !== 0) {
      throw new CommandError('Boundary walls are only allowed on the ground floor.');
    }
    wall.kind = args.kind;
  }
  if (args.leftMaterialId !== undefined) {
    if (!draft.materials[args.leftMaterialId]) throw new CommandError('Material not found.');
    wall.leftMaterialId = args.leftMaterialId;
  }
  if (args.rightMaterialId !== undefined) {
    if (!draft.materials[args.rightMaterialId]) throw new CommandError('Material not found.');
    wall.rightMaterialId = args.rightMaterialId;
  }
}

export function splitWallCommand(draft: Scene, args: { wallId: string; t?: number }): string {
  const idx = draft.walls.findIndex((w) => w.id === args.wallId);
  if (idx === -1) throw new CommandError('Wall not found.');
  const wall = draft.walls[idx];
  try {
    const { wallA, wallB, updatedOpenings } = splitWallAtT(wall, draft.openings, args.t ?? 0.5);
    draft.walls.splice(idx, 1, wallA, wallB);
    draft.openings = updatedOpenings;
    return wallB.id;
  } catch (e) {
    if (e instanceof GeometryError) throw new CommandError(e.message);
    throw e;
  }
}

export function joinWallsCommand(draft: Scene, args: { wallIdA: string; wallIdB: string }): string {
  try {
    const res = joinTwoWalls(draft.walls, draft.openings, args.wallIdA, args.wallIdB);
    draft.walls = res.walls;
    draft.openings = res.openings;
    return res.mergedWallId;
  } catch (e) {
    if (e instanceof GeometryError) throw new CommandError(e.message);
    throw e;
  }
}

export function deleteWallsCommand(draft: Scene, wallIds: string[]): void {
  const idSet = new Set(wallIds);
  draft.walls = draft.walls.filter((w) => !idSet.has(w.id));
  draft.openings = draft.openings.filter((o) => !idSet.has(o.wallId));
}

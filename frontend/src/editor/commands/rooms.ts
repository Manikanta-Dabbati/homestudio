import { resolveFloorRooms } from '../../geometry/rooms';
import { polygonArea } from '../../geometry/vec2';
import { polygonSelfIntersects } from '../../geometry/walls';
import type { Scene, Vec2 } from '../../scene/types';
import { CommandError } from './errors';
import { addWallsCommand } from './walls';

export interface AddRoomPolygonArgs {
  floorId: string;
  polygon: Vec2[];
  thickness?: number;
}

export function addRoomPolygonCommand(draft: Scene, args: AddRoomPolygonArgs): string[] {
  if (args.polygon.length < 3) {
    throw new CommandError('A room requires at least 3 corners.');
  }
  if (polygonSelfIntersects(args.polygon)) {
    throw new CommandError('Room boundary cannot self-intersect or contain degenerate edges.');
  }
  if (polygonArea(args.polygon) < 0.6) {
    throw new CommandError('Room area is too small (minimum 0.60 m²).');
  }

  const wallInputs = [];
  for (let i = 0; i < args.polygon.length; i++) {
    const start = args.polygon[i];
    const end = args.polygon[(i + 1) % args.polygon.length];
    wallInputs.push({
      floorId: args.floorId,
      start,
      end,
      thickness: args.thickness ?? 0.2,
      kind: 'building' as const,
    });
  }

  return addWallsCommand(draft, wallInputs);
}

export interface SetRoomPropsArgs {
  roomId: string;
  name?: string;
  floorMaterialId?: string;
  ceilingMaterialId?: string;
  ceilingHeight?: number | null;
}

export function setRoomPropsCommand(draft: Scene, args: SetRoomPropsArgs): void {
  const room = draft.rooms.find((r) => r.id === args.roomId);
  if (!room) throw new CommandError('Room not found.');

  if (args.name !== undefined) {
    const trimmed = args.name.trim();
    if (!trimmed) throw new CommandError('Room name cannot be empty.');
    room.name = trimmed;
  }
  if (args.floorMaterialId !== undefined) {
    if (!draft.materials[args.floorMaterialId]) throw new CommandError('Material not found.');
    room.floorMaterialId = args.floorMaterialId;
  }
  if (args.ceilingMaterialId !== undefined) {
    if (!draft.materials[args.ceilingMaterialId]) throw new CommandError('Material not found.');
    room.ceilingMaterialId = args.ceilingMaterialId;
  }
  if (args.ceilingHeight !== undefined) {
    if (args.ceilingHeight !== null && (args.ceilingHeight < 1.8 || args.ceilingHeight > 6)) {
      throw new CommandError('Ceiling height must be between 1.80 m and 6.00 m.');
    }
    room.ceilingHeight = args.ceilingHeight;
  }
}

export interface ApplyRoomMaterialArgs {
  roomId: string;
  wallMaterialId?: string;
  floorMaterialId?: string;
  ceilingMaterialId?: string;
}

/**
 * Applies room-wide material changes only to surfaces belonging to `roomId`
 * (wall sides facing that room, plus its floor/ceiling), leaving exterior sides and adjacent rooms untouched.
 */
export function applyRoomMaterialCommand(draft: Scene, args: ApplyRoomMaterialArgs): void {
  const room = draft.rooms.find((r) => r.id === args.roomId);
  if (!room) throw new CommandError('Room not found.');

  if (args.floorMaterialId !== undefined) {
    if (!draft.materials[args.floorMaterialId]) throw new CommandError('Material not found.');
    room.floorMaterialId = args.floorMaterialId;
  }
  if (args.ceilingMaterialId !== undefined) {
    if (!draft.materials[args.ceilingMaterialId]) throw new CommandError('Material not found.');
    room.ceilingMaterialId = args.ceilingMaterialId;
  }
  if (args.wallMaterialId !== undefined) {
    if (!draft.materials[args.wallMaterialId]) throw new CommandError('Material not found.');
    const { wallSideToRoomId } = resolveFloorRooms(draft, room.floorId);
    for (const w of draft.walls) {
      if (w.floorId !== room.floorId) continue;
      const sides = wallSideToRoomId.get(w.id);
      if (!sides) continue;
      if (sides.left === room.id) w.leftMaterialId = args.wallMaterialId;
      if (sides.right === room.id) w.rightMaterialId = args.wallMaterialId;
    }
  }
}

export interface ApplyFacadeMaterialArgs {
  materialId: string;
  floorId?: string; // omit to apply across all floors
}

/**
 * Applies a facade finish strictly to building wall sides facing NO room (exterior sides),
 * leaving all interior room finishes untouched.
 */
export function applyFacadeMaterialCommand(draft: Scene, args: ApplyFacadeMaterialArgs): void {
  if (!draft.materials[args.materialId]) throw new CommandError('Material not found.');
  const targetFloors = args.floorId
    ? draft.floors.filter((f) => f.id === args.floorId)
    : draft.floors;

  for (const floor of targetFloors) {
    const { wallSideToRoomId } = resolveFloorRooms(draft, floor.id);
    for (const w of draft.walls) {
      if (w.floorId !== floor.id || w.kind !== 'building') continue;
      const sides = wallSideToRoomId.get(w.id);
      if (!sides) continue;
      if (sides.left === null) w.leftMaterialId = args.materialId;
      if (sides.right === null) w.rightMaterialId = args.materialId;
    }
  }
}

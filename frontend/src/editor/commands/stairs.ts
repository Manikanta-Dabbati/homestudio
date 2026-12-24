import { newId } from '../../scene/ids';
import type { Scene, Vec2 } from '../../scene/types';
import { CommandError } from './errors';

export interface AddStairArgs {
  floorId: string;
  position: Vec2;
  rotationDeg?: number;
  width?: number;
  length?: number;
  materialId?: string;
}

export function addStairCommand(draft: Scene, args: AddStairArgs): string {
  const fromFloor = draft.floors.find((f) => f.id === args.floorId);
  if (!fromFloor) throw new CommandError('Selected floor does not exist.');
  const toFloor = draft.floors.find((f) => f.index === fromFloor.index + 1);
  if (!toFloor) {
    throw new CommandError('Add an upper floor before placing stairs.');
  }

  const width = args.width ?? 1.0;
  const length = args.length ?? 3.8;
  if (width < 0.6 || width > 4) throw new CommandError('Stair width must be between 0.60 m and 4.00 m.');
  if (length < 1 || length > 12) throw new CommandError('Stair length must be between 1.00 m and 12.0 m.');

  const id = newId();
  draft.stairs.push({
    id,
    floorId: fromFloor.id,
    toFloorId: toFloor.id,
    position: { x: args.position.x, y: args.position.y },
    rotationDeg: args.rotationDeg ?? 0,
    width,
    length,
    materialId: args.materialId ?? 'mat-wood-oak',
  });
  return id;
}

export interface UpdateStairArgs {
  stairId: string;
  position?: Vec2;
  rotationDeg?: number;
  width?: number;
  length?: number;
  materialId?: string;
}

export function updateStairCommand(draft: Scene, args: UpdateStairArgs): void {
  const stair = draft.stairs.find((s) => s.id === args.stairId);
  if (!stair) throw new CommandError('Stair not found.');

  if (args.position !== undefined) stair.position = { ...args.position };
  if (args.rotationDeg !== undefined) stair.rotationDeg = ((args.rotationDeg % 360) + 360) % 360;
  if (args.width !== undefined) {
    if (args.width < 0.6 || args.width > 4) throw new CommandError('Stair width must be between 0.60 m and 4.00 m.');
    stair.width = args.width;
  }
  if (args.length !== undefined) {
    if (args.length < 1 || args.length > 12) throw new CommandError('Stair length must be between 1.00 m and 12.0 m.');
    stair.length = args.length;
  }
  if (args.materialId !== undefined) {
    if (!draft.materials[args.materialId]) throw new CommandError('Material not found.');
    stair.materialId = args.materialId;
  }
}

import { clampOpeningOffset, validateOpeningOnWall } from '../../geometry/openings';
import { GeometryError } from '../../geometry/walls';
import { newId } from '../../scene/ids';
import type { Opening, OpeningType, Scene, SwingSide } from '../../scene/types';
import { CommandError } from './errors';

export interface AddOpeningArgs {
  wallId: string;
  type: OpeningType;
  offset: number;
  width?: number;
  height?: number;
  sill?: number;
  swing?: SwingSide;
  openSide?: SwingSide;
  style?: string;
  frameMaterialId?: string;
  panelMaterialId?: string;
}

export function addOpeningCommand(draft: Scene, args: AddOpeningArgs): string {
  const wall = draft.walls.find((w) => w.id === args.wallId);
  if (!wall) throw new CommandError('Target wall not found.');
  const floor = draft.floors.find((f) => f.id === wall.floorId);
  if (!floor) throw new CommandError('Target floor not found.');

  const isDoor = args.type === 'door';
  const isGate = args.type === 'gate';
  const isWindow = args.type === 'window';

  const width = args.width ?? (isWindow ? 1.4 : isGate ? 1.6 : 0.9);
  const height = args.height ?? (isWindow ? 1.2 : isGate ? 1.6 : 2.1);
  const sill = isDoor || isGate ? 0 : (args.sill ?? (isWindow ? 0.9 : 0));

  try {
    const clampedOffset = clampOpeningOffset(wall, width, args.offset);
    const opening: Opening = {
      id: newId(),
      wallId: wall.id,
      type: args.type,
      offset: clampedOffset,
      width,
      height,
      sill,
      swing: args.swing ?? 'left',
      openSide: args.openSide ?? 'right',
      style: args.style ?? (isWindow ? 'double-casement' : isGate ? 'slatted' : 'flush'),
      frameMaterialId: args.frameMaterialId ?? (isWindow ? 'mat-metal-black' : 'mat-wood-oak'),
      panelMaterialId: args.panelMaterialId ?? (isWindow ? 'mat-glass-clear' : 'mat-wood-oak'),
    };
    validateOpeningOnWall(opening, wall, floor, draft.openings);
    draft.openings.push(opening);
    return opening.id;
  } catch (e) {
    if (e instanceof GeometryError) throw new CommandError(e.message);
    throw e;
  }
}

export interface UpdateOpeningArgs {
  openingId: string;
  offset?: number;
  width?: number;
  height?: number;
  sill?: number;
  swing?: SwingSide;
  openSide?: SwingSide;
  style?: string;
  frameMaterialId?: string;
  panelMaterialId?: string;
}

export function updateOpeningCommand(draft: Scene, args: UpdateOpeningArgs): void {
  const opening = draft.openings.find((o) => o.id === args.openingId);
  if (!opening) throw new CommandError('Opening not found.');
  const wall = draft.walls.find((w) => w.id === opening.wallId);
  if (!wall) throw new CommandError('Host wall not found.');
  const floor = draft.floors.find((f) => f.id === wall.floorId);
  if (!floor) throw new CommandError('Host floor not found.');

  if (args.width !== undefined) {
    if (!Number.isFinite(args.width) || args.width < 0.3 || args.width > 12) {
      throw new CommandError('Opening width must be between 0.30 m and 12.0 m.');
    }
    opening.width = args.width;
  }
  if (args.height !== undefined) {
    if (!Number.isFinite(args.height) || args.height < 0.3 || args.height > 6) {
      throw new CommandError('Opening height must be between 0.30 m and 6.0 m.');
    }
    opening.height = args.height;
  }
  if (args.sill !== undefined) {
    if ((opening.type === 'door' || opening.type === 'gate') && args.sill > 1e-4) {
      throw new CommandError('Doors and gates must have sill height 0.');
    }
    opening.sill = Math.max(0, args.sill);
  }
  if (args.offset !== undefined) {
    try {
      opening.offset = clampOpeningOffset(wall, opening.width, args.offset);
    } catch (e) {
      if (e instanceof GeometryError) throw new CommandError(e.message);
      throw e;
    }
  }
  if (args.swing !== undefined) opening.swing = args.swing;
  if (args.openSide !== undefined) opening.openSide = args.openSide;
  if (args.style !== undefined) opening.style = args.style;
  if (args.frameMaterialId !== undefined) {
    if (!draft.materials[args.frameMaterialId]) throw new CommandError('Material not found.');
    opening.frameMaterialId = args.frameMaterialId;
  }
  if (args.panelMaterialId !== undefined) {
    if (!draft.materials[args.panelMaterialId]) throw new CommandError('Material not found.');
    opening.panelMaterialId = args.panelMaterialId;
  }

  try {
    validateOpeningOnWall(opening, wall, floor, draft.openings);
  } catch (e) {
    if (e instanceof GeometryError) throw new CommandError(e.message);
    throw e;
  }
}

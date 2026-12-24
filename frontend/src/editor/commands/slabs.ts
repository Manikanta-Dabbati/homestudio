import { newId } from '../../scene/ids';
import type { Railing, Scene, SlabKind, Vec2 } from '../../scene/types';
import { CommandError } from './errors';

export interface AddSlabArgs {
  floorId: string;
  kind: SlabKind;
  polygon: Vec2[] | null;
  thickness?: number;
  materialId?: string;
  railing?: Railing | null;
}

export function addSlabCommand(draft: Scene, args: AddSlabArgs): string {
  if (!draft.floors.some((f) => f.id === args.floorId)) {
    throw new CommandError('Target floor not found.');
  }
  if (args.polygon && args.polygon.length < 3) {
    throw new CommandError('Slab polygon needs at least 3 corners.');
  }
  const id = newId();
  draft.slabs.push({
    id,
    floorId: args.floorId,
    kind: args.kind,
    polygon: args.polygon ? args.polygon.map((p) => ({ ...p })) : null,
    thickness: args.thickness ?? 0.2,
    materialId: args.materialId ?? (args.kind === 'balcony' ? 'mat-tile-ceramic' : 'mat-stone-limestone'),
    railing:
      args.railing !== undefined
        ? args.railing
        : args.kind === 'balcony'
          ? { height: 1.05, materialId: 'mat-metal-black' }
          : null,
  });
  return id;
}

export interface UpdateSlabArgs {
  slabId: string;
  thickness?: number;
  materialId?: string;
  railing?: Railing | null;
}

export function updateSlabCommand(draft: Scene, args: UpdateSlabArgs): void {
  const slab = draft.slabs.find((s) => s.id === args.slabId);
  if (!slab) throw new CommandError('Slab not found.');
  if (args.thickness !== undefined) {
    if (args.thickness < 0.05 || args.thickness > 1) throw new CommandError('Slab thickness must be 0.05–1.0 m.');
    slab.thickness = args.thickness;
  }
  if (args.materialId !== undefined) {
    if (!draft.materials[args.materialId]) throw new CommandError('Material not found.');
    slab.materialId = args.materialId;
  }
  if (args.railing !== undefined) slab.railing = args.railing;
}

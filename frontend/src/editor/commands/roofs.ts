import { newId } from '../../scene/ids';
import type { RidgeAxis, RoofFootprint, RoofType, Scene } from '../../scene/types';
import { CommandError } from './errors';

export interface AddRoofArgs {
  floorId: string;
  type?: RoofType;
  pitchDeg?: number;
  overhang?: number;
  thickness?: number;
  ridgeAxis?: RidgeAxis;
  footprint?: RoofFootprint;
  materialId?: string;
}

export function addRoofCommand(draft: Scene, args: AddRoofArgs): string {
  if (!draft.floors.some((f) => f.id === args.floorId)) {
    throw new CommandError('Target floor does not exist.');
  }
  const id = newId();
  draft.roofs.push({
    id,
    floorId: args.floorId,
    type: args.type ?? 'gable',
    pitchDeg: args.pitchDeg ?? 28,
    overhang: args.overhang ?? 0.45,
    thickness: args.thickness ?? 0.2,
    ridgeAxis: args.ridgeAxis ?? 'auto',
    footprint: args.footprint ?? { mode: 'auto' },
    materialId: args.materialId ?? 'mat-roof-slate',
  });
  return id;
}

export interface UpdateRoofArgs {
  roofId: string;
  type?: RoofType;
  pitchDeg?: number;
  overhang?: number;
  thickness?: number;
  ridgeAxis?: RidgeAxis;
  footprint?: RoofFootprint;
  materialId?: string;
}

export function updateRoofCommand(draft: Scene, args: UpdateRoofArgs): void {
  const roof = draft.roofs.find((r) => r.id === args.roofId);
  if (!roof) throw new CommandError('Roof not found.');
  if (args.type !== undefined) roof.type = args.type;
  if (args.pitchDeg !== undefined) {
    if (args.pitchDeg < 0 || args.pitchDeg > 65) throw new CommandError('Roof pitch must be 0°–65°.');
    roof.pitchDeg = args.pitchDeg;
  }
  if (args.overhang !== undefined) {
    if (args.overhang < 0 || args.overhang > 3) throw new CommandError('Overhang must be 0–3 m.');
    roof.overhang = args.overhang;
  }
  if (args.thickness !== undefined) {
    if (args.thickness < 0.05 || args.thickness > 0.8) throw new CommandError('Roof thickness must be 0.05–0.80 m.');
    roof.thickness = args.thickness;
  }
  if (args.ridgeAxis !== undefined) roof.ridgeAxis = args.ridgeAxis;
  if (args.footprint !== undefined) roof.footprint = args.footprint;
  if (args.materialId !== undefined) {
    if (!draft.materials[args.materialId]) throw new CommandError('Material not found.');
    roof.materialId = args.materialId;
  }
}

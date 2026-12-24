import { polygonSelfIntersects } from '../../geometry/walls';
import { newId } from '../../scene/ids';
import type { Plot, Scene, SiteAreaKind, Vec2 } from '../../scene/types';
import { CommandError } from './errors';

const DEFAULT_SITE_MAT: Record<SiteAreaKind, string> = {
  lawn: 'mat-ground-grass',
  driveway: 'mat-concrete-driveway',
  path: 'mat-ground-gravel',
  patio: 'mat-stone-limestone',
  'garden-bed': 'mat-ground-soil',
};

export interface AddSiteAreaArgs {
  kind: SiteAreaKind;
  polygon: Vec2[];
  materialId?: string;
}

export function addSiteAreaCommand(draft: Scene, args: AddSiteAreaArgs): string {
  if (args.polygon.length < 3) throw new CommandError('Site area needs at least 3 corners.');
  if (polygonSelfIntersects(args.polygon)) throw new CommandError('Site area boundary cannot self-intersect.');
  const id = newId();
  draft.siteAreas.push({
    id,
    kind: args.kind,
    polygon: args.polygon.map((p) => ({ ...p })),
    materialId: args.materialId ?? DEFAULT_SITE_MAT[args.kind],
  });
  return id;
}

export function updateSiteAreaCommand(
  draft: Scene,
  args: { siteAreaId: string; kind?: SiteAreaKind; materialId?: string },
): void {
  const sa = draft.siteAreas.find((x) => x.id === args.siteAreaId);
  if (!sa) throw new CommandError('Site area not found.');
  if (args.kind !== undefined) sa.kind = args.kind;
  if (args.materialId !== undefined) {
    if (!draft.materials[args.materialId]) throw new CommandError('Material not found.');
    sa.materialId = args.materialId;
  }
}

export function updatePlotCommand(draft: Scene, patch: Partial<Plot>): void {
  if (patch.width !== undefined && (patch.width < 4 || patch.width > 500)) {
    throw new CommandError('Plot width must be between 4 m and 500 m.');
  }
  if (patch.depth !== undefined && (patch.depth < 4 || patch.depth > 500)) {
    throw new CommandError('Plot depth must be between 4 m and 500 m.');
  }
  if (patch.terrainMaterialId !== undefined && !draft.materials[patch.terrainMaterialId]) {
    throw new CommandError('Terrain material not found.');
  }
  Object.assign(draft.plot, patch);
}

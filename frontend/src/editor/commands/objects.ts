import { getCatalogItem, getDefaultMaterialSlots } from '../../catalog';
import { newId } from '../../scene/ids';
import type { ObjectSize, Scene, Vec2 } from '../../scene/types';
import { CommandError } from './errors';

export interface AddObjectArgs {
  floorId: string;
  catalogId: string;
  position: Vec2;
  name?: string;
  elevation?: number;
  rotationDeg?: number;
  size?: ObjectSize;
  materialSlots?: Record<string, string>;
}

export function addObjectCommand(draft: Scene, args: AddObjectArgs): string {
  const floor = draft.floors.find((f) => f.id === args.floorId);
  if (!floor) throw new CommandError('Target floor does not exist.');

  const catalogItem = getCatalogItem(args.catalogId);
  const isCustomGlb = args.catalogId.startsWith('custom:');
  if (!catalogItem && !isCustomGlb) {
    throw new CommandError(`Unknown catalog item "${args.catalogId}".`);
  }

  const size = args.size ?? (catalogItem ? { ...catalogItem.defaultSize } : { width: 1, depth: 1, height: 1 });
  const defaultElev =
    args.elevation !== undefined
      ? args.elevation
      : catalogItem?.flags.mount === 'ceiling'
        ? Math.max(0, floor.height - size.height - 0.05)
        : catalogItem?.flags.mount === 'wall'
          ? 1.2
          : 0;

  const id = newId();
  draft.objects.push({
    id,
    floorId: args.floorId,
    catalogId: args.catalogId,
    name: args.name ?? catalogItem?.name ?? 'Custom 3D Model',
    position: { x: args.position.x, y: args.position.y },
    elevation: defaultElev,
    rotationDeg: args.rotationDeg ?? 0,
    size: { ...size },
    materialSlots: args.materialSlots ?? (catalogItem ? getDefaultMaterialSlots(catalogItem) : {}),
  });
  return id;
}

export interface UpdateObjectArgs {
  objectId: string;
  name?: string;
  position?: Vec2;
  elevation?: number;
  rotationDeg?: number;
  size?: Partial<ObjectSize>;
  materialSlot?: { slot: string; materialId: string };
}

export function updateObjectCommand(draft: Scene, args: UpdateObjectArgs): void {
  const obj = draft.objects.find((o) => o.id === args.objectId);
  if (!obj) throw new CommandError('Object not found.');

  if (args.name !== undefined && args.name.trim()) obj.name = args.name.trim();
  if (args.position !== undefined) obj.position = { x: args.position.x, y: args.position.y };
  if (args.elevation !== undefined) {
    if (args.elevation < -5 || args.elevation > 20) throw new CommandError('Elevation must be between -5 m and 20 m.');
    obj.elevation = args.elevation;
  }
  if (args.rotationDeg !== undefined) {
    obj.rotationDeg = ((args.rotationDeg % 360) + 360) % 360;
  }
  if (args.size !== undefined) {
    const nextW = args.size.width ?? obj.size.width;
    const nextD = args.size.depth ?? obj.size.depth;
    const nextH = args.size.height ?? obj.size.height;
    if (nextW < 0.05 || nextD < 0.05 || nextH < 0.02 || nextW > 50 || nextD > 50 || nextH > 30) {
      throw new CommandError('Object dimensions out of valid range.');
    }
    obj.size = { width: nextW, depth: nextD, height: nextH };
  }
  if (args.materialSlot !== undefined) {
    if (!draft.materials[args.materialSlot.materialId]) throw new CommandError('Material not found.');
    obj.materialSlots[args.materialSlot.slot] = args.materialSlot.materialId;
  }
}

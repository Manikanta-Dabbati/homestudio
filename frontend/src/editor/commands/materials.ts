import { newId } from '../../scene/ids';
import type { MaterialDef, Scene } from '../../scene/types';
import { CommandError } from './errors';

export type MaterialTarget =
  | { kind: 'wall'; wallId: string; side: 'left' | 'right' }
  | { kind: 'room'; roomId: string; surface: 'floor' | 'ceiling' }
  | { kind: 'roof'; roofId: string }
  | { kind: 'slab'; slabId: string }
  | { kind: 'stair'; stairId: string }
  | { kind: 'opening'; openingId: string; part: 'frame' | 'panel' }
  | { kind: 'object'; objectId: string; slot: string }
  | { kind: 'siteArea'; siteAreaId: string }
  | { kind: 'plot' };

function countMaterialUses(scene: Scene, matId: string): number {
  let count = 0;
  if (scene.plot.terrainMaterialId === matId) count++;
  for (const w of scene.walls) {
    if (w.leftMaterialId === matId) count++;
    if (w.rightMaterialId === matId) count++;
  }
  for (const o of scene.openings) {
    if (o.frameMaterialId === matId) count++;
    if (o.panelMaterialId === matId) count++;
  }
  for (const r of scene.rooms) {
    if (r.floorMaterialId === matId) count++;
    if (r.ceilingMaterialId === matId) count++;
  }
  for (const s of scene.slabs) {
    if (s.materialId === matId) count++;
    if (s.railing?.materialId === matId) count++;
  }
  for (const rf of scene.roofs) {
    if (rf.materialId === matId) count++;
  }
  for (const st of scene.stairs) {
    if (st.materialId === matId) count++;
  }
  for (const obj of scene.objects) {
    for (const v of Object.values(obj.materialSlots)) {
      if (v === matId) count++;
    }
  }
  for (const sa of scene.siteAreas) {
    if (sa.materialId === matId) count++;
  }
  return count;
}

function getTargetMaterialId(scene: Scene, target: MaterialTarget): string | null {
  switch (target.kind) {
    case 'wall': {
      const w = scene.walls.find((x) => x.id === target.wallId);
      return w ? (target.side === 'left' ? w.leftMaterialId : w.rightMaterialId) : null;
    }
    case 'room': {
      const r = scene.rooms.find((x) => x.id === target.roomId);
      return r ? (target.surface === 'floor' ? r.floorMaterialId : r.ceilingMaterialId) : null;
    }
    case 'roof':
      return scene.roofs.find((x) => x.id === target.roofId)?.materialId ?? null;
    case 'slab':
      return scene.slabs.find((x) => x.id === target.slabId)?.materialId ?? null;
    case 'stair':
      return scene.stairs.find((x) => x.id === target.stairId)?.materialId ?? null;
    case 'opening': {
      const o = scene.openings.find((x) => x.id === target.openingId);
      return o ? (target.part === 'frame' ? o.frameMaterialId : o.panelMaterialId) : null;
    }
    case 'object':
      return scene.objects.find((x) => x.id === target.objectId)?.materialSlots[target.slot] ?? null;
    case 'siteArea':
      return scene.siteAreas.find((x) => x.id === target.siteAreaId)?.materialId ?? null;
    case 'plot':
      return scene.plot.terrainMaterialId;
  }
}

function setTargetMaterialId(draft: Scene, target: MaterialTarget, matId: string): void {
  switch (target.kind) {
    case 'wall': {
      const w = draft.walls.find((x) => x.id === target.wallId);
      if (w) {
        if (target.side === 'left') w.leftMaterialId = matId;
        else w.rightMaterialId = matId;
      }
      break;
    }
    case 'room': {
      const r = draft.rooms.find((x) => x.id === target.roomId);
      if (r) {
        if (target.surface === 'floor') r.floorMaterialId = matId;
        else r.ceilingMaterialId = matId;
      }
      break;
    }
    case 'roof': {
      const rf = draft.roofs.find((x) => x.id === target.roofId);
      if (rf) rf.materialId = matId;
      break;
    }
    case 'slab': {
      const sl = draft.slabs.find((x) => x.id === target.slabId);
      if (sl) sl.materialId = matId;
      break;
    }
    case 'stair': {
      const st = draft.stairs.find((x) => x.id === target.stairId);
      if (st) st.materialId = matId;
      break;
    }
    case 'opening': {
      const o = draft.openings.find((x) => x.id === target.openingId);
      if (o) {
        if (target.part === 'frame') o.frameMaterialId = matId;
        else o.panelMaterialId = matId;
      }
      break;
    }
    case 'object': {
      const obj = draft.objects.find((x) => x.id === target.objectId);
      if (obj) obj.materialSlots[target.slot] = matId;
      break;
    }
    case 'siteArea': {
      const sa = draft.siteAreas.find((x) => x.id === target.siteAreaId);
      if (sa) sa.materialId = matId;
      break;
    }
    case 'plot':
      draft.plot.terrainMaterialId = matId;
      break;
  }
}

/**
 * Copy-on-write material property editor:
 * If the material is shared by multiple surfaces or is a built-in preset (`mat-*`),
 * duplicates it into a new custom material and reassigns ONLY the edited target so unrelated surfaces never change.
 */
export function editTargetMaterialCommand(
  draft: Scene,
  target: MaterialTarget,
  patch: Partial<Omit<MaterialDef, 'id'>>,
): string {
  const currentId = getTargetMaterialId(draft, target);
  if (!currentId) throw new CommandError('Target surface not found.');
  const base = draft.materials[currentId];
  if (!base) throw new CommandError('Material definition not found.');

  const isShared = currentId.startsWith('mat-') || countMaterialUses(draft, currentId) > 1;
  if (isShared) {
    const customId = `custom-${newId().slice(0, 8)}`;
    draft.materials[customId] = {
      ...base,
      ...patch,
      id: customId,
      name: patch.name ?? `${base.name} (Custom)`,
    };
    setTargetMaterialId(draft, target, customId);
    return customId;
  }

  Object.assign(base, patch);
  return currentId;
}

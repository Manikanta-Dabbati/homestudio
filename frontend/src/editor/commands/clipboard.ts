import { newId } from '../../scene/ids';
import type { Opening, Scene, SceneObject, SiteArea, Slab, Stair, Wall } from '../../scene/types';
import type { SelectionItem } from '../store';
import { CommandError } from './errors';
import { addWallCommand } from './walls';

export interface ClipboardPayload {
  walls: Wall[];
  openings: Opening[];
  stairs: Stair[];
  objects: SceneObject[];
  slabs: Slab[];
  siteAreas: SiteArea[];
}

export function extractClipboardPayload(scene: Scene, selection: readonly SelectionItem[]): ClipboardPayload | null {
  const wallIds = new Set(selection.filter((s) => s.type === 'wall').map((s) => s.id));
  const stairIds = new Set(selection.filter((s) => s.type === 'stair').map((s) => s.id));
  const objectIds = new Set(selection.filter((s) => s.type === 'object').map((s) => s.id));
  const slabIds = new Set(selection.filter((s) => s.type === 'slab').map((s) => s.id));
  const siteIds = new Set(selection.filter((s) => s.type === 'siteArea').map((s) => s.id));

  const walls = scene.walls.filter((w) => wallIds.has(w.id)).map((w) => ({ ...w, start: { ...w.start }, end: { ...w.end } }));
  const openings = scene.openings.filter((o) => wallIds.has(o.wallId)).map((o) => ({ ...o }));
  const stairs = scene.stairs.filter((s) => stairIds.has(s.id)).map((s) => ({ ...s, position: { ...s.position } }));
  const objects = scene.objects
    .filter((o) => objectIds.has(o.id))
    .map((o) => ({ ...o, position: { ...o.position }, size: { ...o.size }, materialSlots: { ...o.materialSlots } }));
  const slabs = scene.slabs
    .filter((s) => slabIds.has(s.id))
    .map((s) => ({ ...s, polygon: s.polygon ? s.polygon.map((p) => ({ ...p })) : null }));
  const siteAreas = scene.siteAreas
    .filter((s) => siteIds.has(s.id))
    .map((s) => ({ ...s, polygon: s.polygon.map((p) => ({ ...p })) }));

  if (
    walls.length === 0 &&
    stairs.length === 0 &&
    objects.length === 0 &&
    slabs.length === 0 &&
    siteAreas.length === 0
  ) {
    return null;
  }

  return { walls, openings, stairs, objects, slabs, siteAreas };
}

export function pasteClipboardCommand(
  draft: Scene,
  payload: ClipboardPayload,
  targetFloorId: string,
  offset = 0.5,
): SelectionItem[] {
  const targetFloor = draft.floors.find((f) => f.id === targetFloorId);
  if (!targetFloor) throw new CommandError('Target floor not found.');

  const createdSelection: SelectionItem[] = [];
  const oldWallToNewWallId = new Map<string, string>();

  for (const w of payload.walls) {
    const kind = w.kind === 'boundary' && targetFloor.index !== 0 ? 'building' : w.kind;
    const addedIds = addWallCommand(draft, {
      floorId: targetFloorId,
      start: { x: w.start.x + offset, y: w.start.y + offset },
      end: { x: w.end.x + offset, y: w.end.y + offset },
      thickness: w.thickness,
      height: w.height,
      kind,
      leftMaterialId: w.leftMaterialId,
      rightMaterialId: w.rightMaterialId,
    });
    if (addedIds[0]) {
      oldWallToNewWallId.set(w.id, addedIds[0]);
      for (const id of addedIds) {
        createdSelection.push({ type: 'wall', id });
      }
    }
  }

  for (const o of payload.openings) {
    const newWallId = oldWallToNewWallId.get(o.wallId);
    if (!newWallId) continue;
    draft.openings.push({
      ...o,
      id: newId(),
      wallId: newWallId,
    });
  }

  const nextFloor = draft.floors.find((f) => f.index === targetFloor.index + 1);
  for (const st of payload.stairs) {
    if (!nextFloor) continue;
    const id = newId();
    draft.stairs.push({
      ...st,
      id,
      floorId: targetFloorId,
      toFloorId: nextFloor.id,
      position: { x: st.position.x + offset, y: st.position.y + offset },
    });
    createdSelection.push({ type: 'stair', id });
  }

  for (const obj of payload.objects) {
    const id = newId();
    draft.objects.push({
      ...obj,
      id,
      floorId: targetFloorId,
      position: { x: obj.position.x + offset, y: obj.position.y + offset },
      size: { ...obj.size },
      materialSlots: { ...obj.materialSlots },
    });
    createdSelection.push({ type: 'object', id });
  }

  for (const sl of payload.slabs) {
    const id = newId();
    draft.slabs.push({
      ...sl,
      id,
      floorId: targetFloorId,
      polygon: sl.polygon ? sl.polygon.map((p) => ({ x: p.x + offset, y: p.y + offset })) : null,
      railing: sl.railing ? { ...sl.railing } : null,
    });
    createdSelection.push({ type: 'slab', id });
  }

  for (const sa of payload.siteAreas) {
    const id = newId();
    draft.siteAreas.push({
      ...sa,
      id,
      polygon: sa.polygon.map((p) => ({ x: p.x + offset, y: p.y + offset })),
    });
    createdSelection.push({ type: 'siteArea', id });
  }

  return createdSelection;
}

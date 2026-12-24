import type { Scene } from '../../scene/types';
import type { SelectionItem } from '../store';

export function deleteEntitiesCommand(draft: Scene, items: readonly SelectionItem[]): void {
  const wallIds = new Set(items.filter((i) => i.type === 'wall').map((i) => i.id));
  const openingIds = new Set(items.filter((i) => i.type === 'opening').map((i) => i.id));
  const slabIds = new Set(items.filter((i) => i.type === 'slab').map((i) => i.id));
  const roofIds = new Set(items.filter((i) => i.type === 'roof').map((i) => i.id));
  const stairIds = new Set(items.filter((i) => i.type === 'stair').map((i) => i.id));
  const objectIds = new Set(items.filter((i) => i.type === 'object').map((i) => i.id));
  const siteIds = new Set(items.filter((i) => i.type === 'siteArea').map((i) => i.id));
  const tracingIds = new Set(items.filter((i) => i.type === 'tracing').map((i) => i.id));

  if (wallIds.size > 0) {
    draft.walls = draft.walls.filter((w) => !wallIds.has(w.id));
    draft.openings = draft.openings.filter((o) => !wallIds.has(o.wallId));
  }
  if (openingIds.size > 0) {
    draft.openings = draft.openings.filter((o) => !openingIds.has(o.id));
  }
  if (slabIds.size > 0) {
    draft.slabs = draft.slabs.filter((s) => !slabIds.has(s.id));
  }
  if (roofIds.size > 0) {
    draft.roofs = draft.roofs.filter((r) => !roofIds.has(r.id));
  }
  if (stairIds.size > 0) {
    draft.stairs = draft.stairs.filter((s) => !stairIds.has(s.id));
  }
  if (objectIds.size > 0) {
    draft.objects = draft.objects.filter((o) => !objectIds.has(o.id));
  }
  if (siteIds.size > 0) {
    draft.siteAreas = draft.siteAreas.filter((s) => !siteIds.has(s.id));
  }
  if (tracingIds.size > 0) {
    draft.tracingImages = draft.tracingImages.filter((t) => !tracingIds.has(t.id));
  }
}

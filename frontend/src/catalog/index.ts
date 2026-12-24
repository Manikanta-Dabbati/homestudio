import { BEDROOM_KITCHEN_BATH_ITEMS } from './items/bedroomKitchenBath';
import { LIGHTING_DECOR_OUTDOOR_ITEMS } from './items/lightingDecorOutdoor';
import { LIVING_AND_DINING_ITEMS } from './items/livingDining';
import { PARAMETRIC_ASSET_LICENSE, type CatalogCategory, type CatalogItem } from './types';

export * from './types';

export const CATALOG_ITEMS: readonly CatalogItem[] = [
  ...LIVING_AND_DINING_ITEMS,
  ...BEDROOM_KITCHEN_BATH_ITEMS,
  ...LIGHTING_DECOR_OUTDOOR_ITEMS,
];

const catalogById = new Map<string, CatalogItem>(CATALOG_ITEMS.map((item) => [item.id, item]));

export function getCatalogItem(catalogId: string): CatalogItem | undefined {
  return catalogById.get(catalogId);
}

export function searchCatalog(query: string, category: CatalogCategory | 'all' = 'all'): CatalogItem[] {
  const q = query.trim().toLowerCase();
  return CATALOG_ITEMS.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export function getDefaultMaterialSlots(item: CatalogItem): Record<string, string> {
  const slots: Record<string, string> = {};
  for (const s of item.slots) {
    slots[s.name] = s.defaultMaterialId;
  }
  return slots;
}

export const CATALOG_LICENSE_SUMMARY = {
  totalItems: CATALOG_ITEMS.length,
  license: PARAMETRIC_ASSET_LICENSE,
  externalDependencies: false,
};

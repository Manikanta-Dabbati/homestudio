import type { ObjectSize } from '../scene/types';

export type CatalogCategory =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'dining'
  | 'lighting'
  | 'decor'
  | 'outdoor';

export interface CatalogMaterialSlot {
  name: string;
  label: string;
  defaultMaterialId: string;
}

export interface CatalogFlags {
  allowOverlap: boolean;
  mount: 'floor' | 'wall' | 'ceiling';
  outdoor: boolean;
  light?: boolean;
}

export interface CatalogPart {
  shape: 'box' | 'cylinder' | 'sphere' | 'cone';
  /** Center position in local meters: X in [-w/2, w/2], Y in [0, h], Z in [-d/2, d/2] */
  position: [number, number, number];
  /** [width/diameterX, height, depth/diameterZ] */
  size: [number, number, number];
  rotation?: [number, number, number];
  slot: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: CatalogCategory;
  tags: string[];
  defaultSize: ObjectSize;
  slots: CatalogMaterialSlot[];
  flags: CatalogFlags;
  license: string;
  build: (size: ObjectSize) => CatalogPart[];
}

export const PARAMETRIC_ASSET_LICENSE = 'Original parametric asset, MIT, HomeStudio';

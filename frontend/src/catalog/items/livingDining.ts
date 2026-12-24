import { PARAMETRIC_ASSET_LICENSE, type CatalogItem, type CatalogPart } from '../types';
import type { ObjectSize } from '../../scene/types';

function fourLegs(s: ObjectSize, legH: number, legW: number, inset: number, slot: string): CatalogPart[] {
  const lx = s.width / 2 - inset;
  const lz = s.depth / 2 - inset;
  return [
    { shape: 'box', position: [-lx, legH / 2, -lz], size: [legW, legH, legW], slot },
    { shape: 'box', position: [lx, legH / 2, -lz], size: [legW, legH, legW], slot },
    { shape: 'box', position: [-lx, legH / 2, lz], size: [legW, legH, legW], slot },
    { shape: 'box', position: [lx, legH / 2, lz], size: [legW, legH, legW], slot },
  ];
}

export const LIVING_AND_DINING_ITEMS: CatalogItem[] = [
  {
    id: 'sofa-3seat',
    name: '3-Seat Sofa',
    category: 'living',
    tags: ['couch', 'seating', 'lounge'],
    defaultSize: { width: 2.2, depth: 0.92, height: 0.82 },
    slots: [
      { name: 'upholstery', label: 'Upholstery', defaultMaterialId: 'mat-fabric-linen' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-wood-walnut' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => {
      const legH = 0.12;
      const seatH = s.height * 0.36;
      const armW = Math.min(0.18, s.width * 0.1);
      const backD = Math.min(0.22, s.depth * 0.25);
      return [
        ...fourLegs(s, legH, 0.06, 0.1, 'legs'),
        { shape: 'box', position: [0, legH + seatH / 2, 0.04], size: [s.width - armW * 2, seatH, s.depth - 0.08], slot: 'upholstery' },
        { shape: 'box', position: [0, legH + (s.height - legH) / 2, -s.depth / 2 + backD / 2], size: [s.width, s.height - legH, backD], slot: 'upholstery' },
        { shape: 'box', position: [-s.width / 2 + armW / 2, legH + (s.height * 0.6) / 2, 0], size: [armW, s.height * 0.6, s.depth], slot: 'upholstery' },
        { shape: 'box', position: [s.width / 2 - armW / 2, legH + (s.height * 0.6) / 2, 0], size: [armW, s.height * 0.6, s.depth], slot: 'upholstery' },
      ];
    },
  },
  {
    id: 'sectional-sofa',
    name: 'L-Sectional Sofa',
    category: 'living',
    tags: ['couch', 'corner', 'seating'],
    defaultSize: { width: 2.6, depth: 1.75, height: 0.82 },
    slots: [
      { name: 'upholstery', label: 'Upholstery', defaultMaterialId: 'mat-fabric-charcoal' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, 0.24, -s.depth / 2 + 0.45], size: [s.width, 0.36, 0.9], slot: 'upholstery' },
      { shape: 'box', position: [0, 0.56, -s.depth / 2 + 0.11], size: [s.width, 0.52, 0.22], slot: 'upholstery' },
      { shape: 'box', position: [s.width / 2 - 0.45, 0.24, 0.05], size: [0.9, 0.36, s.depth - 0.1], slot: 'upholstery' },
      { shape: 'box', position: [-s.width / 2 + 0.09, 0.36, -s.depth / 2 + 0.45], size: [0.18, 0.54, 0.9], slot: 'upholstery' },
      { shape: 'box', position: [s.width / 2 - 0.09, 0.36, 0.05], size: [0.18, 0.54, s.depth - 0.1], slot: 'upholstery' },
      ...fourLegs(s, 0.08, 0.05, 0.12, 'legs'),
    ],
  },
  {
    id: 'armchair',
    name: 'Accent Armchair',
    category: 'living',
    tags: ['chair', 'seating', 'lounge'],
    defaultSize: { width: 0.86, depth: 0.84, height: 0.82 },
    slots: [
      { name: 'upholstery', label: 'Fabric', defaultMaterialId: 'mat-fabric-terracotta' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-wood-oak' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      ...fourLegs(s, 0.18, 0.05, 0.09, 'legs'),
      { shape: 'box', position: [0, 0.32, 0.04], size: [s.width - 0.2, 0.24, s.depth - 0.14], slot: 'upholstery' },
      { shape: 'box', position: [0, 0.54, -s.depth / 2 + 0.1], size: [s.width, s.height - 0.24, 0.2], slot: 'upholstery' },
      { shape: 'box', position: [-s.width / 2 + 0.08, 0.44, 0], size: [0.16, 0.38, s.depth - 0.06], slot: 'upholstery' },
      { shape: 'box', position: [s.width / 2 - 0.08, 0.44, 0], size: [0.16, 0.38, s.depth - 0.06], slot: 'upholstery' },
    ],
  },
  {
    id: 'coffee-table',
    name: 'Coffee Table',
    category: 'living',
    tags: ['table', 'living'],
    defaultSize: { width: 1.2, depth: 0.65, height: 0.42 },
    slots: [
      { name: 'top', label: 'Tabletop', defaultMaterialId: 'mat-wood-oak' },
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height - 0.025, 0], size: [s.width, 0.05, s.depth], slot: 'top' },
      ...fourLegs(s, s.height - 0.05, 0.04, 0.08, 'frame'),
    ],
  },
  {
    id: 'tv-console',
    name: 'Media Console & TV',
    category: 'living',
    tags: ['tv', 'cabinet', 'entertainment'],
    defaultSize: { width: 1.8, depth: 0.45, height: 1.25 },
    slots: [
      { name: 'cabinet', label: 'Cabinet', defaultMaterialId: 'mat-wood-walnut' },
      { name: 'screen', label: 'Screen', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => {
      const cabH = Math.min(0.5, s.height * 0.42);
      const tvH = s.height - cabH - 0.08;
      return [
        { shape: 'box', position: [0, cabH / 2 + 0.06, 0], size: [s.width, cabH - 0.06, s.depth], slot: 'cabinet' },
        ...fourLegs(s, 0.08, 0.04, 0.08, 'screen'),
        { shape: 'box', position: [0, cabH + 0.04, 0], size: [0.35, 0.08, 0.16], slot: 'screen' },
        { shape: 'box', position: [0, cabH + 0.08 + tvH / 2, -0.02], size: [s.width * 0.78, tvH, 0.05], slot: 'screen' },
      ];
    },
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf Unit',
    category: 'living',
    tags: ['storage', 'shelf', 'study'],
    defaultSize: { width: 1.0, depth: 0.35, height: 1.95 },
    slots: [{ name: 'wood', label: 'Wood', defaultMaterialId: 'mat-wood-oak' }],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => {
      const parts: CatalogPart[] = [
        { shape: 'box', position: [-s.width / 2 + 0.02, s.height / 2, 0], size: [0.04, s.height, s.depth], slot: 'wood' },
        { shape: 'box', position: [s.width / 2 - 0.02, s.height / 2, 0], size: [0.04, s.height, s.depth], slot: 'wood' },
        { shape: 'box', position: [0, s.height / 2, -s.depth / 2 + 0.015], size: [s.width, s.height, 0.03], slot: 'wood' },
      ];
      for (let i = 0; i <= 4; i++) {
        parts.push({
          shape: 'box',
          position: [0, 0.04 + ((s.height - 0.08) * i) / 4, 0],
          size: [s.width - 0.04, 0.035, s.depth],
          slot: 'wood',
        });
      }
      return parts;
    },
  },
  {
    id: 'area-rug',
    name: 'Woven Area Rug',
    category: 'living',
    tags: ['rug', 'carpet', 'decor'],
    defaultSize: { width: 2.6, depth: 1.8, height: 0.02 },
    slots: [{ name: 'fabric', label: 'Rug', defaultMaterialId: 'mat-fabric-linen' }],
    flags: { allowOverlap: true, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [{ shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'fabric' }],
  },
  // Dining & Study
  {
    id: 'dining-table-6',
    name: '6-Seat Dining Table',
    category: 'dining',
    tags: ['table', 'dining'],
    defaultSize: { width: 1.8, depth: 0.95, height: 0.76 },
    slots: [
      { name: 'top', label: 'Tabletop', defaultMaterialId: 'mat-wood-oak' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-wood-walnut' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height - 0.025, 0], size: [s.width, 0.05, s.depth], slot: 'top' },
      ...fourLegs(s, s.height - 0.05, 0.06, 0.1, 'legs'),
    ],
  },
  {
    id: 'dining-table-round',
    name: 'Round Dining Table',
    category: 'dining',
    tags: ['table', 'round', 'breakfast'],
    defaultSize: { width: 1.2, depth: 1.2, height: 0.76 },
    slots: [
      { name: 'top', label: 'Top', defaultMaterialId: 'mat-stone-marble' },
      { name: 'base', label: 'Pedestal', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'cylinder', position: [0, s.height - 0.025, 0], size: [s.width, 0.05, s.depth], slot: 'top' },
      { shape: 'cylinder', position: [0, (s.height - 0.05) / 2, 0], size: [0.16, s.height - 0.05, 0.16], slot: 'base' },
      { shape: 'cylinder', position: [0, 0.025, 0], size: [s.width * 0.45, 0.05, s.depth * 0.45], slot: 'base' },
    ],
  },
  {
    id: 'dining-chair',
    name: 'Dining Chair',
    category: 'dining',
    tags: ['chair', 'seating'],
    defaultSize: { width: 0.48, depth: 0.5, height: 0.84 },
    slots: [
      { name: 'seat', label: 'Seat', defaultMaterialId: 'mat-fabric-linen' },
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-wood-oak' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      ...fourLegs(s, 0.44, 0.035, 0.06, 'frame'),
      { shape: 'box', position: [0, 0.46, 0], size: [s.width, 0.05, s.depth], slot: 'seat' },
      { shape: 'box', position: [0, 0.46 + (s.height - 0.46) / 2, -s.depth / 2 + 0.03], size: [s.width, s.height - 0.46, 0.05], slot: 'frame' },
    ],
  },
  {
    id: 'sideboard',
    name: 'Dining Sideboard',
    category: 'dining',
    tags: ['credenza', 'buffet', 'storage'],
    defaultSize: { width: 1.6, depth: 0.45, height: 0.82 },
    slots: [
      { name: 'body', label: 'Cabinet', defaultMaterialId: 'mat-wood-walnut' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-metal-brass' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      ...fourLegs(s, 0.16, 0.04, 0.08, 'legs'),
      { shape: 'box', position: [0, 0.16 + (s.height - 0.16) / 2, 0], size: [s.width, s.height - 0.16, s.depth], slot: 'body' },
    ],
  },
  {
    id: 'office-desk',
    name: 'Study / Office Desk',
    category: 'dining',
    tags: ['desk', 'work', 'study'],
    defaultSize: { width: 1.45, depth: 0.72, height: 0.75 },
    slots: [
      { name: 'top', label: 'Desktop', defaultMaterialId: 'mat-wood-birch' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height - 0.025, 0], size: [s.width, 0.05, s.depth], slot: 'top' },
      ...fourLegs(s, s.height - 0.05, 0.045, 0.08, 'legs'),
      { shape: 'box', position: [s.width / 2 - 0.22, (s.height - 0.08) / 2, 0], size: [0.38, s.height - 0.08, s.depth - 0.08], slot: 'top' },
    ],
  },
];

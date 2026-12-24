import { PARAMETRIC_ASSET_LICENSE, type CatalogItem } from '../types';
import type { ObjectSize } from '../../scene/types';

function buildBed(s: ObjectSize) {
  const baseH = 0.24;
  const mattH = 0.24;
  return [
    { shape: 'box' as const, position: [0, baseH / 2, 0] as [number, number, number], size: [s.width, baseH, s.depth] as [number, number, number], slot: 'frame' },
    { shape: 'box' as const, position: [0, baseH + mattH / 2, 0.04] as [number, number, number], size: [s.width - 0.08, mattH, s.depth - 0.14] as [number, number, number], slot: 'bedding' },
    { shape: 'box' as const, position: [0, s.height / 2, -s.depth / 2 + 0.05] as [number, number, number], size: [s.width, s.height, 0.1] as [number, number, number], slot: 'frame' },
    { shape: 'box' as const, position: [-s.width * 0.22, baseH + mattH + 0.07, -s.depth / 2 + 0.32] as [number, number, number], size: [s.width * 0.36, 0.14, 0.38] as [number, number, number], slot: 'pillow' },
    ...(s.width > 1.3
      ? [{ shape: 'box' as const, position: [s.width * 0.22, baseH + mattH + 0.07, -s.depth / 2 + 0.32] as [number, number, number], size: [s.width * 0.36, 0.14, 0.38] as [number, number, number], slot: 'pillow' }]
      : []),
  ];
}

export const BEDROOM_KITCHEN_BATH_ITEMS: CatalogItem[] = [
  // Bedroom (6)
  {
    id: 'bed-queen',
    name: 'Queen Bed',
    category: 'bedroom',
    tags: ['bed', 'sleep', 'master'],
    defaultSize: { width: 1.65, depth: 2.1, height: 1.1 },
    slots: [
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-wood-oak' },
      { name: 'bedding', label: 'Duvet', defaultMaterialId: 'mat-fabric-linen' },
      { name: 'pillow', label: 'Pillows', defaultMaterialId: 'mat-paint-white' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: buildBed,
  },
  {
    id: 'bed-king',
    name: 'King Bed',
    category: 'bedroom',
    tags: ['bed', 'master'],
    defaultSize: { width: 2.0, depth: 2.15, height: 1.15 },
    slots: [
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-wood-walnut' },
      { name: 'bedding', label: 'Duvet', defaultMaterialId: 'mat-fabric-navy' },
      { name: 'pillow', label: 'Pillows', defaultMaterialId: 'mat-paint-white' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: buildBed,
  },
  {
    id: 'bed-single',
    name: 'Single Bed',
    category: 'bedroom',
    tags: ['bed', 'twin', 'kids'],
    defaultSize: { width: 1.05, depth: 2.0, height: 0.95 },
    slots: [
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-wood-birch' },
      { name: 'bedding', label: 'Duvet', defaultMaterialId: 'mat-paint-sage' },
      { name: 'pillow', label: 'Pillow', defaultMaterialId: 'mat-paint-white' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: buildBed,
  },
  {
    id: 'nightstand',
    name: 'Nightstand',
    category: 'bedroom',
    tags: ['bedside', 'table'],
    defaultSize: { width: 0.5, depth: 0.42, height: 0.55 },
    slots: [
      { name: 'body', label: 'Body', defaultMaterialId: 'mat-wood-oak' },
      { name: 'handle', label: 'Hardware', defaultMaterialId: 'mat-metal-brass' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [0, s.height * 0.72, s.depth / 2 + 0.015], size: [0.12, 0.025, 0.03], slot: 'handle' },
    ],
  },
  {
    id: 'wardrobe',
    name: 'Double Wardrobe',
    category: 'bedroom',
    tags: ['closet', 'storage'],
    defaultSize: { width: 1.4, depth: 0.6, height: 2.15 },
    slots: [
      { name: 'body', label: 'Cabinet', defaultMaterialId: 'mat-wood-birch' },
      { name: 'handle', label: 'Handles', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [-0.06, s.height * 0.5, s.depth / 2 + 0.02], size: [0.025, 0.35, 0.03], slot: 'handle' },
      { shape: 'box', position: [0.06, s.height * 0.5, s.depth / 2 + 0.02], size: [0.025, 0.35, 0.03], slot: 'handle' },
    ],
  },
  {
    id: 'dresser',
    name: 'Chest of Drawers',
    category: 'bedroom',
    tags: ['dresser', 'storage'],
    defaultSize: { width: 1.1, depth: 0.48, height: 0.88 },
    slots: [
      { name: 'body', label: 'Body', defaultMaterialId: 'mat-wood-oak' },
      { name: 'handle', label: 'Pulls', defaultMaterialId: 'mat-metal-brass' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [0, s.height * 0.25, s.depth / 2 + 0.015], size: [0.16, 0.02, 0.025], slot: 'handle' },
      { shape: 'box', position: [0, s.height * 0.55, s.depth / 2 + 0.015], size: [0.16, 0.02, 0.025], slot: 'handle' },
      { shape: 'box', position: [0, s.height * 0.82, s.depth / 2 + 0.015], size: [0.16, 0.02, 0.025], slot: 'handle' },
    ],
  },

  // Kitchen (7)
  {
    id: 'kitchen-base-cabinet',
    name: 'Kitchen Counter Run',
    category: 'kitchen',
    tags: ['counter', 'cabinet', 'kitchen'],
    defaultSize: { width: 1.8, depth: 0.62, height: 0.9 },
    slots: [
      { name: 'cabinet', label: 'Cabinetry', defaultMaterialId: 'mat-paint-warm-grey' },
      { name: 'counter', label: 'Countertop', defaultMaterialId: 'mat-stone-marble' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, (s.height - 0.04) / 2, 0], size: [s.width, s.height - 0.04, s.depth - 0.02], slot: 'cabinet' },
      { shape: 'box', position: [0, s.height - 0.02, 0], size: [s.width + 0.02, 0.04, s.depth + 0.02], slot: 'counter' },
    ],
  },
  {
    id: 'kitchen-island',
    name: 'Kitchen Island',
    category: 'kitchen',
    tags: ['island', 'counter', 'bar'],
    defaultSize: { width: 2.0, depth: 0.95, height: 0.92 },
    slots: [
      { name: 'base', label: 'Base', defaultMaterialId: 'mat-paint-slate' },
      { name: 'counter', label: 'Countertop', defaultMaterialId: 'mat-stone-marble' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, (s.height - 0.04) / 2, -0.08], size: [s.width - 0.08, s.height - 0.04, s.depth - 0.24], slot: 'base' },
      { shape: 'box', position: [0, s.height - 0.02, 0], size: [s.width, 0.045, s.depth], slot: 'counter' },
    ],
  },
  {
    id: 'kitchen-sink',
    name: 'Kitchen Sink Unit',
    category: 'kitchen',
    tags: ['sink', 'faucet', 'kitchen'],
    defaultSize: { width: 0.9, depth: 0.62, height: 0.9 },
    slots: [
      { name: 'cabinet', label: 'Cabinet', defaultMaterialId: 'mat-paint-warm-grey' },
      { name: 'counter', label: 'Counter', defaultMaterialId: 'mat-stone-marble' },
      { name: 'metal', label: 'Basin & Faucet', defaultMaterialId: 'mat-metal-steel' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, (s.height - 0.04) / 2, 0], size: [s.width, s.height - 0.04, s.depth - 0.02], slot: 'cabinet' },
      { shape: 'box', position: [0, s.height - 0.02, 0], size: [s.width, 0.04, s.depth], slot: 'counter' },
      { shape: 'box', position: [0, s.height + 0.005, 0.02], size: [s.width * 0.65, 0.02, s.depth * 0.6], slot: 'metal' },
      { shape: 'cylinder', position: [0, s.height + 0.14, -s.depth / 2 + 0.1], size: [0.035, 0.26, 0.035], slot: 'metal' },
    ],
  },
  {
    id: 'refrigerator',
    name: 'French-Door Fridge',
    category: 'kitchen',
    tags: ['fridge', 'appliance'],
    defaultSize: { width: 0.9, depth: 0.74, height: 1.85 },
    slots: [
      { name: 'body', label: 'Steel Finish', defaultMaterialId: 'mat-metal-steel' },
      { name: 'handle', label: 'Handles', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [-0.06, s.height * 0.65, s.depth / 2 + 0.025], size: [0.025, 0.5, 0.03], slot: 'handle' },
      { shape: 'box', position: [0.06, s.height * 0.65, s.depth / 2 + 0.025], size: [0.025, 0.5, 0.03], slot: 'handle' },
    ],
  },
  {
    id: 'stove-range',
    name: 'Cooktop & Oven Range',
    category: 'kitchen',
    tags: ['oven', 'stove', 'appliance'],
    defaultSize: { width: 0.78, depth: 0.65, height: 0.92 },
    slots: [
      { name: 'body', label: 'Body', defaultMaterialId: 'mat-metal-steel' },
      { name: 'top', label: 'Burners', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [0, s.height + 0.015, 0], size: [s.width - 0.04, 0.03, s.depth - 0.04], slot: 'top' },
      { shape: 'cylinder', position: [-0.18, s.height + 0.035, -0.13], size: [0.16, 0.02, 0.16], slot: 'top' },
      { shape: 'cylinder', position: [0.18, s.height + 0.035, -0.13], size: [0.16, 0.02, 0.16], slot: 'top' },
      { shape: 'cylinder', position: [-0.18, s.height + 0.035, 0.13], size: [0.18, 0.02, 0.18], slot: 'top' },
      { shape: 'cylinder', position: [0.18, s.height + 0.035, 0.13], size: [0.14, 0.02, 0.14], slot: 'top' },
    ],
  },
  {
    id: 'dishwasher',
    name: 'Dishwasher',
    category: 'kitchen',
    tags: ['appliance', 'kitchen'],
    defaultSize: { width: 0.6, depth: 0.6, height: 0.86 },
    slots: [
      { name: 'body', label: 'Front', defaultMaterialId: 'mat-metal-steel' },
      { name: 'handle', label: 'Handle', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'body' },
      { shape: 'box', position: [0, s.height - 0.1, s.depth / 2 + 0.02], size: [s.width * 0.75, 0.03, 0.03], slot: 'handle' },
    ],
  },
  {
    id: 'bar-stool',
    name: 'Counter Bar Stool',
    category: 'kitchen',
    tags: ['stool', 'seating', 'island'],
    defaultSize: { width: 0.42, depth: 0.42, height: 0.72 },
    slots: [
      { name: 'seat', label: 'Seat', defaultMaterialId: 'mat-wood-oak' },
      { name: 'legs', label: 'Legs', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'cylinder', position: [0, s.height - 0.025, 0], size: [s.width, 0.05, s.depth], slot: 'seat' },
      { shape: 'cylinder', position: [0, (s.height - 0.05) / 2, 0], size: [0.06, s.height - 0.05, 0.06], slot: 'legs' },
      { shape: 'cylinder', position: [0, 0.02, 0], size: [s.width * 0.8, 0.04, s.depth * 0.8], slot: 'legs' },
    ],
  },

  // Bathroom (6)
  {
    id: 'vanity-sink',
    name: 'Bathroom Vanity',
    category: 'bathroom',
    tags: ['sink', 'vanity', 'bath'],
    defaultSize: { width: 1.0, depth: 0.52, height: 0.85 },
    slots: [
      { name: 'cabinet', label: 'Cabinet', defaultMaterialId: 'mat-wood-oak' },
      { name: 'top', label: 'Basin', defaultMaterialId: 'mat-paint-white' },
      { name: 'faucet', label: 'Faucet', defaultMaterialId: 'mat-metal-brass' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, (s.height - 0.08) / 2 + 0.04, 0], size: [s.width, s.height - 0.08, s.depth], slot: 'cabinet' },
      { shape: 'box', position: [0, s.height - 0.02, 0], size: [s.width + 0.02, 0.05, s.depth + 0.02], slot: 'top' },
      { shape: 'cylinder', position: [0, s.height + 0.06, 0.02], size: [0.42, 0.12, 0.34], slot: 'top' },
      { shape: 'cylinder', position: [0, s.height + 0.12, -s.depth / 2 + 0.08], size: [0.03, 0.22, 0.03], slot: 'faucet' },
    ],
  },
  {
    id: 'toilet',
    name: 'Modern Toilet',
    category: 'bathroom',
    tags: ['wc', 'bath'],
    defaultSize: { width: 0.4, depth: 0.68, height: 0.78 },
    slots: [{ name: 'ceramic', label: 'Porcelain', defaultMaterialId: 'mat-paint-white' }],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height * 0.52, -s.depth / 2 + 0.11], size: [s.width, s.height * 0.92, 0.22], slot: 'ceramic' },
      { shape: 'cylinder', position: [0, 0.21, 0.1], size: [s.width * 0.95, 0.42, s.depth * 0.66], slot: 'ceramic' },
    ],
  },
  {
    id: 'bathtub',
    name: 'Freestanding Bathtub',
    category: 'bathroom',
    tags: ['tub', 'bath'],
    defaultSize: { width: 1.7, depth: 0.8, height: 0.6 },
    slots: [
      { name: 'tub', label: 'Tub', defaultMaterialId: 'mat-paint-white' },
      { name: 'faucet', label: 'Fixture', defaultMaterialId: 'mat-metal-steel' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, 0.08, 0], size: [s.width, 0.16, s.depth], slot: 'tub' },
      { shape: 'box', position: [0, s.height / 2, -s.depth / 2 + 0.05], size: [s.width, s.height, 0.1], slot: 'tub' },
      { shape: 'box', position: [0, s.height / 2, s.depth / 2 - 0.05], size: [s.width, s.height, 0.1], slot: 'tub' },
      { shape: 'box', position: [-s.width / 2 + 0.05, s.height / 2, 0], size: [0.1, s.height, s.depth], slot: 'tub' },
      { shape: 'box', position: [s.width / 2 - 0.05, s.height / 2, 0], size: [0.1, s.height, s.depth], slot: 'tub' },
      { shape: 'cylinder', position: [s.width / 2 - 0.06, s.height + 0.16, 0], size: [0.04, 0.32, 0.04], slot: 'faucet' },
    ],
  },
  {
    id: 'walk-in-shower',
    name: 'Glass Walk-In Shower',
    category: 'bathroom',
    tags: ['shower', 'glass', 'bath'],
    defaultSize: { width: 1.1, depth: 1.0, height: 2.1 },
    slots: [
      { name: 'tray', label: 'Tray', defaultMaterialId: 'mat-tile-ceramic' },
      { name: 'glass', label: 'Glass Screen', defaultMaterialId: 'mat-glass-clear' },
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-metal-black' },
    ],
    flags: { allowOverlap: false, mount: 'floor', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, 0.05, 0], size: [s.width, 0.1, s.depth], slot: 'tray' },
      { shape: 'box', position: [0, s.height / 2, s.depth / 2 - 0.02], size: [s.width * 0.72, s.height, 0.02], slot: 'glass' },
      { shape: 'box', position: [s.width / 2 - 0.02, s.height / 2, 0], size: [0.02, s.height, s.depth], slot: 'glass' },
      { shape: 'cylinder', position: [-s.width / 2 + 0.15, s.height * 0.9, 0], size: [0.22, 0.03, 0.22], slot: 'frame' },
    ],
  },
  {
    id: 'towel-warmer',
    name: 'Heated Towel Rail',
    category: 'bathroom',
    tags: ['towel', 'bath', 'wall'],
    defaultSize: { width: 0.55, depth: 0.12, height: 1.1 },
    slots: [{ name: 'metal', label: 'Finish', defaultMaterialId: 'mat-metal-steel' }],
    flags: { allowOverlap: false, mount: 'wall', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'cylinder', position: [-s.width / 2 + 0.02, s.height / 2, 0], size: [0.03, s.height, 0.03], slot: 'metal' },
      { shape: 'cylinder', position: [s.width / 2 - 0.02, s.height / 2, 0], size: [0.03, s.height, 0.03], slot: 'metal' },
      ...[0.2, 0.4, 0.6, 0.8].map((f) => ({
        shape: 'box' as const,
        position: [0, s.height * f, 0] as [number, number, number],
        size: [s.width, 0.025, 0.025] as [number, number, number],
        slot: 'metal',
      })),
    ],
  },
  {
    id: 'mirror-wall',
    name: 'Framed Wall Mirror',
    category: 'bathroom',
    tags: ['mirror', 'decor', 'wall'],
    defaultSize: { width: 0.8, depth: 0.04, height: 0.9 },
    slots: [
      { name: 'frame', label: 'Frame', defaultMaterialId: 'mat-metal-brass' },
      { name: 'glass', label: 'Mirror', defaultMaterialId: 'mat-metal-steel' },
    ],
    flags: { allowOverlap: true, mount: 'wall', outdoor: false },
    license: PARAMETRIC_ASSET_LICENSE,
    build: (s) => [
      { shape: 'box', position: [0, s.height / 2, 0], size: [s.width, s.height, s.depth], slot: 'frame' },
      { shape: 'box', position: [0, s.height / 2, s.depth * 0.4], size: [s.width - 0.06, s.height - 0.06, 0.015], slot: 'glass' },
    ],
  },
];

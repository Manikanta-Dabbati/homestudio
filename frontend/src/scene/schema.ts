import { z } from 'zod';

export const CURRENT_SCHEMA_VERSION = 1 as const;

export const Vec2Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const UnitSystemSchema = z.enum(['metric', 'imperial']);

export const StreetSideSchema = z.enum(['north', 'south', 'east', 'west']);

export const MaterialCategorySchema = z.enum([
  'paint',
  'wood',
  'tile',
  'stone',
  'concrete',
  'metal',
  'glass',
  'fabric',
  'ground',
  'roofing',
]);

export const MaterialPatternSchema = z.enum([
  'none',
  'wood',
  'plank',
  'tile',
  'brick',
  'stone',
  'concrete',
  'fabric',
  'grass',
  'gravel',
  'roof-tile',
]);

export const CostUnitSchema = z.enum(['m2', 'm3', 'unit']);

export const MaterialDefSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(120),
  category: MaterialCategorySchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex value'),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  opacity: z.number().min(0.05).max(1),
  pattern: MaterialPatternSchema,
  textureScale: z.number().min(0.05).max(50),
  textureRotationDeg: z.number().min(-360).max(360),
  unitCost: z.number().min(0).max(1000000).nullable(),
  costUnit: CostUnitSchema,
});

export const PlotSchema = z.object({
  width: z.number().min(4).max(500),
  depth: z.number().min(4).max(500),
  northAngleDeg: z.number().min(-360).max(360),
  groundElevation: z.number().min(-20).max(50),
  terrainMaterialId: z.string().min(1),
  streetSide: StreetSideSchema,
});

export const FloorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  index: z.number().int().min(0).max(20),
  height: z.number().min(2).max(6),
  slabThickness: z.number().min(0.05).max(1),
});

export const WallKindSchema = z.enum(['building', 'boundary']);

export const WallSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  start: Vec2Schema,
  end: Vec2Schema,
  thickness: z.number().min(0.05).max(1),
  height: z.number().min(0.3).max(10).nullable(),
  kind: WallKindSchema,
  leftMaterialId: z.string().min(1),
  rightMaterialId: z.string().min(1),
});

export const OpeningTypeSchema = z.enum(['door', 'window', 'gate', 'passage']);
export const SwingSideSchema = z.enum(['left', 'right']);

export const OpeningSchema = z.object({
  id: z.string().min(1),
  wallId: z.string().min(1),
  type: OpeningTypeSchema,
  offset: z.number().min(0),
  width: z.number().min(0.3).max(12),
  height: z.number().min(0.3).max(6),
  sill: z.number().min(0).max(4),
  swing: SwingSideSchema,
  openSide: SwingSideSchema,
  style: z.string().min(1).max(60),
  frameMaterialId: z.string().min(1),
  panelMaterialId: z.string().min(1),
});

export const RoomSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  name: z.string().min(1).max(120),
  anchor: Vec2Schema,
  floorMaterialId: z.string().min(1),
  ceilingMaterialId: z.string().min(1),
  ceilingHeight: z.number().min(1.8).max(6).nullable(),
});

export const SlabKindSchema = z.enum(['floor', 'balcony', 'terrace']);

export const RailingSchema = z.object({
  height: z.number().min(0.5).max(2),
  materialId: z.string().min(1),
});

export const SlabSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  kind: SlabKindSchema,
  polygon: z.array(Vec2Schema).min(3).nullable(),
  thickness: z.number().min(0.05).max(1),
  materialId: z.string().min(1),
  railing: RailingSchema.nullable(),
});

export const RoofTypeSchema = z.enum(['gable', 'hip', 'flat', 'shed']);
export const RidgeAxisSchema = z.enum(['auto', 'x', 'y']);

export const RoofFootprintSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('auto') }),
  z.object({
    mode: z.literal('rect'),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().min(0.5).max(500),
    depth: z.number().min(0.5).max(500),
  }),
]);

export const RoofSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  type: RoofTypeSchema,
  pitchDeg: z.number().min(0).max(65),
  overhang: z.number().min(0).max(3),
  thickness: z.number().min(0.05).max(0.8),
  ridgeAxis: RidgeAxisSchema,
  footprint: RoofFootprintSchema,
  materialId: z.string().min(1),
});

export const StairSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  toFloorId: z.string().min(1),
  position: Vec2Schema,
  rotationDeg: z.number().min(-360).max(360),
  width: z.number().min(0.6).max(4),
  length: z.number().min(1).max(12),
  materialId: z.string().min(1),
});

export const ObjectSizeSchema = z.object({
  width: z.number().min(0.02).max(50),
  depth: z.number().min(0.02).max(50),
  height: z.number().min(0.02).max(30),
});

export const SceneObjectSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  catalogId: z.string().min(1).max(160),
  name: z.string().min(1).max(120),
  position: Vec2Schema,
  elevation: z.number().min(-5).max(20),
  rotationDeg: z.number().min(-360).max(360),
  size: ObjectSizeSchema,
  materialSlots: z.record(z.string(), z.string()),
});

export const SiteAreaKindSchema = z.enum(['lawn', 'driveway', 'path', 'patio', 'garden-bed']);

export const SiteAreaSchema = z.object({
  id: z.string().min(1),
  kind: SiteAreaKindSchema,
  polygon: z.array(Vec2Schema).min(3),
  materialId: z.string().min(1),
});

export const Vec3TupleSchema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const SavedCameraSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  position: Vec3TupleSchema,
  target: Vec3TupleSchema,
  fov: z.number().min(20).max(120),
});

export const TracingImageSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  assetRef: z.string().min(1),
  position: Vec2Schema,
  metersPerPixel: z.number().min(0.0001).max(10),
  rotationDeg: z.number().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
});

export const LightingPresetSchema = z.enum(['day', 'evening', 'night']);

export const LightingSchema = z.object({
  preset: LightingPresetSchema,
  sunAzimuthDeg: z.number().min(0).max(360),
  sunElevationDeg: z.number().min(-20).max(90),
  exposure: z.number().min(0.2).max(3),
  shadows: z.boolean(),
});

export const SceneSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  units: UnitSystemSchema,
  currency: z.string().min(1).max(8),
  plot: PlotSchema,
  floors: z.array(FloorSchema).min(1).max(20),
  walls: z.array(WallSchema),
  openings: z.array(OpeningSchema),
  rooms: z.array(RoomSchema),
  slabs: z.array(SlabSchema),
  roofs: z.array(RoofSchema),
  stairs: z.array(StairSchema),
  objects: z.array(SceneObjectSchema),
  siteAreas: z.array(SiteAreaSchema),
  materials: z.record(z.string(), MaterialDefSchema),
  cameras: z.array(SavedCameraSchema),
  tracingImages: z.array(TracingImageSchema),
  lighting: LightingSchema,
});

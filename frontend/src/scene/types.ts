import type { z } from 'zod';
import type {
  CostUnitSchema,
  FloorSchema,
  LightingPresetSchema,
  LightingSchema,
  MaterialCategorySchema,
  MaterialDefSchema,
  MaterialPatternSchema,
  ObjectSizeSchema,
  OpeningSchema,
  OpeningTypeSchema,
  PlotSchema,
  RailingSchema,
  RidgeAxisSchema,
  RoofFootprintSchema,
  RoofSchema,
  RoofTypeSchema,
  RoomSchema,
  SavedCameraSchema,
  SceneObjectSchema,
  SceneSchema,
  SiteAreaKindSchema,
  SiteAreaSchema,
  SlabKindSchema,
  SlabSchema,
  StairSchema,
  StreetSideSchema,
  SwingSideSchema,
  TracingImageSchema,
  UnitSystemSchema,
  Vec2Schema,
  WallKindSchema,
  WallSchema,
} from './schema';

export type Vec2 = z.infer<typeof Vec2Schema>;
export type UnitSystem = z.infer<typeof UnitSystemSchema>;
export type StreetSide = z.infer<typeof StreetSideSchema>;
export type MaterialCategory = z.infer<typeof MaterialCategorySchema>;
export type MaterialPattern = z.infer<typeof MaterialPatternSchema>;
export type CostUnit = z.infer<typeof CostUnitSchema>;
export type MaterialDef = z.infer<typeof MaterialDefSchema>;
export type Plot = z.infer<typeof PlotSchema>;
export type Floor = z.infer<typeof FloorSchema>;
export type WallKind = z.infer<typeof WallKindSchema>;
export type Wall = z.infer<typeof WallSchema>;
export type OpeningType = z.infer<typeof OpeningTypeSchema>;
export type SwingSide = z.infer<typeof SwingSideSchema>;
export type Opening = z.infer<typeof OpeningSchema>;
export type Room = z.infer<typeof RoomSchema>;
export type SlabKind = z.infer<typeof SlabKindSchema>;
export type Railing = z.infer<typeof RailingSchema>;
export type Slab = z.infer<typeof SlabSchema>;
export type RoofType = z.infer<typeof RoofTypeSchema>;
export type RidgeAxis = z.infer<typeof RidgeAxisSchema>;
export type RoofFootprint = z.infer<typeof RoofFootprintSchema>;
export type Roof = z.infer<typeof RoofSchema>;
export type Stair = z.infer<typeof StairSchema>;
export type ObjectSize = z.infer<typeof ObjectSizeSchema>;
export type SceneObject = z.infer<typeof SceneObjectSchema>;
export type SiteAreaKind = z.infer<typeof SiteAreaKindSchema>;
export type SiteArea = z.infer<typeof SiteAreaSchema>;
export type SavedCamera = z.infer<typeof SavedCameraSchema>;
export type TracingImage = z.infer<typeof TracingImageSchema>;
export type LightingPreset = z.infer<typeof LightingPresetSchema>;
export type Lighting = z.infer<typeof LightingSchema>;
export type Scene = z.infer<typeof SceneSchema>;

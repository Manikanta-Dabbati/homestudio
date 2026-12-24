import { newId } from './ids';
import { createBuiltinMaterialMap } from './materials';
import { CURRENT_SCHEMA_VERSION } from './schema';
import type { Scene, StreetSide, UnitSystem } from './types';

export interface NewProjectOptions {
  id?: string;
  name?: string;
  plotWidth?: number;
  plotDepth?: number;
  northAngleDeg?: number;
  units?: UnitSystem;
  currency?: string;
  streetSide?: StreetSide;
}

export function createBlankScene(options: NewProjectOptions = {}): Scene {
  const floor0Id = newId();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: options.id ?? newId(),
    name: options.name ?? 'Untitled Home',
    units: options.units ?? 'metric',
    currency: options.currency ?? 'USD',
    plot: {
      width: options.plotWidth ?? 20,
      depth: options.plotDepth ?? 24,
      northAngleDeg: options.northAngleDeg ?? 0,
      groundElevation: 0,
      terrainMaterialId: 'mat-ground-grass',
      streetSide: options.streetSide ?? 'south',
    },
    floors: [
      {
        id: floor0Id,
        name: 'Ground Floor',
        index: 0,
        height: 3.0,
        slabThickness: 0.2,
      },
    ],
    walls: [],
    openings: [],
    rooms: [],
    slabs: [],
    roofs: [],
    stairs: [],
    objects: [],
    siteAreas: [],
    materials: createBuiltinMaterialMap(),
    cameras: [],
    tracingImages: [],
    lighting: {
      preset: 'day',
      sunAzimuthDeg: 145,
      sunElevationDeg: 48,
      exposure: 1.0,
      shadows: true,
    },
  };
}

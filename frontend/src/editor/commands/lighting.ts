import type { Lighting, LightingPreset, Scene } from '../../scene/types';

export const LIGHTING_PRESETS: Record<LightingPreset, Partial<Lighting>> = {
  day: { preset: 'day', sunAzimuthDeg: 145, sunElevationDeg: 48, exposure: 1.0, shadows: true },
  evening: { preset: 'evening', sunAzimuthDeg: 255, sunElevationDeg: 14, exposure: 0.88, shadows: true },
  night: { preset: 'night', sunAzimuthDeg: 310, sunElevationDeg: -8, exposure: 0.65, shadows: true },
};

export function setLightingCommand(draft: Scene, partial: Partial<Lighting>): void {
  if (partial.preset && partial.preset !== draft.lighting.preset) {
    Object.assign(draft.lighting, LIGHTING_PRESETS[partial.preset], partial);
  } else {
    Object.assign(draft.lighting, partial);
  }
}

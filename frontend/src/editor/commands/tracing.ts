import { newId } from '../../scene/ids';
import type { Scene, Vec2 } from '../../scene/types';
import { CommandError } from './errors';

export interface AddTracingImageArgs {
  floorId: string;
  assetRef: string;
  position?: Vec2;
  metersPerPixel?: number;
  rotationDeg?: number;
  opacity?: number;
}

export function addTracingImageCommand(draft: Scene, args: AddTracingImageArgs): string {
  if (!draft.floors.some((f) => f.id === args.floorId)) {
    throw new CommandError('Target floor does not exist.');
  }
  const id = newId();
  draft.tracingImages.push({
    id,
    floorId: args.floorId,
    assetRef: args.assetRef,
    position: args.position ? { ...args.position } : { x: 0, y: 0 },
    metersPerPixel: args.metersPerPixel ?? 0.015,
    rotationDeg: args.rotationDeg ?? 0,
    opacity: args.opacity ?? 0.45,
    visible: true,
    locked: false,
  });
  return id;
}

export interface UpdateTracingImageArgs {
  tracingId: string;
  position?: Vec2;
  metersPerPixel?: number;
  rotationDeg?: number;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
}

export function updateTracingImageCommand(draft: Scene, args: UpdateTracingImageArgs): void {
  const img = draft.tracingImages.find((t) => t.id === args.tracingId);
  if (!img) throw new CommandError('Tracing image not found.');
  if (args.position !== undefined) img.position = { ...args.position };
  if (args.metersPerPixel !== undefined) {
    if (!Number.isFinite(args.metersPerPixel) || args.metersPerPixel < 0.0001 || args.metersPerPixel > 10) {
      throw new CommandError('Calibration scale out of valid range.');
    }
    img.metersPerPixel = args.metersPerPixel;
  }
  if (args.rotationDeg !== undefined) img.rotationDeg = ((args.rotationDeg % 360) + 360) % 360;
  if (args.opacity !== undefined) img.opacity = Math.max(0, Math.min(1, args.opacity));
  if (args.visible !== undefined) img.visible = args.visible;
  if (args.locked !== undefined) img.locked = args.locked;
}

export function calibrateTracingImageCommand(
  draft: Scene,
  args: { tracingId: string; measuredPlanMeters: number; knownRealMeters: number },
): void {
  const img = draft.tracingImages.find((t) => t.id === args.tracingId);
  if (!img) throw new CommandError('Tracing image not found.');
  if (args.measuredPlanMeters < 0.01) {
    throw new CommandError('Calibration points are too close together.');
  }
  if (!Number.isFinite(args.knownRealMeters) || args.knownRealMeters <= 0.05 || args.knownRealMeters > 500) {
    throw new CommandError('Known calibration distance must be between 0.05 m and 500 m.');
  }
  const nextScale = img.metersPerPixel * (args.knownRealMeters / args.measuredPlanMeters);
  if (nextScale < 0.0001 || nextScale > 10) {
    throw new CommandError('Resulting calibration scale is out of supported range.');
  }
  img.metersPerPixel = nextScale;
}

export function deleteTracingImageCommand(draft: Scene, tracingId: string): void {
  draft.tracingImages = draft.tracingImages.filter((t) => t.id !== tracingId);
}

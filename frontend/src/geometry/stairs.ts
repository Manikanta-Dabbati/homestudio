import { degToRad } from '../scene/coords';
import type { Floor, Stair, Vec2 } from '../scene/types';

export interface StairMetrics {
  rise: number;
  risers: number;
  riserHeight: number;
  treadDepth: number;
  warning: string | null;
}

export function computeStairMetrics(stair: Stair, fromFloor: Floor): StairMetrics {
  const rise = fromFloor.height;
  const risers = Math.max(1, Math.ceil(rise / 0.18));
  const riserHeight = rise / risers;
  const treadDepth = stair.length / risers;
  const warning =
    treadDepth < 0.22
      ? `Tread depth (${treadDepth.toFixed(2)} m) is below the recommended 0.22 m minimum; lengthen the stair.`
      : null;

  return { rise, risers, riserHeight, treadDepth, warning };
}

/**
 * Returns the 4 plan corners of the stair footprint rectangle (clockwise in y-down coords).
 * Local +Y runs from the stair's bottom (start) to top (landing) along `length`; local X spans `width`.
 */
export function stairFootprintPolygon(stair: Stair): [Vec2, Vec2, Vec2, Vec2] {
  const hw = stair.width / 2;
  const hl = stair.length / 2;
  const rad = degToRad(stair.rotationDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const transform = (lx: number, ly: number): Vec2 => ({
    x: stair.position.x + lx * cos - ly * sin,
    y: stair.position.y + lx * sin + ly * cos,
  });

  // bottom-left, bottom-right, top-right, top-left (in local y: -hl = start/bottom, +hl = end/top)
  return [transform(-hw, -hl), transform(hw, -hl), transform(hw, hl), transform(-hw, hl)];
}

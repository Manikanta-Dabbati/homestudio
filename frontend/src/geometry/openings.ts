import { wallLength } from '../scene/coords';
import type { Floor, Opening, Wall } from '../scene/types';
import { GeometryError } from './walls';

export function openingMargin(wall: Wall): number {
  return wall.thickness / 2 + 0.05;
}

export function clampOpeningOffset(wall: Wall, width: number, desiredOffset: number): number {
  const len = wallLength(wall.start, wall.end);
  const margin = openingMargin(wall);
  const minCenter = margin + width / 2;
  const maxCenter = len - margin - width / 2;
  if (minCenter > maxCenter + 1e-4) {
    throw new GeometryError(
      `Opening width (${width.toFixed(2)} m) is too wide for this wall (${len.toFixed(2)} m).`,
    );
  }
  return Math.max(minCenter, Math.min(maxCenter, desiredOffset));
}

export function validateOpeningOnWall(
  opening: Opening,
  wall: Wall,
  floor: Floor,
  siblingOpenings: readonly Opening[],
): void {
  const len = wallLength(wall.start, wall.end);
  const margin = openingMargin(wall);
  const half = opening.width / 2;

  if (opening.offset - half < margin - 1e-4 || opening.offset + half > len - margin + 1e-4) {
    throw new GeometryError(
      `Opening does not fit within wall margins (available span: ${Math.max(0, len - 2 * margin).toFixed(2)} m).`,
    );
  }

  if ((opening.type === 'door' || opening.type === 'gate') && opening.sill > 1e-4) {
    throw new GeometryError(`${opening.type === 'door' ? 'Doors' : 'Gates'} must have a sill height of 0 m.`);
  }

  const wallH = wall.height ?? floor.height;
  if (opening.sill + opening.height > wallH - 0.05 + 1e-4) {
    throw new GeometryError(
      `Opening top (${(opening.sill + opening.height).toFixed(2)} m) exceeds wall height (${wallH.toFixed(2)} m).`,
    );
  }

  for (const other of siblingOpenings) {
    if (other.id === opening.id || other.wallId !== wall.id) continue;
    const minGap = 0.05;
    const distCenters = Math.abs(opening.offset - other.offset);
    if (distCenters < opening.width / 2 + other.width / 2 + minGap - 1e-4) {
      throw new GeometryError('Openings on the same wall cannot overlap.');
    }
  }
}

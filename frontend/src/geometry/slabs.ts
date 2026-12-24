import type { Railing, Scene, SlabKind, Vec2 } from '../scene/types';
import { detectFloorTopology } from './rooms';
import { stairFootprintPolygon } from './stairs';
import { pointInPolygon, polygonArea } from './vec2';

export interface ResolvedSlab {
  id: string;
  floorId: string;
  kind: SlabKind;
  polygon: Vec2[];
  holes: Vec2[][];
  thickness: number;
  materialId: string;
  railing: Railing | null;
  area: number;
}

/**
 * Resolves floor slabs for a floor:
 * - Auto structural slab from the outer outline of building walls (unless an explicit floor slab overrides it)
 * - Plus explicit balcony / terrace / custom floor slabs
 * - Cuts holes for every stair arriving on this floor (stair.toFloorId === floorId)
 */
export function resolveFloorSlabs(scene: Scene, floorId: string): ResolvedSlab[] {
  const floor = scene.floors.find((f) => f.id === floorId);
  if (!floor) return [];

  const floorWalls = scene.walls.filter((w) => w.floorId === floorId);
  const topo = detectFloorTopology(floorWalls, floorId);

  // Stair cutout polygons for stairs arriving on this floor
  const incomingStairHoles = scene.stairs
    .filter((st) => st.toFloorId === floorId)
    .map((st) => stairFootprintPolygon(st));

  const holesInside = (poly: readonly Vec2[]): Vec2[][] =>
    incomingStairHoles.filter((hole) => {
      const center = {
        x: (hole[0].x + hole[2].x) / 2,
        y: (hole[0].y + hole[2].y) / 2,
      };
      return pointInPolygon(center, poly);
    });

  const resolved: ResolvedSlab[] = [];
  const explicitSlabs = scene.slabs.filter((s) => s.floorId === floorId);
  const hasExplicitAutoFloor = explicitSlabs.some((s) => s.kind === 'floor');

  if (!hasExplicitAutoFloor && topo.outerOutline && topo.outerOutline.length >= 3) {
    const holes = holesInside(topo.outerOutline);
    const holeArea = holes.reduce((acc, h) => acc + polygonArea(h), 0);
    resolved.push({
      id: `auto-slab-${floorId}`,
      floorId,
      kind: 'floor',
      polygon: topo.outerOutline,
      holes,
      thickness: floor.slabThickness,
      materialId: 'mat-concrete-smooth',
      railing: null,
      area: Math.max(0, polygonArea(topo.outerOutline) - holeArea),
    });
  }

  for (const s of explicitSlabs) {
    const poly = s.polygon ?? topo.outerOutline;
    if (!poly || poly.length < 3) continue;
    const holes = s.kind === 'floor' ? holesInside(poly) : [];
    const holeArea = holes.reduce((acc, h) => acc + polygonArea(h), 0);
    resolved.push({
      id: s.id,
      floorId,
      kind: s.kind,
      polygon: poly,
      holes,
      thickness: s.thickness,
      materialId: s.materialId,
      railing: s.railing,
      area: Math.max(0, polygonArea(poly) - holeArea),
    });
  }

  return resolved;
}

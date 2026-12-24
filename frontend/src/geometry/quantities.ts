import { wallLength } from '../scene/coords';
import type { CostUnit, Scene } from '../scene/types';
import { buildRoofTriangles, computeRoofSurfaceArea } from './roof';
import { resolveFloorRooms } from './rooms';
import { resolveFloorSlabs } from './slabs';

export interface RoomAreaEntry {
  roomId: string;
  floorId: string;
  floorName: string;
  roomName: string;
  netAreaSqm: number;
}

export interface FloorAreaEntry {
  floorId: string;
  floorName: string;
  index: number;
  netRoomAreaSqm: number;
  grossSlabAreaSqm: number;
  concreteVolumeM3: number;
}

export interface MaterialQuantityLine {
  materialId: string;
  materialName: string;
  category: string;
  usage: 'wall-finish' | 'flooring' | 'ceiling' | 'roofing' | 'slab-concrete' | 'site';
  quantity: number;
  unit: CostUnit;
  note: string | null;
  paintLitres: number | null;
  unitCost: number | null;
  estimatedCost: number | null;
}

export interface ProjectQuantitiesReport {
  estimateDisclaimer: string;
  currency: string;
  rooms: RoomAreaEntry[];
  floors: FloorAreaEntry[];
  totalNetFloorAreaSqm: number;
  totalGrossSlabAreaSqm: number;
  totalConcreteVolumeM3: number;
  totalRoofAreaSqm: number;
  counts: {
    walls: number;
    doors: number;
    windows: number;
    gates: number;
    passages: number;
    stairs: number;
    objects: number;
  };
  materialLines: MaterialQuantityLine[];
  totalEstimatedCost: number;
}

export const ESTIMATE_DISCLAIMER = 'Estimate — verify with local suppliers';

export function computeProjectQuantities(scene: Scene): ProjectQuantitiesReport {
  const rooms: RoomAreaEntry[] = [];
  const floors: FloorAreaEntry[] = [];

  const wallAreaByMat = new Map<string, number>();
  const floorAreaByMat = new Map<string, number>();
  const ceilingAreaByMat = new Map<string, number>();
  const roofAreaByMat = new Map<string, number>();
  const slabConcreteByMat = new Map<string, number>();

  const addTo = (map: Map<string, number>, key: string, amount: number) => {
    if (amount <= 0) return;
    map.set(key, (map.get(key) ?? 0) + amount);
  };

  let totalNetFloorAreaSqm = 0;
  let totalGrossSlabAreaSqm = 0;
  let totalConcreteVolumeM3 = 0;
  let totalRoofAreaSqm = 0;

  const sortedFloors = [...scene.floors].sort((a, b) => a.index - b.index);
  const floorById = new Map(scene.floors.map((f) => [f.id, f]));

  // Rooms & Slabs per floor
  for (const floor of sortedFloors) {
    const { rooms: resolvedRooms } = resolveFloorRooms(scene, floor.id);
    let floorNet = 0;
    for (const { room, detected } of resolvedRooms) {
      floorNet += detected.netArea;
      rooms.push({
        roomId: room.id,
        floorId: floor.id,
        floorName: floor.name,
        roomName: room.name,
        netAreaSqm: detected.netArea,
      });
      addTo(floorAreaByMat, room.floorMaterialId, detected.netArea);
      addTo(ceilingAreaByMat, room.ceilingMaterialId, detected.netArea);
    }

    const slabs = resolveFloorSlabs(scene, floor.id);
    let floorGross = 0;
    let floorConcrete = 0;
    for (const sl of slabs) {
      floorGross += sl.area;
      const vol = sl.area * sl.thickness;
      floorConcrete += vol;
      addTo(slabConcreteByMat, sl.materialId, vol);
    }

    totalNetFloorAreaSqm += floorNet;
    totalGrossSlabAreaSqm += floorGross;
    totalConcreteVolumeM3 += floorConcrete;

    floors.push({
      floorId: floor.id,
      floorName: floor.name,
      index: floor.index,
      netRoomAreaSqm: floorNet,
      grossSlabAreaSqm: floorGross,
      concreteVolumeM3: floorConcrete,
    });
  }

  // Wall surface area per side minus openings
  const openingAreaByWall = new Map<string, number>();
  for (const o of scene.openings) {
    openingAreaByWall.set(o.wallId, (openingAreaByWall.get(o.wallId) ?? 0) + o.width * o.height);
  }

  for (const w of scene.walls) {
    const floor = floorById.get(w.floorId);
    const len = wallLength(w.start, w.end);
    const h = w.height ?? floor?.height ?? 3.0;
    const openingArea = openingAreaByWall.get(w.id) ?? 0;
    const netSideArea = Math.max(0, len * h - openingArea);
    addTo(wallAreaByMat, w.leftMaterialId, netSideArea);
    addTo(wallAreaByMat, w.rightMaterialId, netSideArea);
  }

  // Sloped roof areas
  for (const roof of scene.roofs) {
    const floorWalls = scene.walls.filter((w) => w.floorId === roof.floorId);
    const tris = buildRoofTriangles(roof, floorWalls, 0);
    const area = computeRoofSurfaceArea(tris);
    totalRoofAreaSqm += area;
    addTo(roofAreaByMat, roof.materialId, area);
  }

  // Build material quantity & cost lines
  const materialLines: MaterialQuantityLine[] = [];
  const pushLine = (
    materialId: string,
    usage: MaterialQuantityLine['usage'],
    rawQuantity: number,
    defaultUnit: CostUnit,
    applyTileWaste: boolean,
  ) => {
    const mat = scene.materials[materialId];
    if (!mat || rawQuantity <= 1e-4) return;
    const isTile = applyTileWaste && mat.category === 'tile';
    const quantity = isTile ? rawQuantity * 1.1 : rawQuantity;
    const isPaint = (usage === 'wall-finish' || usage === 'ceiling') && mat.category === 'paint';
    const paintLitres = isPaint ? Number(((quantity / 10) * 2).toFixed(2)) : null;
    const note = isTile
      ? 'Includes 10% tile cutting waste'
      : isPaint
        ? '2 coats @ 10 m²/L coverage'
        : null;
    const unitCost = mat.unitCost;
    const estimatedCost = unitCost !== null ? Number((quantity * unitCost).toFixed(2)) : null;

    materialLines.push({
      materialId: mat.id,
      materialName: mat.name,
      category: mat.category,
      usage,
      quantity: Number(quantity.toFixed(2)),
      unit: defaultUnit,
      note,
      paintLitres,
      unitCost,
      estimatedCost,
    });
  };

  for (const [matId, area] of wallAreaByMat.entries()) pushLine(matId, 'wall-finish', area, 'm2', true);
  for (const [matId, area] of floorAreaByMat.entries()) pushLine(matId, 'flooring', area, 'm2', true);
  for (const [matId, area] of ceilingAreaByMat.entries()) pushLine(matId, 'ceiling', area, 'm2', false);
  for (const [matId, area] of roofAreaByMat.entries()) pushLine(matId, 'roofing', area, 'm2', false);
  for (const [matId, vol] of slabConcreteByMat.entries()) pushLine(matId, 'slab-concrete', vol, 'm3', false);

  const totalEstimatedCost = Number(
    materialLines.reduce((sum, l) => sum + (l.estimatedCost ?? 0), 0).toFixed(2),
  );

  return {
    estimateDisclaimer: ESTIMATE_DISCLAIMER,
    currency: scene.currency,
    rooms,
    floors,
    totalNetFloorAreaSqm: Number(totalNetFloorAreaSqm.toFixed(2)),
    totalGrossSlabAreaSqm: Number(totalGrossSlabAreaSqm.toFixed(2)),
    totalConcreteVolumeM3: Number(totalConcreteVolumeM3.toFixed(2)),
    totalRoofAreaSqm: Number(totalRoofAreaSqm.toFixed(2)),
    counts: {
      walls: scene.walls.length,
      doors: scene.openings.filter((o) => o.type === 'door').length,
      windows: scene.openings.filter((o) => o.type === 'window').length,
      gates: scene.openings.filter((o) => o.type === 'gate').length,
      passages: scene.openings.filter((o) => o.type === 'passage').length,
      stairs: scene.stairs.length,
      objects: scene.objects.length,
    },
    materialLines,
    totalEstimatedCost,
  };
}

function csvEscape(v: string | number | null): string {
  if (v === null) return '';
  const s = String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

export function quantitiesToCsv(report: ProjectQuantitiesReport, projectName: string): string {
  const rows: string[] = [
    `# ${projectName} — Material Quantity & Cost Estimate`,
    `# ${report.estimateDisclaimer}`,
    'Section,Name,Usage/Floor,Quantity,Unit,Paint Litres,Unit Cost,Estimated Cost,Currency,Notes',
  ];

  for (const r of report.rooms) {
    rows.push(
      ['Room Area', r.roomName, r.floorName, r.netAreaSqm.toFixed(2), 'm2', '', '', '', report.currency, 'Net interior area']
        .map(csvEscape)
        .join(','),
    );
  }
  for (const m of report.materialLines) {
    rows.push(
      [
        'Material',
        m.materialName,
        m.usage,
        m.quantity.toFixed(2),
        m.unit,
        m.paintLitres ?? '',
        m.unitCost ?? '',
        m.estimatedCost ?? '',
        report.currency,
        m.note ?? '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  rows.push(
    ['Total', 'Estimated Material Total', '', '', '', '', '', report.totalEstimatedCost.toFixed(2), report.currency, report.estimateDisclaimer]
      .map(csvEscape)
      .join(','),
  );
  return `${rows.join('\n')}\n`;
}

import { wallLength } from './coords';
import type { Scene } from './types';

export interface IntegrityIssue {
  path: string;
  message: string;
}

export function checkSceneIntegrity(scene: Scene): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const seenIds = new Set<string>();

  const registerId = (id: string, path: string) => {
    if (seenIds.has(id)) {
      issues.push({ path, message: `Duplicate ID "${id}"` });
    } else {
      seenIds.add(id);
    }
  };

  registerId(scene.id, 'id');

  const materialIds = new Set(Object.keys(scene.materials));
  for (const [key, mat] of Object.entries(scene.materials)) {
    if (mat.id !== key) {
      issues.push({ path: `materials.${key}.id`, message: `Material key "${key}" does not match material.id "${mat.id}"` });
    }
  }

  const checkMat = (matId: string, path: string) => {
    if (!materialIds.has(matId)) {
      issues.push({ path, message: `Unknown materialId "${matId}"` });
    }
  };

  checkMat(scene.plot.terrainMaterialId, 'plot.terrainMaterialId');

  const floorById = new Map(scene.floors.map((f) => [f.id, f]));
  const floorIndices = new Set<number>();
  scene.floors.forEach((f, i) => {
    registerId(f.id, `floors[${i}].id`);
    if (floorIndices.has(f.index)) {
      issues.push({ path: `floors[${i}].index`, message: `Duplicate floor index ${f.index}` });
    }
    floorIndices.add(f.index);
  });

  const wallById = new Map(scene.walls.map((w) => [w.id, w]));
  scene.walls.forEach((w, i) => {
    const p = `walls[${i}]`;
    registerId(w.id, `${p}.id`);
    const floor = floorById.get(w.floorId);
    if (!floor) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${w.floorId}"` });
    } else if (w.kind === 'boundary' && floor.index !== 0) {
      issues.push({ path: `${p}.kind`, message: 'Boundary walls are only allowed on floor index 0' });
    }
    if (wallLength(w.start, w.end) < 0.05) {
      issues.push({ path: p, message: 'Wall length must be at least 0.05 m' });
    }
    checkMat(w.leftMaterialId, `${p}.leftMaterialId`);
    checkMat(w.rightMaterialId, `${p}.rightMaterialId`);
  });

  scene.openings.forEach((o, i) => {
    const p = `openings[${i}]`;
    registerId(o.id, `${p}.id`);
    const wall = wallById.get(o.wallId);
    if (!wall) {
      issues.push({ path: `${p}.wallId`, message: `Unknown wallId "${o.wallId}"` });
    } else {
      const len = wallLength(wall.start, wall.end);
      const half = o.width / 2;
      const minMargin = wall.thickness / 2 + 0.05;
      if (o.offset - half < minMargin - 1e-4 || o.offset + half > len - minMargin + 1e-4) {
        issues.push({ path: `${p}.offset`, message: 'Opening extends past allowed wall margins' });
      }
      const floor = floorById.get(wall.floorId);
      const wallH = wall.height ?? floor?.height ?? 3;
      if (o.sill + o.height > wallH - 0.05 + 1e-4) {
        issues.push({ path: `${p}.height`, message: 'Opening top exceeds wall height' });
      }
      if ((o.type === 'door' || o.type === 'gate') && o.sill > 1e-4) {
        issues.push({ path: `${p}.sill`, message: `${o.type} sill height must be 0` });
      }
    }
    checkMat(o.frameMaterialId, `${p}.frameMaterialId`);
    checkMat(o.panelMaterialId, `${p}.panelMaterialId`);
  });

  scene.rooms.forEach((r, i) => {
    const p = `rooms[${i}]`;
    registerId(r.id, `${p}.id`);
    if (!floorById.has(r.floorId)) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${r.floorId}"` });
    }
    checkMat(r.floorMaterialId, `${p}.floorMaterialId`);
    checkMat(r.ceilingMaterialId, `${p}.ceilingMaterialId`);
  });

  scene.slabs.forEach((s, i) => {
    const p = `slabs[${i}]`;
    registerId(s.id, `${p}.id`);
    if (!floorById.has(s.floorId)) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${s.floorId}"` });
    }
    checkMat(s.materialId, `${p}.materialId`);
    if (s.railing) {
      checkMat(s.railing.materialId, `${p}.railing.materialId`);
    }
  });

  scene.roofs.forEach((r, i) => {
    const p = `roofs[${i}]`;
    registerId(r.id, `${p}.id`);
    if (!floorById.has(r.floorId)) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${r.floorId}"` });
    }
    checkMat(r.materialId, `${p}.materialId`);
  });

  scene.stairs.forEach((st, i) => {
    const p = `stairs[${i}]`;
    registerId(st.id, `${p}.id`);
    const fromFloor = floorById.get(st.floorId);
    const toFloor = floorById.get(st.toFloorId);
    if (!fromFloor) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${st.floorId}"` });
    }
    if (!toFloor) {
      issues.push({ path: `${p}.toFloorId`, message: `Unknown toFloorId "${st.toFloorId}"` });
    }
    if (fromFloor && toFloor && toFloor.index !== fromFloor.index + 1) {
      issues.push({ path: `${p}.toFloorId`, message: 'Stair toFloorId must be the next floor directly above floorId' });
    }
    checkMat(st.materialId, `${p}.materialId`);
  });

  scene.objects.forEach((obj, i) => {
    const p = `objects[${i}]`;
    registerId(obj.id, `${p}.id`);
    if (!floorById.has(obj.floorId)) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${obj.floorId}"` });
    }
    for (const [slot, matId] of Object.entries(obj.materialSlots)) {
      checkMat(matId, `${p}.materialSlots.${slot}`);
    }
  });

  scene.siteAreas.forEach((sa, i) => {
    const p = `siteAreas[${i}]`;
    registerId(sa.id, `${p}.id`);
    checkMat(sa.materialId, `${p}.materialId`);
  });

  scene.cameras.forEach((c, i) => {
    registerId(c.id, `cameras[${i}].id`);
  });

  scene.tracingImages.forEach((t, i) => {
    const p = `tracingImages[${i}]`;
    registerId(t.id, `${p}.id`);
    if (!floorById.has(t.floorId)) {
      issues.push({ path: `${p}.floorId`, message: `Unknown floorId "${t.floorId}"` });
    }
  });

  return issues;
}

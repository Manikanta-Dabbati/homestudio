import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildRoofTriangles } from '../../geometry/roof';
import type { MaterialDef, Roof, Wall } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface RoofMesh3DProps {
  roof: Roof;
  floorWalls: readonly Wall[];
  baseElevation: number;
  roofMat: MaterialDef | undefined;
  gableMat: MaterialDef | undefined;
  selected: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: () => void;
}

export const RoofMesh3D: React.FC<RoofMesh3DProps> = React.memo(
  ({ roof, floorWalls, baseElevation, roofMat, gableMat, selected, clippingPlanes, onSelect }) => {
    const geometry = useMemo(() => {
      const tris = buildRoofTriangles(roof, floorWalls, baseElevation);
      const buckets: [typeof tris, typeof tris, typeof tris] = [[], [], []];
      for (const t of tris) {
        if (t.tag === 'surface') buckets[0].push(t);
        else if (t.tag === 'gable') buckets[1].push(t);
        else buckets[2].push(t);
      }

      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const groups: Array<{ start: number; count: number; materialIndex: number }> = [];

      let vertCount = 0;
      buckets.forEach((bucket, matIdx) => {
        const start = vertCount;
        for (const t of bucket) {
          for (let i = 0; i < 3; i++) {
            const v = t.vertices[i];
            positions.push(v[0], v[1], v[2]);
            normals.push(t.normal[0], t.normal[1], t.normal[2]);
            uvs.push(t.uvs[i].x, t.uvs[i].y);
            vertCount += 1;
          }
        }
        if (vertCount > start) {
          groups.push({ start, count: vertCount - start, materialIndex: matIdx });
        }
      });

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      for (const g of groups) {
        geo.addGroup(g.start, g.count, g.materialIndex);
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return geo;
    }, [roof, floorWalls, baseElevation]);

    useEffect(() => () => geometry.dispose(), [geometry]);

    const materials = useMemo(() => {
      const mSurface = createStandardMaterial(roofMat, '#3c4047', {
        selected,
        clippingPlanes,
        doubleSided: true,
      });
      const mGable = createStandardMaterial(gableMat, '#ebe6dc', {
        selected,
        clippingPlanes,
        doubleSided: true,
      });
      const mFascia = createStandardMaterial(undefined, '#e6e2da', {
        selected,
        clippingPlanes,
        doubleSided: true,
      });
      mFascia.name = 'roof-fascia';
      return [mSurface, mGable, mFascia];
    }, [roofMat, gableMat, selected, clippingPlanes]);

    useEffect(
      () => () => {
        for (const m of materials) m.dispose();
      },
      [materials],
    );

    if (geometry.getAttribute('position').count === 0) return null;

    return (
      <mesh
        name={`roof:${roof.id}`}
        userData={{ type: 'roof', id: roof.id }}
        geometry={geometry}
        material={materials}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      />
    );
  },
);

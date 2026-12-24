import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { WallFootprint } from '../../geometry/joints';
import { buildWallMeshQuads } from '../../geometry/wallMesh';
import type { Floor, MaterialDef, Opening, Wall } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface WallMesh3DProps {
  wall: Wall;
  floor: Floor;
  footprint: WallFootprint;
  openings: readonly Opening[];
  elevation: number;
  leftMat: MaterialDef | undefined;
  rightMat: MaterialDef | undefined;
  selectedSide: 'left' | 'right' | 'both' | null;
  clippingPlanes: THREE.Plane[];
  onSelect: (side?: 'left' | 'right') => void;
}

export const WallMesh3D: React.FC<WallMesh3DProps> = React.memo(
  ({ wall, floor, footprint, openings, elevation, leftMat, rightMat, selectedSide, clippingPlanes, onSelect }) => {
    const height = wall.height ?? floor.height;

    const geometry = useMemo(() => {
      const quads = buildWallMeshQuads(wall, footprint, height, openings, elevation);

      // Bucket quads into 3 material groups: 0 = left, 1 = right, 2 = top/end/reveal
      const buckets: [typeof quads, typeof quads, typeof quads] = [[], [], []];
      for (const q of quads) {
        if (q.face === 'left') buckets[0].push(q);
        else if (q.face === 'right') buckets[1].push(q);
        else buckets[2].push(q);
      }

      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const groups: Array<{ start: number; count: number; materialIndex: number }> = [];

      let vertexOffset = 0;
      buckets.forEach((bucket, matIdx) => {
        const startIndex = indices.length;
        for (const q of bucket) {
          for (let i = 0; i < 4; i++) {
            const v = q.vertices[i];
            positions.push(v[0], v[1], v[2]);
            normals.push(q.normal[0], q.normal[1], q.normal[2]);
            uvs.push(q.uvs[i].x, q.uvs[i].y);
          }
          indices.push(
            vertexOffset,
            vertexOffset + 1,
            vertexOffset + 2,
            vertexOffset,
            vertexOffset + 2,
            vertexOffset + 3,
          );
          vertexOffset += 4;
        }
        const count = indices.length - startIndex;
        if (count > 0) {
          groups.push({ start: startIndex, count, materialIndex: matIdx });
        }
      });

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      for (const g of groups) {
        geo.addGroup(g.start, g.count, g.materialIndex);
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return geo;
    }, [wall, footprint, height, openings, elevation]);

    useEffect(() => () => geometry.dispose(), [geometry]);

    const materials = useMemo(() => {
      const mLeft = createStandardMaterial(leftMat, '#ebe6dc', {
        selected: selectedSide === 'left' || selectedSide === 'both',
        clippingPlanes,
      });
      const mRight = createStandardMaterial(rightMat, '#f5f4f0', {
        selected: selectedSide === 'right' || selectedSide === 'both',
        clippingPlanes,
      });
      const mTrim = createStandardMaterial(undefined, '#d4d0c7', {
        selected: selectedSide === 'both',
        clippingPlanes,
      });
      mTrim.name = 'wall-trim';
      return [mLeft, mRight, mTrim];
    }, [leftMat, rightMat, selectedSide, clippingPlanes]);

    useEffect(
      () => () => {
        for (const m of materials) m.dispose();
      },
      [materials],
    );

    return (
      <mesh
        name={`wall:${wall.id}`}
        userData={{ type: 'wall', id: wall.id }}
        geometry={geometry}
        material={materials}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          const matIdx = e.face?.materialIndex;
          const side = matIdx === 0 ? 'left' : matIdx === 1 ? 'right' : undefined;
          onSelect(side);
        }}
      />
    );
  },
);

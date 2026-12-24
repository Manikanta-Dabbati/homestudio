import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ResolvedSlab } from '../../geometry/slabs';
import type { MaterialDef } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface SlabMesh3DProps {
  slab: ResolvedSlab;
  elevation: number;
  material: MaterialDef | undefined;
  railingMaterial: MaterialDef | undefined;
  selected: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: () => void;
}

export const SlabMesh3D: React.FC<SlabMesh3DProps> = React.memo(
  ({ slab, elevation, material, railingMaterial, selected, clippingPlanes, onSelect }) => {
    const geometry = useMemo(() => {
      const shape = new THREE.Shape();
      slab.polygon.forEach((p, idx) => {
        if (idx === 0) shape.moveTo(p.x, -p.y);
        else shape.lineTo(p.x, -p.y);
      });
      shape.closePath();

      for (const hole of slab.holes) {
        if (hole.length < 3) continue;
        const path = new THREE.Path();
        hole.forEach((p, idx) => {
          if (idx === 0) path.moveTo(p.x, -p.y);
          else path.lineTo(p.x, -p.y);
        });
        path.closePath();
        shape.holes.push(path);
      }

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: slab.thickness,
        bevelEnabled: false,
      });
      // Rotate -PI/2 around X: shape z=[0..thickness] maps to world y=[0..+thickness],
      // so shifting down by slab.thickness puts the top of the slab cleanly at Y = elevation.
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, elevation - slab.thickness, 0);
      geo.computeVertexNormals();
      return geo;
    }, [slab.polygon, slab.holes, slab.thickness, elevation]);

    useEffect(() => () => geometry.dispose(), [geometry]);

    const mat = useMemo(
      () => createStandardMaterial(material, '#a3a6a8', { selected, clippingPlanes }),
      [material, selected, clippingPlanes],
    );
    const railMat = useMemo(
      () => createStandardMaterial(railingMaterial, '#282c30', { selected, clippingPlanes }),
      [railingMaterial, selected, clippingPlanes],
    );

    useEffect(
      () => () => {
        mat.dispose();
        railMat.dispose();
      },
      [mat, railMat],
    );

    const railSegments = useMemo(() => {
      if (!slab.railing || slab.polygon.length < 2) return [];
      const h = slab.railing.height;
      const segs: Array<{ midX: number; midZ: number; len: number; yaw: number; pA: [number, number] }> = [];
      for (let i = 0; i < slab.polygon.length; i++) {
        const a = slab.polygon[i];
        const b = slab.polygon[(i + 1) % slab.polygon.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.1) continue;
        segs.push({
          midX: (a.x + b.x) / 2,
          midZ: (a.y + b.y) / 2,
          len,
          yaw: -Math.atan2(dy, dx),
          pA: [a.x, a.y],
        });
      }
      return segs.map((s) => ({ ...s, height: h }));
    }, [slab.polygon, slab.railing]);

    return (
      <group
        name={`slab:${slab.id}`}
        userData={{ type: 'slab', id: slab.id }}
        onClick={(e) => {
          e.stopPropagation();
          if (!slab.id.startsWith('auto-slab-')) onSelect();
        }}
      >
        <mesh geometry={geometry} material={mat} castShadow receiveShadow />

        {railSegments.map((seg, i) => (
          <group key={i}>
            {/* Corner post */}
            <mesh position={[seg.pA[0], elevation + seg.height / 2, seg.pA[1]]} material={railMat} castShadow>
              <boxGeometry args={[0.05, seg.height, 0.05]} />
            </mesh>
            {/* Top rail */}
            <mesh
              position={[seg.midX, elevation + seg.height, seg.midZ]}
              rotation={[0, seg.yaw, 0]}
              material={railMat}
              castShadow
            >
              <boxGeometry args={[seg.len, 0.045, 0.05]} />
            </mesh>
            {/* Mid rail */}
            <mesh
              position={[seg.midX, elevation + seg.height * 0.5, seg.midZ]}
              rotation={[0, seg.yaw, 0]}
              material={railMat}
            >
              <boxGeometry args={[seg.len, 0.03, 0.03]} />
            </mesh>
          </group>
        ))}
      </group>
    );
  },
);

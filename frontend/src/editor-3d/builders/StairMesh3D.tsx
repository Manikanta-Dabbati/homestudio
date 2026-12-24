import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { computeStairMetrics } from '../../geometry/stairs';
import { planDegToWorldYaw, planToWorld } from '../../scene/coords';
import type { Floor, MaterialDef, Stair } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface StairMesh3DProps {
  stair: Stair;
  fromFloor: Floor;
  elevation: number;
  material: MaterialDef | undefined;
  selected: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: () => void;
}

export const StairMesh3D: React.FC<StairMesh3DProps> = React.memo(
  ({ stair, fromFloor, elevation, material, selected, clippingPlanes, onSelect }) => {
    const metrics = useMemo(() => computeStairMetrics(stair, fromFloor), [stair, fromFloor]);
    const stepMat = useMemo(
      () => createStandardMaterial(material, '#c49a6c', { selected, clippingPlanes }),
      [material, selected, clippingPlanes],
    );
    const stringerMat = useMemo(
      () => createStandardMaterial(undefined, '#3f3d38', { selected, clippingPlanes }),
      [selected, clippingPlanes],
    );

    useEffect(
      () => () => {
        stepMat.dispose();
        stringerMat.dispose();
      },
      [stepMat, stringerMat],
    );

    const steps = useMemo(() => {
      const arr: Array<{ y: number; z: number; stepH: number; tread: number }> = [];
      for (let i = 0; i < metrics.risers; i++) {
        const z = -stair.length / 2 + (i + 0.5) * metrics.treadDepth;
        const y = (i + 1) * metrics.riserHeight - metrics.riserHeight / 2;
        arr.push({ y, z, stepH: metrics.riserHeight, tread: metrics.treadDepth });
      }
      return arr;
    }, [metrics.riserHeight, metrics.risers, metrics.treadDepth, stair.length]);

    const slopeLen = Math.hypot(stair.length, metrics.rise);
    const slopeAngle = Math.atan2(metrics.rise, stair.length);

    return (
      <group
        name={`stair:${stair.id}`}
        userData={{ type: 'stair', id: stair.id }}
        position={planToWorld(stair.position, elevation)}
        rotation={[0, planDegToWorldYaw(stair.rotationDeg), 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {steps.map((s, idx) => (
          <mesh key={idx} position={[0, s.y, s.z]} material={stepMat} castShadow receiveShadow>
            <boxGeometry args={[stair.width - 0.08, s.stepH, s.tread + 0.02]} />
          </mesh>
        ))}

        {/* Left & right side stringers */}
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (stair.width / 2 - 0.025), metrics.rise / 2, 0]}
            rotation={[-slopeAngle, 0, 0]}
            material={stringerMat}
            castShadow
          >
            <boxGeometry args={[0.05, 0.22, slopeLen]} />
          </mesh>
        ))}
      </group>
    );
  },
);

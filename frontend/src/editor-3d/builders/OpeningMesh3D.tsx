import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { planToWorld, wallDirection } from '../../scene/coords';
import type { MaterialDef, Opening, Wall } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface OpeningMesh3DProps {
  opening: Opening;
  wall: Wall;
  elevation: number;
  frameMat: MaterialDef | undefined;
  panelMat: MaterialDef | undefined;
  selected: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: () => void;
}

export const OpeningMesh3D: React.FC<OpeningMesh3DProps> = React.memo(
  ({ opening, wall, elevation, frameMat, panelMat, selected, clippingPlanes, onSelect }) => {
    const dir = wallDirection(wall.start, wall.end);
    const angleY = -Math.atan2(dir.y, dir.x);
    const cx = wall.start.x + dir.x * opening.offset;
    const cy = wall.start.y + dir.y * opening.offset;
    const baseY = elevation + opening.sill;

    const frameMaterial = useMemo(
      () => createStandardMaterial(frameMat, '#3f3f46', { selected, clippingPlanes }),
      [frameMat, selected, clippingPlanes],
    );
    const panelMaterial = useMemo(
      () =>
        createStandardMaterial(panelMat, opening.type === 'window' ? '#c6e2f2' : '#c49a6c', {
          selected,
          clippingPlanes,
        }),
      [panelMat, opening.type, selected, clippingPlanes],
    );

    useEffect(
      () => () => {
        frameMaterial.dispose();
        panelMaterial.dispose();
      },
      [frameMaterial, panelMaterial],
    );

    const frameW = 0.055;
    const frameDepth = wall.thickness + 0.03;
    const w = opening.width;
    const h = opening.height;
    const innerW = Math.max(0.1, w - frameW * 2);
    const innerH = Math.max(0.1, h - frameW * (opening.type === 'window' ? 2 : 1));

    // Door pivot angle (slightly open 22 deg so interior depth is readable)
    const hingeX = opening.swing === 'left' ? -innerW / 2 : innerW / 2;
    const leafOffsetX = opening.swing === 'left' ? innerW / 2 : -innerW / 2;
    const openAngle =
      (opening.swing === 'left' ? 1 : -1) * (opening.openSide === 'left' ? 1 : -1) * ((22 * Math.PI) / 180);

    return (
      <group
        name={`opening:${opening.id}`}
        userData={{ type: 'opening', id: opening.id }}
        position={planToWorld({ x: cx, y: cy }, baseY)}
        rotation={[0, angleY, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {/* Left jamb */}
        <mesh position={[-w / 2 + frameW / 2, h / 2, 0]} material={frameMaterial} castShadow receiveShadow>
          <boxGeometry args={[frameW, h, frameDepth]} />
        </mesh>
        {/* Right jamb */}
        <mesh position={[w / 2 - frameW / 2, h / 2, 0]} material={frameMaterial} castShadow receiveShadow>
          <boxGeometry args={[frameW, h, frameDepth]} />
        </mesh>
        {/* Top header */}
        <mesh position={[0, h - frameW / 2, 0]} material={frameMaterial} castShadow receiveShadow>
          <boxGeometry args={[w, frameW, frameDepth]} />
        </mesh>

        {opening.type === 'window' && (
          <>
            {/* Bottom sill frame */}
            <mesh position={[0, frameW / 2, 0]} material={frameMaterial} castShadow receiveShadow>
              <boxGeometry args={[w + 0.04, frameW, frameDepth + 0.05]} />
            </mesh>
            {/* Center vertical mullion */}
            {w >= 0.9 && (
              <mesh position={[0, h / 2, 0]} material={frameMaterial} castShadow>
                <boxGeometry args={[0.035, innerH, 0.05]} />
              </mesh>
            )}
            {/* Transparent glass pane */}
            <mesh position={[0, h / 2, 0]} material={panelMaterial}>
              <boxGeometry args={[innerW, innerH, 0.018]} />
            </mesh>
          </>
        )}

        {(opening.type === 'door' || opening.type === 'gate') && (
          <group position={[hingeX, 0, 0]} rotation={[0, openAngle, 0]}>
            <mesh
              position={[leafOffsetX, innerH / 2, 0]}
              material={panelMaterial}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[innerW, innerH, 0.045]} />
            </mesh>
            {/* Door handle */}
            <mesh position={[leafOffsetX * 1.75, 1.0, 0.04]} material={frameMaterial}>
              <boxGeometry args={[0.1, 0.025, 0.05]} />
            </mesh>
          </group>
        )}
      </group>
    );
  },
);

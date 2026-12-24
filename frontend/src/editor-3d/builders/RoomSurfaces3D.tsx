import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { DetectedRoom } from '../../geometry/rooms';
import { pointInPolygon } from '../../geometry/vec2';
import type { Floor, MaterialDef, Room, Vec2 } from '../../scene/types';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface RoomSurfaces3DProps {
  room: Room;
  detected: DetectedRoom;
  floor: Floor;
  elevation: number;
  floorMat: MaterialDef | undefined;
  ceilingMat: MaterialDef | undefined;
  floorHoles: readonly Vec2[][];
  ceilingHoles: readonly Vec2[][];
  selectedSurface: 'floor' | 'ceiling' | 'both' | null;
  clippingPlanes: THREE.Plane[];
  showCeiling: boolean;
  onSelect: (surface: 'floor' | 'ceiling') => void;
}

function buildShapeGeometry(poly: readonly Vec2[], holes: readonly Vec2[][]): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  poly.forEach((p, idx) => {
    // Negate y so rotating -PI/2 around X maps (x, -y, 0) -> (x, 0, +y)
    if (idx === 0) shape.moveTo(p.x, -p.y);
    else shape.lineTo(p.x, -p.y);
  });
  shape.closePath();

  for (const hole of holes) {
    if (hole.length < 3) continue;
    const center = {
      x: hole.reduce((s, p) => s + p.x, 0) / hole.length,
      y: hole.reduce((s, p) => s + p.y, 0) / hole.length,
    };
    if (!pointInPolygon(center, poly)) continue;
    const path = new THREE.Path();
    hole.forEach((p, idx) => {
      if (idx === 0) path.moveTo(p.x, -p.y);
      else path.lineTo(p.x, -p.y);
    });
    path.closePath();
    shape.holes.push(path);
  }

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  // Assign planar meter UVs
  const pos = geo.getAttribute('position');
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvArr[i * 2] = pos.getX(i);
    uvArr[i * 2 + 1] = pos.getZ(i);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.computeVertexNormals();
  return geo;
}

export const RoomSurfaces3D: React.FC<RoomSurfaces3DProps> = React.memo(
  ({
    room,
    detected,
    floor,
    elevation,
    floorMat,
    ceilingMat,
    floorHoles,
    ceilingHoles,
    selectedSurface,
    clippingPlanes,
    showCeiling,
    onSelect,
  }) => {
    const floorGeo = useMemo(
      () => buildShapeGeometry(detected.interiorPolygon, floorHoles),
      [detected.interiorPolygon, floorHoles],
    );
    const ceilingGeo = useMemo(
      () => buildShapeGeometry(detected.interiorPolygon, ceilingHoles),
      [detected.interiorPolygon, ceilingHoles],
    );

    useEffect(
      () => () => {
        floorGeo.dispose();
        ceilingGeo.dispose();
      },
      [floorGeo, ceilingGeo],
    );

    const fMat = useMemo(
      () =>
        createStandardMaterial(floorMat, '#c49a6c', {
          selected: selectedSurface === 'floor' || selectedSurface === 'both',
          clippingPlanes,
          doubleSided: true,
        }),
      [floorMat, selectedSurface, clippingPlanes],
    );
    const cMat = useMemo(
      () =>
        createStandardMaterial(ceilingMat, '#f5f4f0', {
          selected: selectedSurface === 'ceiling' || selectedSurface === 'both',
          clippingPlanes,
          doubleSided: true,
        }),
      [ceilingMat, selectedSurface, clippingPlanes],
    );

    useEffect(
      () => () => {
        fMat.dispose();
        cMat.dispose();
      },
      [fMat, cMat],
    );

    const ceilY = elevation + (room.ceilingHeight ?? floor.height) - 0.015;

    return (
      <group>
        <mesh
          name={`room-floor:${room.id}`}
          userData={{ type: 'room', id: room.id, surface: 'floor' }}
          geometry={floorGeo}
          material={fMat}
          position={[0, elevation + 0.005, 0]}
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelect('floor');
          }}
        />
        {showCeiling && (
          <mesh
            name={`room-ceiling:${room.id}`}
            userData={{ type: 'room', id: room.id, surface: 'ceiling' }}
            geometry={ceilingGeo}
            material={cMat}
            position={[0, ceilY, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onSelect('ceiling');
            }}
          />
        )}
      </group>
    );
  },
);

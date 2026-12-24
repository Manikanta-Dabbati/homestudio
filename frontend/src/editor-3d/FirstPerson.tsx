import React, { useEffect, useRef } from 'react';
import { PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditorStore } from '../editor/store';
import { resolveFloorRooms } from '../geometry/rooms';
import { resolveStairWalkElevation, resolveWalkMovement } from '../geometry/walkCollision';
import { floorElevation } from '../scene/coords';

export const FirstPerson: React.FC = () => {
  const getThree = useThree((s) => s.get);
  const scene = useEditorStore((s) => s.scene);
  const activeFloorId = useEditorStore((s) => s.view.activeFloorId);
  const setActiveFloor = useEditorStore((s) => s.setActiveFloor);

  const keysRef = useRef<Set<string>>(new Set());
  const floorIdRef = useRef(activeFloorId);
  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());

  useEffect(() => {
    floorIdRef.current = activeFloorId;
  }, [activeFloorId]);

  useEffect(() => {
    const cam = getThree().camera;
    const resolved = resolveFloorRooms(scene, activeFloorId).rooms;
    const largest = [...resolved].sort((a, b) => b.detected.netArea - a.detected.netArea)[0];
    const elev = floorElevation(scene.floors, activeFloorId);
    const startX = largest ? largest.detected.anchor.x : scene.plot.width / 2;
    const startZ = largest ? largest.detected.anchor.y : scene.plot.depth / 2;
    cam.position.set(startX, elev + 1.6, startZ);
    cam.lookAt(startX + 1, elev + 1.6, startZ);
  }, [activeFloorId, getThree, scene]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      keysRef.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useFrame((state, delta) => {
    const cam = state.camera;
    const dt = Math.min(delta, 0.1);
    const keys = keysRef.current;
    const moveF = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const moveR = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

    if (keys.has('KeyQ')) cam.rotateY(1.8 * dt);
    if (keys.has('KeyE')) cam.rotateY(-1.8 * dt);

    const currentFloorId = floorIdRef.current;
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5.2 : 2.8;

    let nextX = cam.position.x;
    let nextZ = cam.position.z;

    if (moveF !== 0 || moveR !== 0) {
      cam.getWorldDirection(forwardVec.current);
      forwardVec.current.y = 0;
      if (forwardVec.current.lengthSq() > 1e-6) forwardVec.current.normalize();
      rightVec.current.crossVectors(forwardVec.current, THREE.Object3D.DEFAULT_UP).normalize();

      const dx = (forwardVec.current.x * moveF + rightVec.current.x * moveR) * speed * dt;
      const dz = (forwardVec.current.z * moveF + rightVec.current.z * moveR) * speed * dt;

      const curPlan = { x: nextX, y: nextZ };
      const desiredPlan = { x: curPlan.x + dx, y: curPlan.y + dz };
      const floorWalls = scene.walls.filter((w) => w.floorId === currentFloorId);
      const resolved = resolveWalkMovement(curPlan, desiredPlan, floorWalls, scene.openings, 0.25);
      nextX = resolved.x;
      nextZ = resolved.y;
    }

    const stairWalk = resolveStairWalkElevation(
      { x: nextX, y: nextZ },
      scene.stairs,
      scene.floors,
      currentFloorId,
    );
    cam.position.set(nextX, stairWalk.elevationY + 1.6, nextZ);
    if (stairWalk.floorId !== currentFloorId) {
      floorIdRef.current = stairWalk.floorId;
      setActiveFloor(stairWalk.floorId);
    }
  });

  return <PointerLockControls />;
};

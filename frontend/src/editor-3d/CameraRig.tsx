import React, { useEffect, useRef } from 'react';
import { CameraControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditorStore, type CameraPreset } from '../editor/store';
import { resolveFloorRooms } from '../geometry/rooms';
import { floorElevation } from '../scene/coords';
import type { SavedCamera } from '../scene/types';

export interface CameraBridgeHandle {
  getCurrentCamera: () => { position: [number, number, number]; target: [number, number, number]; fov: number } | null;
  jumpToViewpoint: (cam: SavedCamera) => void;
}

interface CameraRigProps {
  rootRef: React.RefObject<THREE.Group | null>;
  disabled: boolean;
  bridgeRef?: React.MutableRefObject<CameraBridgeHandle | null>;
}

export const CameraRig: React.FC<CameraRigProps> = ({ rootRef, disabled, bridgeRef }) => {
  const controlsRef = useRef<CameraControls | null>(null);
  const { camera, invalidate } = useThree();
  const scene = useEditorStore((s) => s.scene);
  const activeFloorId = useEditorStore((s) => s.view.activeFloorId);
  const presetReq = useEditorStore((s) => s.view.cameraPresetRequest);
  const fitReq = useEditorStore((s) => s.view.fitRequestId);
  const jumpReq = useEditorStore((s) => s.view.cameraJumpRequest);

  useEffect(() => {
    if (!bridgeRef) return;
    bridgeRef.current = {
      getCurrentCamera: () => {
        const ctrl = controlsRef.current;
        if (!ctrl) return null;
        const pos = new THREE.Vector3();
        const target = new THREE.Vector3();
        ctrl.getPosition(pos);
        ctrl.getTarget(target);
        const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 45;
        return {
          position: [pos.x, pos.y, pos.z],
          target: [target.x, target.y, target.z],
          fov,
        };
      },
      jumpToViewpoint: (cam) => {
        const ctrl = controlsRef.current;
        if (!ctrl) return;
        ctrl.setLookAt(
          cam.position[0],
          cam.position[1],
          cam.position[2],
          cam.target[0],
          cam.target[1],
          cam.target[2],
          true,
        );
        invalidate();
      },
    };
  }, [bridgeRef, camera, invalidate]);

  // Apply named camera preset
  useEffect(() => {
    if (!presetReq || disabled) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;

    const applyPreset = (preset: CameraPreset) => {
      // Compute house bounding box or fallback to plot center
      const box = new THREE.Box3();
      if (rootRef.current) {
        rootRef.current.traverse((child) => {
          if (child instanceof THREE.Mesh && child.name !== 'plot:ground') {
            box.expandByObject(child);
          }
        });
      }
      const hasHouse = !box.isEmpty();
      const center = hasHouse
        ? box.getCenter(new THREE.Vector3())
        : new THREE.Vector3(scene.plot.width / 2, 1.5, scene.plot.depth / 2);
      const size = hasHouse ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(10, 4, 10);
      const span = Math.max(size.x, size.z, 8);

      if (preset === 'fit') {
        if (rootRef.current && hasHouse) {
          ctrl.fitToBox(box, true, { paddingTop: 1.5, paddingBottom: 1.5, paddingLeft: 1.5, paddingRight: 1.5 });
        } else {
          ctrl.setLookAt(center.x + 12, 10, center.z + 12, center.x, 1.2, center.z, true);
        }
        invalidate();
        return;
      }

      if (preset === 'street') {
        const eyeY = scene.plot.groundElevation + 1.7;
        const dist = span * 1.35 + 4;
        let px = center.x;
        let pz = center.z + dist;
        if (scene.plot.streetSide === 'north') pz = center.z - dist;
        else if (scene.plot.streetSide === 'east') px = center.x + dist;
        else if (scene.plot.streetSide === 'west') px = center.x - dist;
        ctrl.setLookAt(px, eyeY, pz, center.x, eyeY + 0.6, center.z, true);
      } else if (preset === 'aerial') {
        const dist = span * 1.4 + 6;
        ctrl.setLookAt(center.x + dist * 0.75, dist * 0.85, center.z + dist * 0.75, center.x, center.y * 0.5, center.z, true);
      } else if (preset === 'top') {
        const dist = Math.max(scene.plot.width, scene.plot.depth, span) * 1.25;
        ctrl.setLookAt(center.x, dist, center.z + 0.05, center.x, 0, center.z, true);
      } else if (preset === 'isometric') {
        // 45° azimuth, 35.264° elevation
        const r = span * 1.5 + 5;
        const el = (35.264 * Math.PI) / 180;
        const az = Math.PI / 4;
        const h = Math.sin(el) * r;
        const horiz = Math.cos(el) * r;
        ctrl.setLookAt(
          center.x + Math.cos(az) * horiz,
          center.y + h,
          center.z + Math.sin(az) * horiz,
          center.x,
          center.y,
          center.z,
          true,
        );
      } else if (preset === 'interior') {
        const resolved = resolveFloorRooms(scene, activeFloorId).rooms;
        const largest = [...resolved].sort((a, b) => b.detected.netArea - a.detected.netArea)[0];
        const elev = floorElevation(scene.floors, activeFloorId);
        const eyeY = elev + 1.6;
        if (largest) {
          const a = largest.detected.anchor;
          ctrl.setLookAt(a.x - 1.1, eyeY, a.y - 1.1, a.x + 1.2, eyeY - 0.1, a.y + 1.2, true);
        } else {
          ctrl.setLookAt(center.x - 1.5, eyeY, center.z - 1.5, center.x + 1, eyeY, center.z + 1, true);
        }
      }
      invalidate();
    };

    applyPreset(presetReq.preset);
  }, [presetReq, disabled, rootRef, scene, activeFloorId, invalidate]);

  // Respond to F (fit-to-view) shortcut in 3D
  useEffect(() => {
    if (fitReq === 0 || disabled) return;
    const ctrl = controlsRef.current;
    if (!ctrl || !rootRef.current) return;
    const box = new THREE.Box3();
    rootRef.current.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name !== 'plot:ground') {
        box.expandByObject(child);
      }
    });
    if (!box.isEmpty()) {
      ctrl.fitToBox(box, true, { paddingTop: 1.5, paddingBottom: 1.5, paddingLeft: 1.5, paddingRight: 1.5 });
      invalidate();
    }
  }, [fitReq, disabled, rootRef, invalidate]);

  // Respond to saved viewpoint jump
  useEffect(() => {
    if (!jumpReq || disabled) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const { camera: cam } = jumpReq;
    ctrl.setLookAt(
      cam.position[0],
      cam.position[1],
      cam.position[2],
      cam.target[0],
      cam.target[1],
      cam.target[2],
      true,
    );
    invalidate();
  }, [jumpReq, disabled, invalidate]);

  if (disabled) return null;

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      minDistance={1}
      maxDistance={140}
      maxPolarAngle={Math.PI * 0.495}
      onChange={() => invalidate()}
    />
  );
};

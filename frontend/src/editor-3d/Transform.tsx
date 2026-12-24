import React, { useEffect, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { updateStairCommand } from '../editor/commands/stairs';
import { useEditorStore } from '../editor/store';
import { floorElevation, planDegToWorldYaw, planToWorld, worldYawToPlanDeg } from '../scene/coords';

export const TransformGizmo3D: React.FC = () => {
  const invalidate = useThree((s) => s.invalidate);
  const scene = useEditorStore((s) => s.scene);
  const selection = useEditorStore((s) => s.selection);
  const gizmoMode = useEditorStore((s) => s.view.gizmoMode);
  const firstPerson = useEditorStore((s) => s.view.firstPerson);
  const beginTransaction = useEditorStore((s) => s.beginTransaction);
  const previewTransaction = useEditorStore((s) => s.previewTransaction);
  const commitTransaction = useEditorStore((s) => s.commitTransaction);

  const [proxyObj, setProxyObj] = useState<THREE.Object3D | null>(null);
  const draggingRef = useRef(false);
  const baseSizeRef = useRef<{ width: number; depth: number; height: number } | null>(null);

  const single = selection.length === 1 ? selection[0] : null;
  const selectedObj = single?.type === 'object' ? scene.objects.find((o) => o.id === single.id) ?? null : null;
  const selectedStair = single?.type === 'stair' ? scene.stairs.find((s) => s.id === single.id) ?? null : null;

  const target = selectedObj ?? selectedStair;

  useEffect(() => {
    if (!proxyObj || !target || draggingRef.current) return;
    const elev = floorElevation(scene.floors, target.floorId);
    const y = selectedObj ? elev + selectedObj.elevation : elev;
    const [wx, wy, wz] = planToWorld(target.position, y);
    proxyObj.position.set(wx, wy, wz);
    proxyObj.rotation.set(0, planDegToWorldYaw(target.rotationDeg), 0);
    proxyObj.scale.set(1, 1, 1);
    invalidate();
  }, [proxyObj, target, selectedObj, scene.floors, invalidate]);

  if (firstPerson || !target) return null;

  const showX = gizmoMode !== 'rotate';
  const showY = gizmoMode === 'rotate' || (selectedObj !== null && (gizmoMode === 'translate' || gizmoMode === 'scale'));
  const showZ = gizmoMode !== 'rotate';

  return (
    <>
      <object3D ref={setProxyObj} name="hs-gizmo-proxy" />
      {proxyObj && (
        <TransformControls
          object={proxyObj}
          mode={gizmoMode}
          showX={showX}
          showY={showY}
          showZ={showZ}
          onMouseDown={() => {
            draggingRef.current = true;
            if (selectedObj) {
              baseSizeRef.current = { ...selectedObj.size };
            }
            beginTransaction();
          }}
          onObjectChange={() => {
            if (!draggingRef.current || !proxyObj) return;
            const floorElev = floorElevation(scene.floors, target.floorId);

            if (selectedObj) {
              const baseSize = baseSizeRef.current ?? selectedObj.size;
              previewTransaction((draft) => {
                const o = draft.objects.find((x) => x.id === selectedObj.id);
                if (!o) return;
                if (gizmoMode === 'translate') {
                  o.position = { x: proxyObj.position.x, y: proxyObj.position.z };
                  o.elevation = Math.max(0, proxyObj.position.y - floorElev);
                } else if (gizmoMode === 'rotate') {
                  o.rotationDeg = ((worldYawToPlanDeg(proxyObj.rotation.y) % 360) + 360) % 360;
                } else if (gizmoMode === 'scale') {
                  o.size = {
                    width: Math.max(0.1, Math.min(20, baseSize.width * Math.abs(proxyObj.scale.x))),
                    height: Math.max(0.1, Math.min(15, baseSize.height * Math.abs(proxyObj.scale.y))),
                    depth: Math.max(0.1, Math.min(20, baseSize.depth * Math.abs(proxyObj.scale.z))),
                  };
                }
              });
            } else if (selectedStair) {
              previewTransaction((draft) => {
                if (gizmoMode === 'translate') {
                  updateStairCommand(draft, {
                    stairId: selectedStair.id,
                    position: { x: proxyObj.position.x, y: proxyObj.position.z },
                  });
                } else if (gizmoMode === 'rotate') {
                  updateStairCommand(draft, {
                    stairId: selectedStair.id,
                    rotationDeg: worldYawToPlanDeg(proxyObj.rotation.y),
                  });
                }
              });
            }
            invalidate();
          }}
          onMouseUp={() => {
            draggingRef.current = false;
            baseSizeRef.current = null;
            commitTransaction(`3D ${gizmoMode}`);
            proxyObj.scale.set(1, 1, 1);
            invalidate();
          }}
        />
      )}
    </>
  );
};

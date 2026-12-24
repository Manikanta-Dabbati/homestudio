import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { getCatalogItem } from '../../catalog';
import { planDegToWorldYaw, planToWorld } from '../../scene/coords';
import type { MaterialDef, SceneObject } from '../../scene/types';
import { getCachedCustomGlb, loadCustomGlbByAssetId, type ParsedCustomGlb } from '../customGlbCache';
import { createStandardMaterial } from '../materials/proceduralTextures';

interface ObjectMesh3DProps {
  obj: SceneObject;
  elevation: number;
  materialsMap: Record<string, MaterialDef>;
  selected: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: () => void;
}

export const ObjectMesh3D: React.FC<ObjectMesh3DProps> = React.memo(
  ({ obj, elevation, materialsMap, selected, clippingPlanes, onSelect }) => {
    const isCustom = obj.catalogId.startsWith('custom:');
    const customAssetId = isCustom ? obj.catalogId.slice('custom:'.length) : null;
    const item = isCustom ? undefined : getCatalogItem(obj.catalogId);

    const [customGlb, setCustomGlb] = useState<ParsedCustomGlb | null>(() =>
      customAssetId ? getCachedCustomGlb(customAssetId) : null,
    );

    useEffect(() => {
      if (!customAssetId) return;
      let active = true;
      loadCustomGlbByAssetId(customAssetId).then((res) => {
        if (active && res) setCustomGlb(res);
      });
      return () => {
        active = false;
      };
    }, [customAssetId]);

    const clonedCustomScene = useMemo(() => {
      if (!customGlb) return null;
      return customGlb.unitGroup.clone(true);
    }, [customGlb]);

    const parts = useMemo(() => {
      if (isCustom && clonedCustomScene) return [];
      if (item) return item.build(obj.size);
      return [
        {
          shape: 'box' as const,
          position: [0, obj.size.height / 2, 0] as [number, number, number],
          size: [obj.size.width, obj.size.height, obj.size.depth] as [number, number, number],
          slot: 'default',
        },
      ];
    }, [isCustom, clonedCustomScene, item, obj.size]);

    const slotMaterials = useMemo(() => {
      const map = new Map<string, THREE.MeshStandardMaterial>();
      for (const p of parts) {
        if (map.has(p.slot)) continue;
        const matId =
          obj.materialSlots[p.slot] ??
          item?.slots.find((s) => s.name === p.slot)?.defaultMaterialId;
        const matDef = matId ? materialsMap[matId] : undefined;
        map.set(p.slot, createStandardMaterial(matDef, '#c49a6c', { selected, clippingPlanes }));
      }
      return map;
    }, [parts, obj.materialSlots, item, materialsMap, selected, clippingPlanes]);

    useEffect(
      () => () => {
        for (const m of slotMaterials.values()) m.dispose();
      },
      [slotMaterials],
    );

    return (
      <group
        name={`object:${obj.id}`}
        userData={{ type: 'object', id: obj.id, catalogId: obj.catalogId }}
        position={planToWorld(obj.position, elevation + obj.elevation)}
        rotation={[0, planDegToWorldYaw(obj.rotationDeg), 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {clonedCustomScene ? (
          <primitive
            object={clonedCustomScene}
            scale={[obj.size.width, obj.size.height, obj.size.depth]}
          />
        ) : (
          parts.map((part, idx) => {
            const mat = slotMaterials.get(part.slot);
            if (!mat) return null;
            const [sx, sy, sz] = part.size;
            return (
              <mesh
                key={idx}
                position={part.position}
                rotation={part.rotation ?? [0, 0, 0]}
                scale={part.shape === 'sphere' ? [sx, sy, sz] : [1, 1, 1]}
                material={mat}
                castShadow
                receiveShadow
              >
                {part.shape === 'box' && <boxGeometry args={[sx, sy, sz]} />}
                {part.shape === 'cylinder' && <cylinderGeometry args={[sx / 2, sx / 2, sy, 16]} />}
                {part.shape === 'sphere' && <sphereGeometry args={[0.5, 14, 12]} />}
                {part.shape === 'cone' && <coneGeometry args={[sx / 2, sy, 16]} />}
              </mesh>
            );
          })
        )}
      </group>
    );
  },
);

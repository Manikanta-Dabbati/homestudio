import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { setLightingCommand } from '../editor/commands/lighting';
import { addRoofCommand } from '../editor/commands/roofs';
import {
  useEditorStore,
  type CameraPreset,
  type FloorIsolation,
  type GizmoMode,
  type RenderQuality,
} from '../editor/store';
import { resolveFloorRooms } from '../geometry/rooms';
import { resolveFloorSlabs } from '../geometry/slabs';
import { stairFootprintPolygon } from '../geometry/stairs';
import { floorElevation, sortFloorsByIndex } from '../scene/coords';
import type { LightingPreset } from '../scene/types';
import { registerTestHookProviders } from '../services/testHooks';
import { ObjectMesh3D } from './builders/ObjectMesh3D';
import { OpeningMesh3D } from './builders/OpeningMesh3D';
import { RoofMesh3D } from './builders/RoofMesh3D';
import { RoomSurfaces3D } from './builders/RoomSurfaces3D';
import { SlabMesh3D } from './builders/SlabMesh3D';
import { StairMesh3D } from './builders/StairMesh3D';
import { WallMesh3D } from './builders/WallMesh3D';
import { CameraRig, type CameraBridgeHandle } from './CameraRig';
import { FirstPerson } from './FirstPerson';
import { Lighting } from './Lighting';
import { createStandardMaterial } from './materials/proceduralTextures';
import { TransformGizmo3D } from './Transform';

export interface Viewport3DHandle {
  getRootGroup: () => THREE.Group | null;
  getRenderer: () => THREE.WebGLRenderer | null;
  getThreeScene: () => THREE.Scene | null;
  getCamera: () => THREE.Camera | null;
  getCurrentCameraState: () => { position: [number, number, number]; target: [number, number, number]; fov: number } | null;
}

const SiteAreaMesh3D: React.FC<{
  id: string;
  polygon: Array<{ x: number; y: number }>;
  elevation: number;
  materialId: string;
  selected: boolean;
  onSelect: () => void;
}> = React.memo(({ id, polygon, elevation, materialId, selected, onSelect }) => {
  const matDef = useEditorStore((s) => s.scene.materials[materialId]);
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    polygon.forEach((p, i) => {
      if (i === 0) shape.moveTo(p.x, -p.y);
      else shape.lineTo(p.x, -p.y);
    });
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i);
      uvs[i * 2 + 1] = pos.getZ(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return g;
  }, [polygon]);
  useEffect(() => () => geo.dispose(), [geo]);

  const mat = useMemo(() => createStandardMaterial(matDef, '#94a38c', { selected }), [matDef, selected]);
  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh
      name={`site:${id}`}
      userData={{ type: 'siteArea', id }}
      geometry={geo}
      material={mat}
      position={[0, elevation + 0.012, 0]}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    />
  );
});

const SceneBridge: React.FC<{
  rootRef: React.RefObject<THREE.Group | null>;
  cameraBridgeRef: React.MutableRefObject<CameraBridgeHandle | null>;
  viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null>;
}> = ({ rootRef, cameraBridgeRef, viewportHandleRef }) => {
  const sceneState = useEditorStore((s) => s.scene);
  const selection = useEditorStore((s) => s.selection);
  const view = useEditorStore((s) => s.view);
  const getThree = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    getThree().gl.localClippingEnabled = true;
  }, [getThree]);

  useEffect(() => {
    invalidate();
  }, [sceneState, selection, view.activeFloorId, view.floorIsolation, view.showRoof, view.cutaway, view.quality, invalidate]);

  useEffect(() => {
    if (!viewportHandleRef) return;
    viewportHandleRef.current = {
      getRootGroup: () => rootRef.current,
      getRenderer: () => getThree().gl,
      getThreeScene: () => getThree().scene,
      getCamera: () => getThree().camera,
      getCurrentCameraState: () => cameraBridgeRef.current?.getCurrentCamera() ?? null,
    };
  }, [viewportHandleRef, rootRef, getThree, cameraBridgeRef]);

  useEffect(() => {
    registerTestHookProviders({
      getMeshInfo: (name) => {
        const root = rootRef.current;
        if (!root) return null;
        root.updateMatrixWorld(true);
        const obj = root.getObjectByName(name);
        if (!obj) return null;
        const box = new THREE.Box3().setFromObject(obj);
        const materialNames: string[] = [];
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of mats) {
              if (m?.name) materialNames.push(m.name);
            }
          }
        });
        return {
          name: obj.name,
          bbox: {
            min: [box.min.x, box.min.y, box.min.z],
            max: [box.max.x, box.max.y, box.max.z],
          },
          materialNames,
        };
      },
      raycastWall: (wallId, planX, planY, height) => {
        const root = rootRef.current;
        if (!root) return false;
        const wall = useEditorStore.getState().scene.walls.find((w) => w.id === wallId);
        if (!wall) return false;
        const obj = root.getObjectByName(`wall:${wallId}`);
        if (!obj) return false;
        root.updateMatrixWorld(true);
        const dx = wall.end.x - wall.start.x;
        const dy = wall.end.y - wall.start.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len;
        const ny = -dx / len;
        // Cast from left side straight through (planX, height, planY) toward right side
        const origin = new THREE.Vector3(planX + nx * 1.5, height, planY + ny * 1.5);
        const dir = new THREE.Vector3(-nx, 0, -ny).normalize();
        const raycaster = new THREE.Raycaster(origin, dir, 0, 3.0);
        return raycaster.intersectObject(obj, true).length > 0;
      },
    });
  }, [rootRef]);

  return null;
};

const HouseScene3D: React.FC<{
  viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null>;
}> = ({ viewportHandleRef }) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const cameraBridgeRef = useRef<CameraBridgeHandle | null>(null);
  const scene = useEditorStore((s) => s.scene);
  const selection = useEditorStore((s) => s.selection);
  const view = useEditorStore((s) => s.view);
  const setSelection = useEditorStore((s) => s.setSelection);
  const clearSelection = useEditorStore((s) => s.clearSelection);

  const sortedFloors = useMemo(() => sortFloorsByIndex(scene.floors), [scene.floors]);
  const activeFloor = sortedFloors.find((f) => f.id === view.activeFloorId) ?? sortedFloors[0];
  const activeFloorIndex = activeFloor?.index ?? 0;

  const visibleFloors = useMemo(() => {
    if (view.floorIsolation === 'active') {
      return sortedFloors.filter((f) => f.id === activeFloor?.id);
    }
    if (view.floorIsolation === 'activeAndBelow') {
      return sortedFloors.filter((f) => f.index <= activeFloorIndex);
    }
    return sortedFloors;
  }, [sortedFloors, view.floorIsolation, activeFloor?.id, activeFloorIndex]);

  const clippingPlanes = useMemo(() => {
    if (!view.cutaway || !activeFloor) return [];
    const cutY = floorElevation(scene.floors, activeFloor.id) + 1.2;
    return [new THREE.Plane(new THREE.Vector3(0, -1, 0), cutY)];
  }, [view.cutaway, activeFloor, scene.floors]);

  const terrainMat = useMemo(
    () => createStandardMaterial(scene.materials[scene.plot.terrainMaterialId], '#6b9454'),
    [scene.materials, scene.plot.terrainMaterialId],
  );
  useEffect(() => () => terrainMat.dispose(), [terrainMat]);

  const selectionMap = useMemo(() => {
    const map = new Map<string, { side?: 'left' | 'right'; surface?: 'floor' | 'ceiling' }>();
    for (const s of selection) {
      map.set(`${s.type}:${s.id}`, { side: s.side, surface: s.surface });
    }
    return map;
  }, [selection]);

  return (
    <>
      <Lighting scene={scene} quality={view.quality} />
      <CameraRig rootRef={rootRef} disabled={view.firstPerson} bridgeRef={cameraBridgeRef} />
      {view.firstPerson && <FirstPerson />}
      <TransformGizmo3D />
      <SceneBridge rootRef={rootRef} cameraBridgeRef={cameraBridgeRef} viewportHandleRef={viewportHandleRef} />

      <group ref={rootRef} name="house-root" onPointerMissed={() => clearSelection()}>
        {/* Terrain ground plane */}
        <mesh
          name="plot:ground"
          rotation={[-Math.PI / 2, 0, 0]}
          position={[scene.plot.width / 2, scene.plot.groundElevation - 0.02, scene.plot.depth / 2]}
          material={terrainMat}
          receiveShadow
        >
          <planeGeometry args={[scene.plot.width, scene.plot.depth]} />
        </mesh>

        {/* Site areas */}
        {scene.siteAreas.map((sa) => (
          <SiteAreaMesh3D
            key={sa.id}
            id={sa.id}
            polygon={sa.polygon}
            elevation={scene.plot.groundElevation}
            materialId={sa.materialId}
            selected={selectionMap.has(`siteArea:${sa.id}`)}
            onSelect={() => setSelection([{ type: 'siteArea', id: sa.id }])}
          />
        ))}

        {/* Per-floor architecture */}
        {visibleFloors.map((floor) => {
          const elev = floorElevation(scene.floors, floor.id);
          const floorWalls = scene.walls.filter((w) => w.floorId === floor.id);
          const wallById = new Map(floorWalls.map((w) => [w.id, w]));
          const floorOpenings = scene.openings.filter((o) => wallById.has(o.wallId));
          const { topology, rooms } = resolveFloorRooms(scene, floor.id);
          const slabs = resolveFloorSlabs(scene, floor.id);
          const floorStairs = scene.stairs.filter((st) => st.floorId === floor.id);
          const incomingStairHoles = scene.stairs
            .filter((st) => st.toFloorId === floor.id)
            .map((st) => stairFootprintPolygon(st));
          const outgoingStairHoles = floorStairs.map((st) => stairFootprintPolygon(st));
          const floorObjects = scene.objects.filter((o) => o.floorId === floor.id);
          const floorRoofs = view.showRoof && !view.cutaway ? scene.roofs.filter((r) => r.floorId === floor.id) : [];

          return (
            <group key={floor.id} name={`floor:${floor.id}`}>
              {/* Structural slabs & balconies */}
              {slabs.map((slab) => (
                <SlabMesh3D
                  key={slab.id}
                  slab={slab}
                  elevation={elev}
                  material={scene.materials[slab.materialId]}
                  railingMaterial={slab.railing ? scene.materials[slab.railing.materialId] : undefined}
                  selected={selectionMap.has(`slab:${slab.id}`)}
                  clippingPlanes={clippingPlanes}
                  onSelect={() => setSelection([{ type: 'slab', id: slab.id }])}
                />
              ))}

              {/* Room floor & ceiling finishes */}
              {rooms.map(({ room, detected }) => {
                const sel = selectionMap.get(`room:${room.id}`);
                return (
                  <RoomSurfaces3D
                    key={room.id}
                    room={room}
                    detected={detected}
                    floor={floor}
                    elevation={elev}
                    floorMat={scene.materials[room.floorMaterialId]}
                    ceilingMat={scene.materials[room.ceilingMaterialId]}
                    floorHoles={incomingStairHoles}
                    ceilingHoles={outgoingStairHoles}
                    selectedSurface={sel ? (sel.surface ?? 'both') : null}
                    clippingPlanes={clippingPlanes}
                    showCeiling={!view.cutaway && view.floorIsolation !== 'active'}
                    onSelect={(surface) => setSelection([{ type: 'room', id: room.id, surface }])}
                  />
                );
              })}

              {/* Walls with real door & window cutouts */}
              {floorWalls.map((wall) => {
                const fp = topology.footprints.get(wall.id);
                if (!fp) return null;
                const sel = selectionMap.get(`wall:${wall.id}`);
                return (
                  <WallMesh3D
                    key={wall.id}
                    wall={wall}
                    floor={floor}
                    footprint={fp}
                    openings={floorOpenings}
                    elevation={elev}
                    leftMat={scene.materials[wall.leftMaterialId]}
                    rightMat={scene.materials[wall.rightMaterialId]}
                    selectedSide={sel ? (sel.side ?? 'both') : null}
                    clippingPlanes={clippingPlanes}
                    onSelect={(side) => setSelection([{ type: 'wall', id: wall.id, side }])}
                  />
                );
              })}

              {/* Door frames/leaves and window frames/glass */}
              {floorOpenings.map((o) => {
                const host = wallById.get(o.wallId);
                if (!host) return null;
                return (
                  <OpeningMesh3D
                    key={o.id}
                    opening={o}
                    wall={host}
                    elevation={elev}
                    frameMat={scene.materials[o.frameMaterialId]}
                    panelMat={scene.materials[o.panelMaterialId]}
                    selected={selectionMap.has(`opening:${o.id}`)}
                    clippingPlanes={clippingPlanes}
                    onSelect={() => setSelection([{ type: 'opening', id: o.id }])}
                  />
                );
              })}

              {/* Stairs */}
              {floorStairs.map((st) => (
                <StairMesh3D
                  key={st.id}
                  stair={st}
                  fromFloor={floor}
                  elevation={elev}
                  material={scene.materials[st.materialId]}
                  selected={selectionMap.has(`stair:${st.id}`)}
                  clippingPlanes={clippingPlanes}
                  onSelect={() => setSelection([{ type: 'stair', id: st.id }])}
                />
              ))}

              {/* Furniture / landscape objects */}
              {floorObjects.map((obj) => (
                <ObjectMesh3D
                  key={obj.id}
                  obj={obj}
                  elevation={elev}
                  materialsMap={scene.materials}
                  selected={selectionMap.has(`object:${obj.id}`)}
                  clippingPlanes={clippingPlanes}
                  onSelect={() => setSelection([{ type: 'object', id: obj.id }])}
                />
              ))}

              {/* Roofs */}
              {floorRoofs.map((roof) => (
                <RoofMesh3D
                  key={roof.id}
                  roof={roof}
                  floorWalls={floorWalls}
                  baseElevation={elev + floor.height}
                  roofMat={scene.materials[roof.materialId]}
                  gableMat={scene.materials['mat-facade-stucco']}
                  selected={selectionMap.has(`roof:${roof.id}`)}
                  clippingPlanes={clippingPlanes}
                  onSelect={() => setSelection([{ type: 'roof', id: roof.id }])}
                />
              ))}
            </group>
          );
        })}
      </group>
    </>
  );
};

export const Viewport3D: React.FC<{ viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null> }> = ({
  viewportHandleRef,
}) => {
  const scene = useEditorStore((s) => s.scene);
  const view = useEditorStore((s) => s.view);
  const dispatch = useEditorStore((s) => s.dispatch);
  const updateView = useEditorStore((s) => s.updateView);
  const requestCameraPreset = useEditorStore((s) => s.requestCameraPreset);
  const setSelection = useEditorStore((s) => s.setSelection);

  const [showLightPopover, setShowLightPopover] = useState(false);

  const dpr: [number, number] =
    view.quality === 'low' ? [1, 1] : view.quality === 'medium' ? [1, 1.5] : [1, 2];

  return (
    <div className="hs-pane" data-testid="pane-3d">
      {/* 3D Controls overlay header */}
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: 8,
          right: 8,
          zIndex: 12,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 6,
          pointerEvents: 'none',
        }}
      >
        <div
          className="hs-pane-badge"
          style={{ position: 'static', flexShrink: 0 }}
        >
          3D Live View
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 4,
            pointerEvents: 'auto',
          }}
        >
        {/* Camera presets */}
        <div
          style={{
            display: 'inline-flex',
            gap: 2,
            background: 'rgba(255,255,255,0.9)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: 2,
          }}
        >
          {(
            [
              ['street', 'Street'],
              ['aerial', 'Aerial'],
              ['interior', 'Interior'],
              ['top', 'Top'],
              ['isometric', 'Iso'],
              ['fit', 'Fit'],
            ] as Array<[CameraPreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="hs-status-pill"
              data-testid={`cam-${id}`}
              onClick={() => requestCameraPreset(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* View toggles */}
        <div
          style={{
            display: 'inline-flex',
            gap: 2,
            background: 'rgba(255,255,255,0.9)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: 2,
          }}
        >
          <select
            aria-label="Floor visibility"
            className="hs-select"
            style={{ height: 22, width: 'auto', fontSize: 'var(--text-xs)' }}
            value={view.floorIsolation}
            onChange={(e) => updateView({ floorIsolation: e.target.value as FloorIsolation })}
          >
            <option value="all">All Floors</option>
            <option value="active">Active Floor</option>
            <option value="activeAndBelow">Active & Below</option>
          </select>

          <button
            type="button"
            className="hs-status-pill"
            aria-pressed={view.showRoof}
            onClick={() => updateView({ showRoof: !view.showRoof })}
          >
            Roof
          </button>
          <button
            type="button"
            className="hs-status-pill"
            aria-pressed={view.cutaway}
            onClick={() => updateView({ cutaway: !view.cutaway })}
          >
            Cutaway
          </button>
          <button
            type="button"
            className="hs-status-pill"
            aria-pressed={view.firstPerson}
            data-testid="walkthrough-btn"
            onClick={() => updateView({ firstPerson: !view.firstPerson })}
          >
            {view.firstPerson ? 'Exit Walk' : 'Walk (P)'}
          </button>
          <button
            type="button"
            className="hs-status-pill"
            aria-pressed={showLightPopover}
            onClick={() => setShowLightPopover((v) => !v)}
          >
            Light: {scene.lighting.preset}
          </button>
          <select
            aria-label="Render quality"
            className="hs-select"
            style={{ height: 22, width: 'auto', fontSize: 'var(--text-xs)' }}
            value={view.quality}
            onChange={(e) => updateView({ quality: e.target.value as RenderQuality })}
          >
            <option value="low">Low</option>
            <option value="medium">Med</option>
            <option value="high">High</option>
          </select>
        </div>

        {/* Gizmo mode & quick add roof */}
        <div
          style={{
            display: 'inline-flex',
            gap: 2,
            background: 'rgba(255,255,255,0.9)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: 2,
          }}
        >
          {(['translate', 'rotate', 'scale'] as GizmoMode[]).map((gm) => (
            <button
              key={gm}
              type="button"
              className="hs-status-pill"
              aria-pressed={view.gizmoMode === gm}
              onClick={() => updateView({ gizmoMode: gm })}
            >
              {gm === 'translate' ? 'Move' : gm === 'rotate' ? 'Rot' : 'Scale'}
            </button>
          ))}
          <button
            type="button"
            className="hs-status-pill"
            data-testid="add-roof-btn"
            onClick={() => {
              let id = '';
              const ok = dispatch('Add roof', (draft) => {
                id = addRoofCommand(draft, { floorId: view.activeFloorId });
              });
              if (ok && id) setSelection([{ type: 'roof', id }]);
            }}
          >
            + Roof
          </button>
        </div>
        </div>
      </div>

      {/* Lighting Popover */}
      {showLightPopover && (
        <div
          style={{
            position: 'absolute',
            top: 48,
            right: 10,
            zIndex: 14,
            width: 240,
            padding: 12,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div className="hs-section-title">Lighting & Sun</div>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['day', 'evening', 'night'] as LightingPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                className="hs-status-pill"
                style={{ flex: 1 }}
                aria-pressed={scene.lighting.preset === p}
                onClick={() => dispatch('Set lighting preset', (d) => setLightingCommand(d, { preset: p }))}
              >
                {p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
          <label style={{ fontSize: 'var(--text-xs)' }}>
            Sun Azimuth ({Math.round(scene.lighting.sunAzimuthDeg)}°)
            <input
              type="range"
              min={0}
              max={360}
              value={scene.lighting.sunAzimuthDeg}
              style={{ width: '100%' }}
              onChange={(e) =>
                dispatch('Adjust sun azimuth', (d) =>
                  setLightingCommand(d, { sunAzimuthDeg: Number(e.target.value) }),
                )
              }
            />
          </label>
          <label style={{ fontSize: 'var(--text-xs)' }}>
            Sun Elevation ({Math.round(scene.lighting.sunElevationDeg)}°)
            <input
              type="range"
              min={-15}
              max={85}
              value={scene.lighting.sunElevationDeg}
              style={{ width: '100%' }}
              onChange={(e) =>
                dispatch('Adjust sun elevation', (d) =>
                  setLightingCommand(d, { sunElevationDeg: Number(e.target.value) }),
                )
              }
            />
          </label>
          <label style={{ fontSize: 'var(--text-xs)' }}>
            Exposure ({scene.lighting.exposure.toFixed(2)})
            <input
              type="range"
              min={0.3}
              max={2.2}
              step={0.05}
              value={scene.lighting.exposure}
              style={{ width: '100%' }}
              onChange={(e) =>
                dispatch('Adjust exposure', (d) => setLightingCommand(d, { exposure: Number(e.target.value) }))
              }
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)' }}>
            <input
              type="checkbox"
              checked={scene.lighting.shadows}
              onChange={(e) =>
                dispatch('Toggle shadows', (d) => setLightingCommand(d, { shadows: e.target.checked }))
              }
            />
            Cast Shadows
          </label>
        </div>
      )}

      {view.firstPerson && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 12,
            background: 'rgba(28,27,24,0.85)',
            color: '#fff',
            padding: '6px 12px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-xs)',
          }}
        >
          First-Person Walkthrough · Click canvas to look · WASD move · Shift run · Esc exit
        </div>
      )}

      <Canvas
        frameloop={view.firstPerson ? 'always' : 'demand'}
        shadows={view.quality !== 'low'}
        dpr={dpr}
        camera={{ position: [14, 10, 16], fov: 45, near: 0.1, far: 500 }}
        gl={{ antialias: view.quality !== 'low', preserveDrawingBuffer: true }}
      >
        <HouseScene3D viewportHandleRef={viewportHandleRef} />
      </Canvas>
    </div>
  );
};

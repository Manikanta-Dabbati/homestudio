import React from 'react';
import type { SelectionItem } from '../../editor/store';
import { analyzeFloorObjectCollisions } from '../../geometry/collisions';
import { resolveFloorRooms } from '../../geometry/rooms';
import { computeStairMetrics, stairFootprintPolygon } from '../../geometry/stairs';
import { degToRad, sortFloorsByIndex, wallDirection, wallLeftNormal, wallLength } from '../../scene/coords';
import type { Opening, Room, Scene, SceneObject, SiteArea, Slab, Stair, UnitSystem, Vec2, Wall } from '../../scene/types';
import { formatArea, formatLength } from '../../scene/units';
import type { ResolvedImageAsset } from '../../services/assetCache';

export interface PlanLayerHandlers {
  onWallPointerDown?: (e: React.PointerEvent, wall: Wall) => void;
  onEndpointPointerDown?: (e: React.PointerEvent, wall: Wall, which: 'start' | 'end') => void;
  onOpeningPointerDown?: (e: React.PointerEvent, opening: Opening, wall: Wall) => void;
  onRoomPointerDown?: (e: React.PointerEvent, room: Room) => void;
  onStairPointerDown?: (e: React.PointerEvent, stair: Stair) => void;
  onObjectPointerDown?: (e: React.PointerEvent, obj: SceneObject) => void;
  onObjectRotatePointerDown?: (e: React.PointerEvent, obj: SceneObject) => void;
  onSiteAreaPointerDown?: (e: React.PointerEvent, siteArea: SiteArea) => void;
  onSlabPointerDown?: (e: React.PointerEvent, slab: Slab) => void;
}

export interface PlanLayersProps {
  scene: Scene;
  floorId: string;
  units: UnitSystem;
  zoom: number;
  selection?: readonly SelectionItem[];
  showGhostFloor?: boolean;
  showDimensions?: boolean;
  showLabels?: boolean;
  toolCursor?: string;
  handlers?: PlanLayerHandlers;
  tracingAssets?: Record<string, ResolvedImageAsset>;
}

function pointsToSvg(pts: readonly Vec2[]): string {
  return pts.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(' ');
}

export const PlanLayers: React.FC<PlanLayersProps> = ({
  scene,
  floorId,
  units,
  zoom,
  selection = [],
  showGhostFloor = true,
  showDimensions = true,
  showLabels = true,
  toolCursor = 'pointer',
  handlers,
  tracingAssets = {},
}) => {
  const inv = 1 / Math.max(zoom, 1);
  const floors = sortFloorsByIndex(scene.floors);
  const activeFloor = floors.find((f) => f.id === floorId);
  const lowerFloor =
    showGhostFloor && activeFloor && activeFloor.index > 0
      ? floors.find((f) => f.index === activeFloor.index - 1) ?? null
      : null;

  const { topology, rooms: resolvedRooms } = resolveFloorRooms(scene, floorId);
  const activeWalls = scene.walls.filter((w) => w.floorId === floorId);
  const wallById = new Map(activeWalls.map((w) => [w.id, w]));
  const activeOpenings = scene.openings.filter((o) => wallById.has(o.wallId));
  const activeStairs = scene.stairs.filter((st) => st.floorId === floorId || st.toFloorId === floorId);
  const activeObjects = scene.objects.filter((obj) => obj.floorId === floorId);
  const activeSlabs = scene.slabs.filter((sl) => sl.floorId === floorId && sl.polygon);
  const activeTracings = scene.tracingImages.filter((t) => t.floorId === floorId && t.visible);

  const selectedWallIds = new Set(selection.filter((s) => s.type === 'wall').map((s) => s.id));
  const selectedOpeningIds = new Set(selection.filter((s) => s.type === 'opening').map((s) => s.id));
  const selectedRoomIds = new Set(selection.filter((s) => s.type === 'room').map((s) => s.id));
  const selectedStairIds = new Set(selection.filter((s) => s.type === 'stair').map((s) => s.id));
  const selectedObjectIds = new Set(selection.filter((s) => s.type === 'object').map((s) => s.id));
  const selectedSiteIds = new Set(selection.filter((s) => s.type === 'siteArea').map((s) => s.id));
  const selectedSlabIds = new Set(selection.filter((s) => s.type === 'slab').map((s) => s.id));
  const collisionStatus = analyzeFloorObjectCollisions(scene, floorId);

  const ghostWalls = lowerFloor ? scene.walls.filter((w) => w.floorId === lowerFloor.id && w.kind === 'building') : [];

  return (
    <g data-layer="plan-root">
      {/* Plot boundary */}
      <rect
        x={0}
        y={0}
        width={scene.plot.width}
        height={scene.plot.depth}
        fill="#f6f8f4"
        fillOpacity={0.55}
        stroke="#8da084"
        strokeWidth={1.5 * inv}
        strokeDasharray={`${6 * inv} ${4 * inv}`}
      />

      {/* Floor-plan tracing reference overlays */}
      {activeTracings.length > 0 && (
        <g data-layer="tracing-images" style={{ pointerEvents: 'none' }}>
          {activeTracings.map((t) => {
            const resolved = tracingAssets[t.assetRef];
            if (!resolved) return null;
            return (
              <image
                key={t.id}
                data-entity-type="tracing"
                data-entity-id={t.id}
                href={resolved.url}
                x={0}
                y={0}
                width={resolved.naturalWidth * t.metersPerPixel}
                height={resolved.naturalHeight * t.metersPerPixel}
                opacity={t.opacity}
                transform={`translate(${t.position.x}, ${t.position.y}) rotate(${t.rotationDeg})`}
              />
            );
          })}
        </g>
      )}

      {/* Site areas (ground floor only) */}
      {activeFloor?.index === 0 &&
        scene.siteAreas.map((sa) => {
          const mat = scene.materials[sa.materialId];
          const isSelected = selectedSiteIds.has(sa.id);
          return (
            <polygon
              key={sa.id}
              data-entity-type="siteArea"
              data-entity-id={sa.id}
              points={pointsToSvg(sa.polygon)}
              fill={mat?.color ?? '#c8d6c0'}
              fillOpacity={0.38}
              stroke={isSelected ? '#2563eb' : '#6b7280'}
              strokeWidth={(isSelected ? 2 : 1) * inv}
              style={{ cursor: toolCursor }}
              onPointerDown={(e) => handlers?.onSiteAreaPointerDown?.(e, sa)}
            />
          );
        })}

      {/* Ghosted floor below */}
      {ghostWalls.length > 0 && (
        <g data-layer="ghost-floor" opacity={0.28} style={{ pointerEvents: 'none' }}>
          {ghostWalls.map((w) => (
            <line
              key={w.id}
              x1={w.start.x}
              y1={w.start.y}
              x2={w.end.x}
              y2={w.end.y}
              stroke="#64748b"
              strokeWidth={w.thickness}
              strokeDasharray={`${0.25} ${0.15}`}
            />
          ))}
        </g>
      )}

      {/* Custom slabs (balconies/terraces) */}
      {activeSlabs.map((slab) => {
        const isSelected = selectedSlabIds.has(slab.id);
        return (
          <polygon
            key={slab.id}
            data-entity-type="slab"
            data-entity-id={slab.id}
            points={pointsToSvg(slab.polygon!)}
            fill={scene.materials[slab.materialId]?.color ?? '#d6d3cd'}
            fillOpacity={0.48}
            stroke={isSelected ? '#2563eb' : '#57534e'}
            strokeWidth={(isSelected ? 2.2 : 1.5) * inv}
            strokeDasharray={slab.kind === 'balcony' ? `${4 * inv} ${2 * inv}` : undefined}
            style={{ cursor: toolCursor }}
            onPointerDown={(e) => handlers?.onSlabPointerDown?.(e, slab)}
          />
        );
      })}

      {/* Derived Rooms */}
      <g data-layer="rooms">
        {resolvedRooms.map(({ room, detected }) => {
          const isSelected = selectedRoomIds.has(room.id);
          const floorMat = scene.materials[room.floorMaterialId];
          return (
            <g key={room.id} data-entity-type="room" data-entity-id={room.id}>
              <polygon
                points={pointsToSvg(detected.interiorPolygon)}
                fill={isSelected ? '#dbeafe' : (floorMat?.color ?? '#ece6dc')}
                fillOpacity={isSelected ? 0.55 : 0.32}
                stroke={isSelected ? '#2563eb' : 'none'}
                strokeWidth={isSelected ? 2 * inv : 0}
                style={{ cursor: toolCursor }}
                onPointerDown={(e) => handlers?.onRoomPointerDown?.(e, room)}
              />
              {showLabels && (
                <>
                  <text
                    x={detected.anchor.x}
                    y={detected.anchor.y - 5 * inv}
                    fontSize={12 * inv}
                    fontWeight={600}
                    fill="#1c1b18"
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ pointerEvents: 'none' }}
                  >
                    {room.name}
                  </text>
                  <text
                    data-testid={`room-area-${room.id}`}
                    data-room-area="true"
                    x={detected.anchor.x}
                    y={detected.anchor.y + 10 * inv}
                    fontSize={11 * inv}
                    fontWeight={500}
                    fill="#57534a"
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ pointerEvents: 'none' }}
                  >
                    {formatArea(detected.netArea, units)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </g>

      {/* Walls (mitered footprints) */}
      <g data-layer="walls">
        {activeWalls.map((wall) => {
          const fp = topology.footprints.get(wall.id);
          const pts = fp
            ? fp.polygon
            : [wall.start, wall.end, wall.end, wall.start];
          const isSelected = selectedWallIds.has(wall.id);
          const isBoundary = wall.kind === 'boundary';

          return (
            <g key={wall.id} data-entity-type="wall" data-entity-id={wall.id}>
              <polygon
                points={pointsToSvg(pts)}
                fill={isSelected ? '#93c5fd' : isBoundary ? '#78716c' : '#35332e'}
                stroke={isSelected ? '#2563eb' : '#1c1b18'}
                strokeWidth={(isSelected ? 2.2 : 1) * inv}
                strokeDasharray={isBoundary ? `${5 * inv} ${3 * inv}` : undefined}
                style={{ cursor: toolCursor }}
                onPointerDown={(e) => handlers?.onWallPointerDown?.(e, wall)}
              />
              {isSelected && (
                <>
                  <circle
                    data-handle="start"
                    cx={wall.start.x}
                    cy={wall.start.y}
                    r={6 * inv}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={2 * inv}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => handlers?.onEndpointPointerDown?.(e, wall, 'start')}
                  />
                  <circle
                    data-handle="end"
                    cx={wall.end.x}
                    cy={wall.end.y}
                    r={6 * inv}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={2 * inv}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => handlers?.onEndpointPointerDown?.(e, wall, 'end')}
                  />
                </>
              )}
            </g>
          );
        })}
      </g>

      {/* Openings (doors, windows, gates, passages) */}
      <g data-layer="openings">
        {activeOpenings.map((opening) => {
          const wall = wallById.get(opening.wallId);
          if (!wall) return null;
          const isSelected = selectedOpeningIds.has(opening.id);
          const dir = wallDirection(wall.start, wall.end);
          const leftN = wallLeftNormal(wall.start, wall.end);
          const center: Vec2 = {
            x: wall.start.x + dir.x * opening.offset,
            y: wall.start.y + dir.y * opening.offset,
          };
          const halfW = opening.width / 2;
          const halfT = wall.thickness / 2;
          const p0 = { x: center.x - dir.x * halfW, y: center.y - dir.y * halfW };
          const p1 = { x: center.x + dir.x * halfW, y: center.y + dir.y * halfW };

          const cutoutPoly: Vec2[] = [
            { x: p0.x + leftN.x * (halfT + 0.01), y: p0.y + leftN.y * (halfT + 0.01) },
            { x: p1.x + leftN.x * (halfT + 0.01), y: p1.y + leftN.y * (halfT + 0.01) },
            { x: p1.x - leftN.x * (halfT + 0.01), y: p1.y - leftN.y * (halfT + 0.01) },
            { x: p0.x - leftN.x * (halfT + 0.01), y: p0.y - leftN.y * (halfT + 0.01) },
          ];

          // Door / gate swing geometry
          const swingSign = opening.openSide === 'left' ? 1 : -1;
          const hingePt = opening.swing === 'left' ? p0 : p1;
          const latchClosed = opening.swing === 'left' ? p1 : p0;
          const latchOpen: Vec2 = {
            x: hingePt.x + leftN.x * swingSign * opening.width,
            y: hingePt.y + leftN.y * swingSign * opening.width,
          };
          // Determine SVG arc sweep flag from cross product
          const v1x = latchClosed.x - hingePt.x;
          const v1y = latchClosed.y - hingePt.y;
          const v2x = latchOpen.x - hingePt.x;
          const v2y = latchOpen.y - hingePt.y;
          const sweepFlag = v1x * v2y - v1y * v2x > 0 ? 1 : 0;

          const accentStroke = isSelected ? '#2563eb' : '#1c1b18';

          return (
            <g
              key={opening.id}
              data-entity-type="opening"
              data-entity-id={opening.id}
              data-opening-type={opening.type}
              style={{ cursor: toolCursor }}
              onPointerDown={(e) => handlers?.onOpeningPointerDown?.(e, opening, wall)}
            >
              {/* Clear wall gap */}
              <polygon
                points={pointsToSvg(cutoutPoly)}
                fill="#faf9f6"
                stroke={isSelected ? '#2563eb' : 'none'}
                strokeWidth={isSelected ? 1.5 * inv : 0}
              />

              {opening.type === 'window' && (
                <>
                  <line
                    x1={p0.x + leftN.x * halfT}
                    y1={p0.y + leftN.y * halfT}
                    x2={p1.x + leftN.x * halfT}
                    y2={p1.y + leftN.y * halfT}
                    stroke={accentStroke}
                    strokeWidth={1.5 * inv}
                  />
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={isSelected ? '#2563eb' : '#0284c7'}
                    strokeWidth={2 * inv}
                  />
                  <line
                    x1={p0.x - leftN.x * halfT}
                    y1={p0.y - leftN.y * halfT}
                    x2={p1.x - leftN.x * halfT}
                    y2={p1.y - leftN.y * halfT}
                    stroke={accentStroke}
                    strokeWidth={1.5 * inv}
                  />
                </>
              )}

              {(opening.type === 'door' || opening.type === 'gate') && (
                <>
                  <line
                    x1={hingePt.x}
                    y1={hingePt.y}
                    x2={latchOpen.x}
                    y2={latchOpen.y}
                    stroke={accentStroke}
                    strokeWidth={2.2 * inv}
                  />
                  <path
                    d={`M ${latchClosed.x.toFixed(4)} ${latchClosed.y.toFixed(4)} A ${opening.width.toFixed(4)} ${opening.width.toFixed(4)} 0 0 ${sweepFlag} ${latchOpen.x.toFixed(4)} ${latchOpen.y.toFixed(4)}`}
                    fill="none"
                    stroke={isSelected ? '#2563eb' : '#64748b'}
                    strokeWidth={1.2 * inv}
                    strokeDasharray={`${4 * inv} ${3 * inv}`}
                  />
                </>
              )}

              {opening.type === 'passage' && (
                <line
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={accentStroke}
                  strokeWidth={1.4 * inv}
                  strokeDasharray={`${4 * inv} ${4 * inv}`}
                />
              )}
            </g>
          );
        })}
      </g>

      {/* Stairs */}
      <g data-layer="stairs">
        {activeStairs.map((stair) => {
          const isFromFloor = stair.floorId === floorId;
          const isSelected = selectedStairIds.has(stair.id);
          const fromFloor = scene.floors.find((f) => f.id === stair.floorId);
          const metrics = fromFloor ? computeStairMetrics(stair, fromFloor) : null;
          const corners = stairFootprintPolygon(stair);
          const rad = degToRad(stair.rotationDeg);
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const toWorld = (lx: number, ly: number): Vec2 => ({
            x: stair.position.x + lx * cos - ly * sin,
            y: stair.position.y + lx * sin + ly * cos,
          });
          const risers = metrics?.risers ?? 14;
          const hw = stair.width / 2;
          const hl = stair.length / 2;
          const arrowStart = toWorld(0, -hl * 0.65);
          const arrowEnd = toWorld(0, hl * 0.65);

          return (
            <g
              key={stair.id}
              data-entity-type="stair"
              data-entity-id={stair.id}
              opacity={isFromFloor ? 1 : 0.45}
              style={{ cursor: isFromFloor ? toolCursor : 'default' }}
              onPointerDown={(e) => {
                if (isFromFloor) handlers?.onStairPointerDown?.(e, stair);
              }}
            >
              <polygon
                points={pointsToSvg(corners)}
                fill={isSelected ? '#dbeafe' : '#f1ede6'}
                stroke={isSelected ? '#2563eb' : '#44403c'}
                strokeWidth={(isSelected ? 2 : 1.3) * inv}
                strokeDasharray={isFromFloor ? undefined : `${5 * inv} ${3 * inv}`}
              />
              {Array.from({ length: risers - 1 }, (_, idx) => {
                const ly = -hl + ((idx + 1) / risers) * stair.length;
                const a = toWorld(-hw, ly);
                const b = toWorld(hw, ly);
                return (
                  <line
                    key={idx}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#78716c"
                    strokeWidth={0.9 * inv}
                  />
                );
              })}
              <line
                x1={arrowStart.x}
                y1={arrowStart.y}
                x2={arrowEnd.x}
                y2={arrowEnd.y}
                stroke={isSelected ? '#2563eb' : '#1c1b18'}
                strokeWidth={1.6 * inv}
              />
              <text
                x={stair.position.x}
                y={stair.position.y}
                fontSize={10 * inv}
                fontWeight={600}
                fill="#1c1b18"
                textAnchor="middle"
                dominantBaseline="central"
                style={{ pointerEvents: 'none' }}
              >
                {isFromFloor ? 'UP' : 'OPEN'}
              </text>
            </g>
          );
        })}
      </g>

      {/* Objects / furniture footprints */}
      <g data-layer="objects">
        {activeObjects.map((obj) => {
          const isSelected = selectedObjectIds.has(obj.id);
          const status = collisionStatus.get(obj.id);
          const hasWarn = (status?.warnings.length ?? 0) > 0;
          const rotHandleY = -obj.size.depth / 2 - 18 * inv;
          return (
            <g
              key={obj.id}
              data-entity-type="object"
              data-entity-id={obj.id}
              data-has-warning={hasWarn ? 'true' : 'false'}
              transform={`translate(${obj.position.x}, ${obj.position.y}) rotate(${obj.rotationDeg})`}
              style={{ cursor: toolCursor }}
              onPointerDown={(e) => handlers?.onObjectPointerDown?.(e, obj)}
            >
              <rect
                x={-obj.size.width / 2}
                y={-obj.size.depth / 2}
                width={obj.size.width}
                height={obj.size.depth}
                rx={0.04}
                fill={isSelected ? '#dbeafe' : hasWarn ? '#fef3c7' : '#e7e5e4'}
                stroke={isSelected ? '#2563eb' : hasWarn ? '#d97706' : '#57534e'}
                strokeWidth={(isSelected || hasWarn ? 2 : 1) * inv}
              />
              {/* Front direction tick */}
              <line
                x1={0}
                y1={-obj.size.depth / 2}
                x2={0}
                y2={-obj.size.depth / 2 + Math.min(0.18, obj.size.depth * 0.25)}
                stroke={isSelected ? '#2563eb' : '#78716c'}
                strokeWidth={1.5 * inv}
                style={{ pointerEvents: 'none' }}
              />
              {showLabels && obj.size.width * zoom >= 38 && obj.catalogId !== 'area-rug' && (
                <text
                  x={0}
                  y={0}
                  fontSize={9 * inv}
                  fill="#1c1b18"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={
                    ((obj.rotationDeg % 360) + 360) % 360 > 90 && ((obj.rotationDeg % 360) + 360) % 360 < 270
                      ? 'rotate(180)'
                      : undefined
                  }
                  style={{ pointerEvents: 'none' }}
                >
                  {obj.name}
                </text>
              )}
              {isSelected && (
                <>
                  <line
                    x1={0}
                    y1={-obj.size.depth / 2}
                    x2={0}
                    y2={rotHandleY}
                    stroke="#2563eb"
                    strokeWidth={1.2 * inv}
                  />
                  <circle
                    data-handle="rotate"
                    cx={0}
                    cy={rotHandleY}
                    r={5.5 * inv}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={2 * inv}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(e) => handlers?.onObjectRotatePointerDown?.(e, obj)}
                  />
                </>
              )}
            </g>
          );
        })}
      </g>

      {/* Wall Dimensions */}
      {showDimensions && (
        <g data-layer="dimensions" style={{ pointerEvents: 'none' }}>
          {activeWalls.map((wall) => {
            const len = wallLength(wall.start, wall.end);
            if (len < 0.2) return null;
            const leftN = wallLeftNormal(wall.start, wall.end);
            const offset = wall.thickness / 2 + 0.32;
            const dStart = { x: wall.start.x + leftN.x * offset, y: wall.start.y + leftN.y * offset };
            const dEnd = { x: wall.end.x + leftN.x * offset, y: wall.end.y + leftN.y * offset };
            const midX = (dStart.x + dEnd.x) / 2;
            const midY = (dStart.y + dEnd.y) / 2;
            const tick = 0.08;

            return (
              <g key={`dim-${wall.id}`} data-dim-wall={wall.id}>
                <line
                  x1={dStart.x}
                  y1={dStart.y}
                  x2={dEnd.x}
                  y2={dEnd.y}
                  stroke="#94a3b8"
                  strokeWidth={0.9 * inv}
                />
                <line
                  x1={dStart.x - leftN.x * tick}
                  y1={dStart.y - leftN.y * tick}
                  x2={dStart.x + leftN.x * tick}
                  y2={dStart.y + leftN.y * tick}
                  stroke="#94a3b8"
                  strokeWidth={0.9 * inv}
                />
                <line
                  x1={dEnd.x - leftN.x * tick}
                  y1={dEnd.y - leftN.y * tick}
                  x2={dEnd.x + leftN.x * tick}
                  y2={dEnd.y + leftN.y * tick}
                  stroke="#94a3b8"
                  strokeWidth={0.9 * inv}
                />
                <text
                  x={midX + leftN.x * 0.14}
                  y={midY + leftN.y * 0.14}
                  fontSize={10.5 * inv}
                  fill="#44403c"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontWeight={500}
                >
                  {formatLength(len, units)}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
};

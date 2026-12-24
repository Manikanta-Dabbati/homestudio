import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addObjectCommand, updateObjectCommand } from '../editor/commands/objects';
import { addOpeningCommand, updateOpeningCommand } from '../editor/commands/openings';
import { addRoomPolygonCommand } from '../editor/commands/rooms';
import { addSiteAreaCommand } from '../editor/commands/site';
import { addSlabCommand } from '../editor/commands/slabs';
import { addStairCommand, updateStairCommand } from '../editor/commands/stairs';
import { calibrateTracingImageCommand } from '../editor/commands/tracing';
import { addWallCommand, moveWallEndpointCommand, translateWallCommand } from '../editor/commands/walls';
import { useEditorStore, type SelectionItem } from '../editor/store';
import { snapPlanPoint, type SnapResult } from '../geometry/snap';
import { dist, projectPointOnSegment } from '../geometry/vec2';
import { wallDirection, wallLength } from '../scene/coords';
import type { Opening, Room, SceneObject, SiteArea, Slab, Stair, Vec2, Wall } from '../scene/types';
import { formatArea, formatLength, parseLength } from '../scene/units';
import {
  getCachedImageAsset,
  loadImageAsset,
  subscribeAssetCache,
  type ResolvedImageAsset,
} from '../services/assetCache';
import { registerTestHookProviders } from '../services/testHooks';
import { PlanLayers } from './layers/PlanLayers';
import { Rulers } from './Rulers';

type DragState =
  | { kind: 'pan'; startClient: Vec2; startPan: Vec2 }
  | { kind: 'marquee'; startPlan: Vec2; currentPlan: Vec2 }
  | { kind: 'wall-body'; wallId: string; startPlan: Vec2 }
  | { kind: 'wall-endpoint'; wallId: string; which: 'start' | 'end' }
  | { kind: 'opening-slide'; openingId: string; wallId: string }
  | { kind: 'stair-drag'; stairId: string; offset: Vec2 }
  | { kind: 'object-drag'; objectId: string; offset: Vec2 }
  | { kind: 'object-rotate'; objectId: string; center: Vec2 }
  | { kind: 'draw-wall'; startPlan: Vec2; currentPlan: Vec2 }
  | { kind: 'draw-room-rect'; startPlan: Vec2; currentPlan: Vec2 }
  | { kind: 'draw-site-rect'; startPlan: Vec2; currentPlan: Vec2 }
  | { kind: 'measure'; startPlan: Vec2; currentPlan: Vec2 };

export const PlanCanvas: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scene = useEditorStore((s) => s.scene);
  const selection = useEditorStore((s) => s.selection);
  const tool = useEditorStore((s) => s.tool);
  const view = useEditorStore((s) => s.view);
  const dispatch = useEditorStore((s) => s.dispatch);
  const beginTransaction = useEditorStore((s) => s.beginTransaction);
  const previewTransaction = useEditorStore((s) => s.previewTransaction);
  const commitTransaction = useEditorStore((s) => s.commitTransaction);
  const cancelTransaction = useEditorStore((s) => s.cancelTransaction);
  const setSelection = useEditorStore((s) => s.setSelection);
  const toggleSelection = useEditorStore((s) => s.toggleSelection);
  const clearSelection = useEditorStore((s) => s.clearSelection);
  const setZoomPan = useEditorStore((s) => s.setZoomPan);
  const setCursorPlan = useEditorStore((s) => s.setCursorPlan);
  const updateView = useEditorStore((s) => s.updateView);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [drag, setDrag] = useState<DragState | null>(null);
  const [polyPoints, setPolyPoints] = useState<Vec2[]>([]);
  const [snapPreview, setSnapPreview] = useState<SnapResult | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const [assetTick, setAssetTick] = useState(0);
  const [calibFirstPt, setCalibFirstPt] = useState<Vec2 | null>(null);
  const [calibSecondPt, setCalibSecondPt] = useState<Vec2 | null>(null);
  const [calibInput, setCalibInput] = useState('');

  useEffect(() => subscribeAssetCache(() => setAssetTick((n) => n + 1)), []);

  useEffect(() => {
    for (const t of scene.tracingImages) {
      if (t.floorId === view.activeFloorId && t.visible && !getCachedImageAsset(t.assetRef)) {
        void loadImageAsset(t.assetRef);
      }
    }
  }, [scene.tracingImages, view.activeFloorId]);

  const tracingAssets = useMemo(() => {
    void assetTick;
    const map: Record<string, ResolvedImageAsset> = {};
    for (const t of scene.tracingImages) {
      if (t.floorId === view.activeFloorId && t.visible) {
        const cached = getCachedImageAsset(t.assetRef);
        if (cached) map[t.assetRef] = cached;
      }
    }
    return map;
  }, [assetTick, scene.tracingImages, view.activeFloorId]);

  const activeWalls = useMemo(
    () => scene.walls.filter((w) => w.floorId === view.activeFloorId),
    [scene.walls, view.activeFloorId],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  // Fit-to-view on request
  useEffect(() => {
    if (view.fitRequestId === 0) return;
    const pad = 60;
    const w = Math.max(200, canvasSize.width - pad * 2);
    const h = Math.max(200, canvasSize.height - pad * 2);
    const zoomX = w / Math.max(scene.plot.width, 4);
    const zoomY = h / Math.max(scene.plot.depth, 4);
    const nextZoom = Math.max(12, Math.min(120, Math.min(zoomX, zoomY)));
    setZoomPan(nextZoom, {
      x: (canvasSize.width - scene.plot.width * nextZoom) / 2,
      y: (canvasSize.height - scene.plot.depth * nextZoom) / 2,
    });
  }, [view.fitRequestId, canvasSize.height, canvasSize.width, scene.plot.depth, scene.plot.width, setZoomPan]);

  const screenToPlan = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.pan.x) / view.zoom,
        y: (clientY - rect.top - view.pan.y) / view.zoom,
      };
    },
    [view.pan.x, view.pan.y, view.zoom],
  );

  const computeSnap = useCallback(
    (raw: Vec2, opts: { bypass?: boolean; anchor?: Vec2 | null; constrain45?: boolean } = {}): SnapResult => {
      return snapPlanPoint(raw, {
        walls: activeWalls,
        zoom: view.zoom,
        gridStep: view.gridStep,
        snapEnabled: view.snapEnabled,
        bypass: opts.bypass,
        anchor: opts.anchor,
        constrain45: opts.constrain45,
      });
    },
    [activeWalls, view.gridStep, view.snapEnabled, view.zoom],
  );

  useEffect(() => {
    registerTestHookProviders({
      planToScreen: (x, y) => {
        const svg = svgRef.current;
        if (!svg) return null;
        const rect = svg.getBoundingClientRect();
        return {
          x: rect.left + view.pan.x + x * view.zoom,
          y: rect.top + view.pan.y + y * view.zoom,
        };
      },
    });
  }, [view.pan.x, view.pan.y, view.zoom]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        setSpacePressed(true);
      }
      if (e.key === 'Escape') {
        if (
          drag &&
          ['wall-body', 'wall-endpoint', 'opening-slide', 'stair-drag', 'object-drag', 'object-rotate'].includes(
            drag.kind,
          )
        ) {
          cancelTransaction();
        }
        setDrag(null);
        setPolyPoints([]);
        setCalibFirstPt(null);
        setCalibSecondPt(null);
        setCalibInput('');
        if (view.calibratingTracingId) {
          updateView({ calibratingTracingId: null });
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cancelTransaction, drag, updateView, view.calibratingTracingId]);

  const findNearestWallForOpening = useCallback(
    (pt: Vec2): { wall: Wall; offset: number } | null => {
      let best: { wall: Wall; offset: number; d: number } | null = null;
      const maxDist = Math.max(0.45, 16 / view.zoom);
      for (const w of activeWalls) {
        const proj = projectPointOnSegment(pt, w.start, w.end);
        if (proj.dist <= maxDist && (!best || proj.dist < best.d)) {
          best = { wall: w, offset: proj.t * wallLength(w.start, w.end), d: proj.dist };
        }
      }
      return best ? { wall: best.wall, offset: best.offset } : null;
    },
    [activeWalls, view.zoom],
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(8, Math.min(300, view.zoom * factor));
    const planX = (mx - view.pan.x) / view.zoom;
    const planY = (my - view.pan.y) / view.zoom;
    setZoomPan(nextZoom, {
      x: mx - planX * nextZoom,
      y: my - planY * nextZoom,
    });
  };

  const handlePointerDownCanvas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: 'pan', startClient: { x: e.clientX, y: e.clientY }, startPan: { ...view.pan } });
      return;
    }
    if (e.button !== 0) return;

    const raw = screenToPlan(e.clientX, e.clientY);
    const snapped = computeSnap(raw, { bypass: e.altKey });

    if (view.calibratingTracingId) {
      if (!calibFirstPt) {
        setCalibFirstPt(raw);
        setCalibSecondPt(null);
      } else if (!calibSecondPt) {
        setCalibSecondPt(raw);
        setCalibInput(scene.units === 'metric' ? '5.0' : `16' 0"`);
      }
      return;
    }

    if (tool === 'wall') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: 'draw-wall', startPlan: snapped.point, currentPlan: snapped.point });
      return;
    }

    if (tool === 'room') {
      if (view.roomDrawMode === 'rect') {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ kind: 'draw-room-rect', startPlan: snapped.point, currentPlan: snapped.point });
      } else {
        // Polygon mode: click vertices, close on start point
        if (polyPoints.length >= 3 && dist(snapped.point, polyPoints[0]) < Math.max(0.25, 14 / view.zoom)) {
          const closed = [...polyPoints];
          setPolyPoints([]);
          dispatch('Draw room', (draft) => {
            addRoomPolygonCommand(draft, { floorId: view.activeFloorId, polygon: closed });
          });
        } else {
          setPolyPoints((prev) => [...prev, snapped.point]);
        }
      }
      return;
    }

    if (tool === 'door' || tool === 'window') {
      const hit = findNearestWallForOpening(raw);
      if (hit) {
        const openingType = tool === 'door' && hit.wall.kind === 'boundary' ? 'gate' : tool;
        let createdId = '';
        const ok = dispatch(`Add ${openingType}`, (draft) => {
          createdId = addOpeningCommand(draft, {
            wallId: hit.wall.id,
            type: openingType,
            offset: hit.offset,
          });
        });
        if (ok && createdId) {
          setSelection([{ type: 'opening', id: createdId }]);
        }
      }
      return;
    }

    if (tool === 'stairs') {
      let createdId = '';
      const ok = dispatch('Place stairs', (draft) => {
        createdId = addStairCommand(draft, { floorId: view.activeFloorId, position: snapped.point });
      });
      if (ok && createdId) {
        setSelection([{ type: 'stair', id: createdId }]);
      }
      return;
    }

    if (tool === 'furniture' || (tool === 'landscape' && view.landscapeMode === 'object')) {
      let createdId = '';
      const ok = dispatch('Place object', (draft) => {
        createdId = addObjectCommand(draft, {
          floorId: view.activeFloorId,
          catalogId: view.activeCatalogId,
          position: snapped.point,
        });
      });
      if (ok && createdId) {
        setSelection([{ type: 'object', id: createdId }]);
      }
      return;
    }

    if (tool === 'landscape' && view.landscapeMode !== 'object') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: 'draw-site-rect', startPlan: snapped.point, currentPlan: snapped.point });
      return;
    }

    if (tool === 'measure') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: 'measure', startPlan: snapped.point, currentPlan: snapped.point });
      return;
    }

    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (!e.shiftKey) clearSelection();
      setDrag({ kind: 'marquee', startPlan: raw, currentPlan: raw });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const raw = screenToPlan(e.clientX, e.clientY);
    const anchor =
      drag?.kind === 'draw-wall' || drag?.kind === 'measure'
        ? drag.startPlan
        : polyPoints.length > 0
          ? polyPoints[polyPoints.length - 1]
          : null;

    const snap = computeSnap(raw, {
      bypass: e.altKey,
      anchor,
      constrain45: e.shiftKey,
    });
    setSnapPreview(snap);
    setCursorPlan(snap.point);

    if (!drag) return;
    if (drag.kind === 'pan') {
      setZoomPan(view.zoom, {
        x: drag.startPan.x + (e.clientX - drag.startClient.x),
        y: drag.startPan.y + (e.clientY - drag.startClient.y),
      });
    } else if (drag.kind === 'marquee') {
      setDrag({ ...drag, currentPlan: raw });
    } else if (
      drag.kind === 'draw-wall' ||
      drag.kind === 'draw-room-rect' ||
      drag.kind === 'draw-site-rect' ||
      drag.kind === 'measure'
    ) {
      setDrag({ ...drag, currentPlan: snap.point });
    } else if (drag.kind === 'object-drag') {
      previewTransaction((draft) => {
        updateObjectCommand(draft, {
          objectId: drag.objectId,
          position: { x: snap.point.x - drag.offset.x, y: snap.point.y - drag.offset.y },
        });
      });
    } else if (drag.kind === 'object-rotate') {
      const ang = (Math.atan2(raw.y - drag.center.y, raw.x - drag.center.x) * 180) / Math.PI + 90;
      const snappedAng = e.altKey ? ang : Math.round(ang / 15) * 15;
      previewTransaction((draft) => {
        updateObjectCommand(draft, { objectId: drag.objectId, rotationDeg: snappedAng });
      });
    } else if (drag.kind === 'wall-body') {
      const dx = snap.point.x - drag.startPlan.x;
      const dy = snap.point.y - drag.startPlan.y;
      previewTransaction((draft) => {
        translateWallCommand(draft, { wallId: drag.wallId, dx, dy });
      });
    } else if (drag.kind === 'wall-endpoint') {
      previewTransaction((draft) => {
        moveWallEndpointCommand(draft, {
          wallId: drag.wallId,
          which: drag.which,
          position: snap.point,
          moveConnected: true,
        });
      });
    } else if (drag.kind === 'opening-slide') {
      const wall = scene.walls.find((w) => w.id === drag.wallId);
      if (wall) {
        const proj = projectPointOnSegment(raw, wall.start, wall.end);
        const offset = proj.t * wallLength(wall.start, wall.end);
        previewTransaction((draft) => {
          updateOpeningCommand(draft, { openingId: drag.openingId, offset });
        });
      }
    } else if (drag.kind === 'stair-drag') {
      previewTransaction((draft) => {
        updateStairCommand(draft, {
          stairId: drag.stairId,
          position: { x: snap.point.x - drag.offset.x, y: snap.point.y - drag.offset.y },
        });
      });
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;

    if (drag.kind === 'draw-wall') {
      dispatch('Draw wall', (draft) => {
        addWallCommand(draft, {
          floorId: view.activeFloorId,
          start: drag.startPlan,
          end: drag.currentPlan,
          kind: view.wallDrawKind,
        });
      });
    } else if (drag.kind === 'draw-room-rect') {
      const x1 = Math.min(drag.startPlan.x, drag.currentPlan.x);
      const x2 = Math.max(drag.startPlan.x, drag.currentPlan.x);
      const y1 = Math.min(drag.startPlan.y, drag.currentPlan.y);
      const y2 = Math.max(drag.startPlan.y, drag.currentPlan.y);
      if (x2 - x1 >= 0.3 && y2 - y1 >= 0.3) {
        dispatch('Draw rectangular room', (draft) => {
          addRoomPolygonCommand(draft, {
            floorId: view.activeFloorId,
            polygon: [
              { x: x1, y: y1 },
              { x: x2, y: y1 },
              { x: x2, y: y2 },
              { x: x1, y: y2 },
            ],
          });
        });
      }
    } else if (drag.kind === 'draw-site-rect') {
      const x1 = Math.min(drag.startPlan.x, drag.currentPlan.x);
      const x2 = Math.max(drag.startPlan.x, drag.currentPlan.x);
      const y1 = Math.min(drag.startPlan.y, drag.currentPlan.y);
      const y2 = Math.max(drag.startPlan.y, drag.currentPlan.y);
      if (x2 - x1 >= 0.4 && y2 - y1 >= 0.4) {
        const poly = [
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ];
        if (view.landscapeMode === 'balcony') {
          let id = '';
          const ok = dispatch('Add balcony', (draft) => {
            id = addSlabCommand(draft, { floorId: view.activeFloorId, kind: 'balcony', polygon: poly });
          });
          if (ok && id) setSelection([{ type: 'slab', id }]);
        } else if (view.landscapeMode !== 'object') {
          const kind = view.landscapeMode;
          let id = '';
          const ok = dispatch(`Add ${kind}`, (draft) => {
            id = addSiteAreaCommand(draft, { kind, polygon: poly });
          });
          if (ok && id) setSelection([{ type: 'siteArea', id }]);
        }
      }
    } else if (drag.kind === 'object-drag') {
      commitTransaction('Move object');
    } else if (drag.kind === 'object-rotate') {
      commitTransaction('Rotate object');
    } else if (drag.kind === 'marquee') {
      const minX = Math.min(drag.startPlan.x, drag.currentPlan.x);
      const maxX = Math.max(drag.startPlan.x, drag.currentPlan.x);
      const minY = Math.min(drag.startPlan.y, drag.currentPlan.y);
      const maxY = Math.max(drag.startPlan.y, drag.currentPlan.y);
      if (maxX - minX > 0.1 || maxY - minY > 0.1) {
        const inside = (p: Vec2) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
        const nextSel: SelectionItem[] = [];
        for (const w of activeWalls) {
          const mid = { x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 };
          if (inside(w.start) || inside(w.end) || inside(mid)) {
            nextSel.push({ type: 'wall', id: w.id });
          }
        }
        for (const st of scene.stairs.filter((s) => s.floorId === view.activeFloorId)) {
          if (inside(st.position)) nextSel.push({ type: 'stair', id: st.id });
        }
        for (const o of scene.objects.filter((obj) => obj.floorId === view.activeFloorId)) {
          if (inside(o.position)) nextSel.push({ type: 'object', id: o.id });
        }
        setSelection(nextSel);
      }
    } else if (drag.kind === 'wall-body') {
      commitTransaction('Move wall');
    } else if (drag.kind === 'wall-endpoint') {
      commitTransaction('Move wall corner');
    } else if (drag.kind === 'opening-slide') {
      commitTransaction('Slide opening');
    } else if (drag.kind === 'stair-drag') {
      commitTransaction('Move stairs');
    }

    if (drag.kind !== 'measure') {
      setDrag(null);
    } else {
      setDrag(null);
    }
  };

  const layerHandlers = useMemo(
    () => ({
      onWallPointerDown: (e: React.PointerEvent, wall: Wall) => {
        if (spacePressed || e.button !== 0) return;
        if (tool === 'door' || tool === 'window') {
          e.stopPropagation();
          const raw = screenToPlan(e.clientX, e.clientY);
          const proj = projectPointOnSegment(raw, wall.start, wall.end);
          const offset = proj.t * wallLength(wall.start, wall.end);
          const openingType = tool === 'door' && wall.kind === 'boundary' ? 'gate' : tool;
          let createdId = '';
          const ok = dispatch(`Add ${openingType}`, (draft) => {
            createdId = addOpeningCommand(draft, { wallId: wall.id, type: openingType, offset });
          });
          if (ok && createdId) setSelection([{ type: 'opening', id: createdId }]);
          return;
        }
        if (tool !== 'select') return;
        e.stopPropagation();
        if (e.shiftKey) {
          toggleSelection({ type: 'wall', id: wall.id });
          return;
        }
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'wall', id: wall.id }]);
        beginTransaction();
        const startPlan = computeSnap(screenToPlan(e.clientX, e.clientY), { bypass: e.altKey }).point;
        setDrag({ kind: 'wall-body', wallId: wall.id, startPlan });
      },
      onEndpointPointerDown: (e: React.PointerEvent, wall: Wall, which: 'start' | 'end') => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'wall', id: wall.id }]);
        beginTransaction();
        setDrag({ kind: 'wall-endpoint', wallId: wall.id, which });
      },
      onOpeningPointerDown: (e: React.PointerEvent, opening: Opening, wall: Wall) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        if (e.shiftKey) {
          toggleSelection({ type: 'opening', id: opening.id });
          return;
        }
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'opening', id: opening.id }]);
        beginTransaction();
        setDrag({ kind: 'opening-slide', openingId: opening.id, wallId: wall.id });
      },
      onRoomPointerDown: (e: React.PointerEvent, room: Room) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        if (e.shiftKey) toggleSelection({ type: 'room', id: room.id });
        else setSelection([{ type: 'room', id: room.id }]);
      },
      onStairPointerDown: (e: React.PointerEvent, stair: Stair) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'stair', id: stair.id }]);
        beginTransaction();
        const pt = computeSnap(screenToPlan(e.clientX, e.clientY), { bypass: e.altKey }).point;
        setDrag({
          kind: 'stair-drag',
          stairId: stair.id,
          offset: { x: pt.x - stair.position.x, y: pt.y - stair.position.y },
        });
      },
      onObjectPointerDown: (e: React.PointerEvent, obj: SceneObject) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        if (e.shiftKey) {
          toggleSelection({ type: 'object', id: obj.id });
          return;
        }
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'object', id: obj.id }]);
        beginTransaction();
        const pt = computeSnap(screenToPlan(e.clientX, e.clientY), { bypass: e.altKey }).point;
        setDrag({
          kind: 'object-drag',
          objectId: obj.id,
          offset: { x: pt.x - obj.position.x, y: pt.y - obj.position.y },
        });
      },
      onObjectRotatePointerDown: (e: React.PointerEvent, obj: SceneObject) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        svgRef.current?.setPointerCapture(e.pointerId);
        setSelection([{ type: 'object', id: obj.id }]);
        beginTransaction();
        setDrag({ kind: 'object-rotate', objectId: obj.id, center: { ...obj.position } });
      },
      onSiteAreaPointerDown: (e: React.PointerEvent, sa: SiteArea) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        setSelection([{ type: 'siteArea', id: sa.id }]);
      },
      onSlabPointerDown: (e: React.PointerEvent, slab: Slab) => {
        if (tool !== 'select' || spacePressed || e.button !== 0) return;
        e.stopPropagation();
        setSelection([{ type: 'slab', id: slab.id }]);
      },
    }),
    [beginTransaction, computeSnap, dispatch, screenToPlan, setSelection, spacePressed, toggleSelection, tool],
  );

  const gridSizePx = view.gridStep * view.zoom;
  const majorGridPx = gridSizePx * 2;
  const inv = 1 / Math.max(view.zoom, 1);

  const openingHover =
    (tool === 'door' || tool === 'window') && view.cursorPlan
      ? findNearestWallForOpening(view.cursorPlan)
      : null;

  return (
    <div className="hs-pane" data-testid="pane-2d">
      <div className="hs-pane-badge">2D Floor Plan</div>

      {/* Tracing Calibration Banner */}
      {view.calibratingTracingId && (
        <div
          data-testid="calibration-banner"
          style={{
            position: 'absolute',
            top: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--accent)',
            borderRadius: 'var(--radius-md)',
            padding: '6px 10px',
            boxShadow: 'var(--shadow-md)',
            fontSize: 'var(--text-xs)',
          }}
        >
          {!calibFirstPt ? (
            <span>Calibrate tracing image: click the <strong>first reference point</strong>.</span>
          ) : !calibSecondPt ? (
            <span>Click the <strong>second reference point</strong>.</span>
          ) : (
            <form
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              onSubmit={(ev) => {
                ev.preventDefault();
                const knownMeters = parseLength(calibInput, scene.units);
                if (knownMeters === null || knownMeters <= 0) {
                  pushToast('error', 'Enter a valid positive distance (e.g. 5.0 m or 16\' 0").');
                  return;
                }
                const measured = dist(calibFirstPt, calibSecondPt);
                const targetId = view.calibratingTracingId!;
                const ok = dispatch('Calibrate tracing scale', (draft) => {
                  calibrateTracingImageCommand(draft, {
                    tracingId: targetId,
                    measuredPlanMeters: measured,
                    knownRealMeters: knownMeters,
                  });
                });
                if (ok) {
                  pushToast('info', 'Calibrated tracing image scale.');
                  setCalibFirstPt(null);
                  setCalibSecondPt(null);
                  setCalibInput('');
                  updateView({ calibratingTracingId: null });
                }
              }}
            >
              <label htmlFor="calib-known-input">Known distance:</label>
              <input
                id="calib-known-input"
                data-testid="calib-distance-input"
                className="hs-input"
                style={{ width: 90, height: 24 }}
                value={calibInput}
                onChange={(ev) => setCalibInput(ev.target.value)}
                autoFocus
              />
              <button type="submit" className="hs-btn hs-btn-primary" data-testid="calib-apply-btn" style={{ height: 24 }}>
                Apply
              </button>
            </form>
          )}
          <button
            type="button"
            className="hs-btn"
            style={{ height: 24 }}
            onClick={() => {
              setCalibFirstPt(null);
              setCalibSecondPt(null);
              setCalibInput('');
              updateView({ calibratingTracingId: null });
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Contextual sub-bar for Wall / Room tools */}
      {(tool === 'wall' || tool === 'room') && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 10,
            display: 'flex',
            gap: 6,
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '4px 6px',
          }}
        >
          {tool === 'wall' && (
            <>
              <button
                type="button"
                className="hs-status-pill"
                aria-pressed={view.wallDrawKind === 'building'}
                onClick={() => updateView({ wallDrawKind: 'building' })}
              >
                Building Wall
              </button>
              <button
                type="button"
                className="hs-status-pill"
                aria-pressed={view.wallDrawKind === 'boundary'}
                onClick={() => updateView({ wallDrawKind: 'boundary' })}
              >
                Boundary Wall
              </button>
            </>
          )}
          {tool === 'room' && (
            <>
              <button
                type="button"
                className="hs-status-pill"
                aria-pressed={view.roomDrawMode === 'rect'}
                onClick={() => {
                  setPolyPoints([]);
                  updateView({ roomDrawMode: 'rect' });
                }}
              >
                Rectangle
              </button>
              <button
                type="button"
                className="hs-status-pill"
                aria-pressed={view.roomDrawMode === 'polygon'}
                onClick={() => updateView({ roomDrawMode: 'polygon' })}
              >
                Polygon
              </button>
            </>
          )}
        </div>
      )}

      <svg
        ref={svgRef}
        data-testid="plan-svg"
        width="100%"
        height="100%"
        style={{
          display: 'block',
          cursor:
            spacePressed || drag?.kind === 'pan'
              ? 'grabbing'
              : view.calibratingTracingId
                ? 'crosshair'
                : tool === 'select'
                  ? 'default'
                  : 'crosshair',
          userSelect: 'none',
          touchAction: 'none',
        }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <defs>
          {view.showGrid && (
            <>
              <pattern
                id="hs-grid-minor"
                width={gridSizePx}
                height={gridSizePx}
                patternUnits="userSpaceOnUse"
                x={view.pan.x % gridSizePx}
                y={view.pan.y % gridSizePx}
              >
                <path
                  d={`M ${gridSizePx} 0 L 0 0 0 ${gridSizePx}`}
                  fill="none"
                  stroke="#ebe8e0"
                  strokeWidth="1"
                />
              </pattern>
              <pattern
                id="hs-grid-major"
                width={majorGridPx}
                height={majorGridPx}
                patternUnits="userSpaceOnUse"
                x={view.pan.x % majorGridPx}
                y={view.pan.y % majorGridPx}
              >
                <rect width={majorGridPx} height={majorGridPx} fill="url(#hs-grid-minor)" />
                <path
                  d={`M ${majorGridPx} 0 L 0 0 0 ${majorGridPx}`}
                  fill="none"
                  stroke="#dcd8ce"
                  strokeWidth="1"
                />
              </pattern>
            </>
          )}
        </defs>

        {view.showGrid && <rect width="100%" height="100%" fill="url(#hs-grid-major)" />}

        <g transform={`translate(${view.pan.x}, ${view.pan.y}) scale(${view.zoom})`}>
          <PlanLayers
            scene={scene}
            floorId={view.activeFloorId}
            units={scene.units}
            zoom={view.zoom}
            selection={selection}
            toolCursor={view.calibratingTracingId ? 'crosshair' : tool === 'select' ? 'move' : 'crosshair'}
            handlers={view.calibratingTracingId ? undefined : layerHandlers}
            tracingAssets={tracingAssets}
          />

          {/* Interactive overlays */}
          <g style={{ pointerEvents: 'none' }}>
            {/* Snap guide line & marker */}
            {snapPreview?.guideLine && (
              <line
                x1={snapPreview.guideLine.from.x}
                y1={snapPreview.guideLine.from.y}
                x2={snapPreview.guideLine.to.x}
                y2={snapPreview.guideLine.to.y}
                stroke="#2563eb"
                strokeWidth={1 * inv}
                strokeDasharray={`${4 * inv} ${4 * inv}`}
                opacity={0.7}
              />
            )}
            {snapPreview && snapPreview.kind !== 'none' && tool !== 'select' && (
              <circle
                cx={snapPreview.point.x}
                cy={snapPreview.point.y}
                r={5 * inv}
                fill={snapPreview.kind === 'endpoint' ? '#2563eb' : 'none'}
                fillOpacity={0.25}
                stroke="#2563eb"
                strokeWidth={1.6 * inv}
              />
            )}

            {/* Opening snap ghost */}
            {openingHover && (() => {
              const d = wallDirection(openingHover.wall.start, openingHover.wall.end);
              const w = tool === 'window' ? 1.4 : 0.9;
              const cx = openingHover.wall.start.x + d.x * openingHover.offset;
              const cy = openingHover.wall.start.y + d.y * openingHover.offset;
              return (
                <line
                  x1={cx - d.x * (w / 2)}
                  y1={cy - d.y * (w / 2)}
                  x2={cx + d.x * (w / 2)}
                  y2={cy + d.y * (w / 2)}
                  stroke="#2563eb"
                  strokeWidth={openingHover.wall.thickness + 4 * inv}
                  opacity={0.4}
                />
              );
            })()}

            {/* Draw wall preview */}
            {drag?.kind === 'draw-wall' && (
              <>
                <line
                  x1={drag.startPlan.x}
                  y1={drag.startPlan.y}
                  x2={drag.currentPlan.x}
                  y2={drag.currentPlan.y}
                  stroke="#2563eb"
                  strokeWidth={3 * inv}
                  strokeDasharray={`${6 * inv} ${3 * inv}`}
                />
                <text
                  x={(drag.startPlan.x + drag.currentPlan.x) / 2}
                  y={(drag.startPlan.y + drag.currentPlan.y) / 2 - 14 * inv}
                  fontSize={12 * inv}
                  fill="#2563eb"
                  textAnchor="middle"
                  fontWeight={600}
                >
                  {formatLength(wallLength(drag.startPlan, drag.currentPlan), scene.units)} ·{' '}
                  {Math.round(
                    (Math.atan2(drag.currentPlan.y - drag.startPlan.y, drag.currentPlan.x - drag.startPlan.x) * 180) /
                      Math.PI,
                  )}
                  °
                </text>
              </>
            )}

            {/* Draw rectangular room or site area preview */}
            {(drag?.kind === 'draw-room-rect' || drag?.kind === 'draw-site-rect') && (() => {
              const x = Math.min(drag.startPlan.x, drag.currentPlan.x);
              const y = Math.min(drag.startPlan.y, drag.currentPlan.y);
              const w = Math.abs(drag.currentPlan.x - drag.startPlan.x);
              const h = Math.abs(drag.currentPlan.y - drag.startPlan.y);
              return (
                <>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={drag.kind === 'draw-site-rect' ? '#15803d' : '#2563eb'}
                    fillOpacity={0.12}
                    stroke={drag.kind === 'draw-site-rect' ? '#15803d' : '#2563eb'}
                    strokeWidth={2 * inv}
                    strokeDasharray={`${6 * inv} ${3 * inv}`}
                  />
                  <text
                    x={x + w / 2}
                    y={y + h / 2}
                    fontSize={12 * inv}
                    fill={drag.kind === 'draw-site-rect' ? '#15803d' : '#2563eb'}
                    textAnchor="middle"
                    fontWeight={600}
                  >
                    {formatLength(w, scene.units)} × {formatLength(h, scene.units)} ({formatArea(w * h, scene.units)})
                  </text>
                </>
              );
            })()}

            {/* Draw polygon room preview */}
            {polyPoints.length > 0 && (
              <>
                <polyline
                  points={[...polyPoints, ...(snapPreview ? [snapPreview.point] : [])]
                    .map((p) => `${p.x},${p.y}`)
                    .join(' ')}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth={2 * inv}
                  strokeDasharray={`${6 * inv} ${3 * inv}`}
                />
                {polyPoints.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={(i === 0 ? 7 : 4) * inv}
                    fill={i === 0 ? '#2563eb' : '#ffffff'}
                    stroke="#2563eb"
                    strokeWidth={1.5 * inv}
                  />
                ))}
              </>
            )}

            {/* Measure tool */}
            {drag?.kind === 'measure' && (
              <>
                <line
                  x1={drag.startPlan.x}
                  y1={drag.startPlan.y}
                  x2={drag.currentPlan.x}
                  y2={drag.currentPlan.y}
                  stroke="#d97706"
                  strokeWidth={2 * inv}
                  strokeDasharray={`${5 * inv} ${3 * inv}`}
                />
                <text
                  x={(drag.startPlan.x + drag.currentPlan.x) / 2}
                  y={(drag.startPlan.y + drag.currentPlan.y) / 2 - 12 * inv}
                  fontSize={12 * inv}
                  fill="#b45309"
                  textAnchor="middle"
                  fontWeight={600}
                >
                  {formatLength(dist(drag.startPlan, drag.currentPlan), scene.units)}
                </text>
              </>
            )}

            {/* Tracing calibration overlay */}
            {view.calibratingTracingId && calibFirstPt && (
              <>
                <circle
                  cx={calibFirstPt.x}
                  cy={calibFirstPt.y}
                  r={5 * inv}
                  fill="#dc2626"
                  stroke="#ffffff"
                  strokeWidth={1.5 * inv}
                />
                {(calibSecondPt ?? view.cursorPlan) && (
                  <>
                    <line
                      x1={calibFirstPt.x}
                      y1={calibFirstPt.y}
                      x2={(calibSecondPt ?? view.cursorPlan)!.x}
                      y2={(calibSecondPt ?? view.cursorPlan)!.y}
                      stroke="#dc2626"
                      strokeWidth={2 * inv}
                      strokeDasharray={`${5 * inv} ${3 * inv}`}
                    />
                    {calibSecondPt && (
                      <circle
                        cx={calibSecondPt.x}
                        cy={calibSecondPt.y}
                        r={5 * inv}
                        fill="#dc2626"
                        stroke="#ffffff"
                        strokeWidth={1.5 * inv}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {/* Marquee selection box */}
            {drag?.kind === 'marquee' && (
              <rect
                x={Math.min(drag.startPlan.x, drag.currentPlan.x)}
                y={Math.min(drag.startPlan.y, drag.currentPlan.y)}
                width={Math.abs(drag.currentPlan.x - drag.startPlan.x)}
                height={Math.abs(drag.currentPlan.y - drag.startPlan.y)}
                fill="#2563eb"
                fillOpacity={0.12}
                stroke="#2563eb"
                strokeWidth={1.2 * inv}
              />
            )}
          </g>
        </g>

        <Rulers
          width={canvasSize.width}
          height={canvasSize.height}
          zoom={view.zoom}
          pan={view.pan}
          units={scene.units}
        />
      </svg>
    </div>
  );
};

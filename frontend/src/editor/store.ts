import { create } from 'zustand';
import { reconcileSceneRooms } from '../geometry/rooms';
import { validateSceneAll } from '../geometry/validate';
import { createBlankScene } from '../scene/defaults';
import { newId } from '../scene/ids';
import { migrateScene } from '../scene/migrations';
import type { SavedCamera, Scene, SiteAreaKind, UnitSystem, Vec2 } from '../scene/types';
import {
  extractClipboardPayload,
  pasteClipboardCommand,
  type ClipboardPayload,
} from './commands/clipboard';
import { deleteEntitiesCommand } from './commands/delete';
import { CommandError } from './commands/errors';
import {
  createHistoryState,
  pushHistory,
  redoHistory,
  runWithPatches,
  undoHistory,
  type HistoryState,
} from './history';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'conflict' | 'offline';
export type ViewMode = '2d' | '3d' | 'split';
export type ToolId =
  | 'select'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'stairs'
  | 'furniture'
  | 'landscape'
  | 'measure';
export type FloorIsolation = 'all' | 'active' | 'activeAndBelow';
export type RenderQuality = 'low' | 'medium' | 'high';
export type CameraPreset = 'street' | 'aerial' | 'interior' | 'top' | 'isometric' | 'fit';
export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface SelectionItem {
  type: 'wall' | 'opening' | 'room' | 'slab' | 'roof' | 'stair' | 'object' | 'siteArea' | 'tracing';
  id: string;
  side?: 'left' | 'right';
  surface?: 'floor' | 'ceiling';
}

export interface ToastItem {
  id: string;
  kind: 'info' | 'warn' | 'error';
  message: string;
}

export interface ViewState {
  mode: ViewMode;
  activeFloorId: string;
  zoom: number;
  pan: Vec2;
  showGrid: boolean;
  gridStep: number;
  snapEnabled: boolean;
  floorIsolation: FloorIsolation;
  showRoof: boolean;
  cutaway: boolean;
  quality: RenderQuality;
  firstPerson: boolean;
  gizmoMode: GizmoMode;
  cursorPlan: Vec2 | null;
  toolbarCollapsed: boolean;
  inspectorCollapsed: boolean;
  wallDrawKind: 'building' | 'boundary';
  roomDrawMode: 'rect' | 'polygon';
  activeCatalogId: string;
  landscapeMode: 'object' | SiteAreaKind | 'balcony';
  fitRequestId: number;
  cameraPresetRequest: { preset: CameraPreset; seq: number } | null;
  cameraJumpRequest: { camera: SavedCamera; seq: number } | null;
  calibratingTracingId: string | null;
}

export interface ProjectMeta {
  id: string;
  revision: number;
  saveStatus: SaveStatus;
  dirty: boolean;
}

export interface EditorStore {
  project: ProjectMeta;
  scene: Scene;
  history: HistoryState;
  dragBase: Scene | null;
  selection: SelectionItem[];
  clipboard: ClipboardPayload | null;
  tool: ToolId;
  view: ViewState;
  toasts: ToastItem[];

  loadScene: (scene: Scene, meta?: Partial<ProjectMeta>) => void;
  dispatch: (label: string, recipe: (draft: Scene) => void) => boolean;
  beginTransaction: () => void;
  previewTransaction: (recipe: (draft: Scene) => void) => boolean;
  commitTransaction: (label: string) => boolean;
  cancelTransaction: () => void;
  undo: () => void;
  redo: () => void;

  setSelection: (items: SelectionItem[]) => void;
  toggleSelection: (item: SelectionItem) => void;
  clearSelection: () => void;
  selectAllOnActiveFloor: () => void;
  deleteSelection: () => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  duplicateSelection: () => void;

  setTool: (tool: ToolId) => void;
  setViewMode: (mode: ViewMode) => void;
  setActiveFloor: (floorId: string) => void;
  setZoomPan: (zoom: number, pan: Vec2) => void;
  requestFitToView: () => void;
  requestCameraPreset: (preset: CameraPreset) => void;
  requestCameraJump: (camera: SavedCamera) => void;
  setCursorPlan: (pt: Vec2 | null) => void;
  updateView: (partial: Partial<ViewState>) => void;
  setUnits: (units: UnitSystem) => void;
  setProjectName: (name: string) => void;
  setSaveStatus: (status: SaveStatus) => void;

  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;
}

const LOCAL_AUTOSAVE_KEY = 'homestudio:local-scene-v1';

export function createStarterScene(): Scene {
  const scene = createBlankScene({ name: 'Starter Studio Plan', plotWidth: 20, plotDepth: 20 });
  const floorId = scene.floors[0].id;
  scene.walls = [
    {
      id: 'wall-north',
      floorId,
      start: { x: 4, y: 4 },
      end: { x: 10, y: 4 },
      thickness: 0.2,
      height: null,
      kind: 'building',
      leftMaterialId: 'mat-facade-stucco',
      rightMaterialId: 'mat-paint-white',
    },
    {
      id: 'wall-east',
      floorId,
      start: { x: 10, y: 4 },
      end: { x: 10, y: 9 },
      thickness: 0.2,
      height: null,
      kind: 'building',
      leftMaterialId: 'mat-facade-stucco',
      rightMaterialId: 'mat-paint-white',
    },
    {
      id: 'wall-south',
      floorId,
      start: { x: 10, y: 9 },
      end: { x: 4, y: 9 },
      thickness: 0.2,
      height: null,
      kind: 'building',
      leftMaterialId: 'mat-facade-stucco',
      rightMaterialId: 'mat-paint-white',
    },
    {
      id: 'wall-west',
      floorId,
      start: { x: 4, y: 9 },
      end: { x: 4, y: 4 },
      thickness: 0.2,
      height: null,
      kind: 'building',
      leftMaterialId: 'mat-facade-stucco',
      rightMaterialId: 'mat-paint-white',
    },
  ];
  reconcileSceneRooms(scene);
  if (scene.rooms[0]) {
    scene.rooms[0].name = 'Living Room';
  }
  return scene;
}

function loadInitialScene(): Scene {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem(LOCAL_AUTOSAVE_KEY);
      if (saved) {
        const parsed = migrateScene(JSON.parse(saved));
        if (!validateSceneAll(parsed)) return parsed;
      }
    } catch {
      // Ignore corrupt local draft and fall back cleanly
    }
  }
  return createStarterScene();
}

function persistLocalDraft(scene: Scene, saveStatus: SaveStatus): void {
  if (saveStatus !== 'offline' || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_AUTOSAVE_KEY, JSON.stringify(scene));
  } catch {
    // Ignore quota errors
  }
}

const initialScene = loadInitialScene();

export const useEditorStore = create<EditorStore>((set, get) => ({
  project: {
    id: initialScene.id,
    revision: 1,
    saveStatus: 'offline',
    dirty: false,
  },
  scene: initialScene,
  history: createHistoryState(200),
  dragBase: null,
  selection: [],
  clipboard: null,
  tool: 'select',
  view: {
    mode: 'split',
    activeFloorId: initialScene.floors[0].id,
    zoom: 42,
    pan: { x: 60, y: 60 },
    showGrid: true,
    gridStep: 0.5,
    snapEnabled: true,
    floorIsolation: 'all',
    showRoof: true,
    cutaway: false,
    quality: 'medium',
    firstPerson: false,
    gizmoMode: 'translate',
    cursorPlan: null,
    toolbarCollapsed: false,
    inspectorCollapsed: false,
    wallDrawKind: 'building',
    roomDrawMode: 'rect',
    activeCatalogId: 'sofa-3seat',
    landscapeMode: 'patio',
    fitRequestId: 0,
    cameraPresetRequest: null,
    cameraJumpRequest: null,
    calibratingTracingId: null,
  },
  toasts: [],

  loadScene: (scene, meta) => {
    const firstFloorId = [...scene.floors].sort((a, b) => a.index - b.index)[0]?.id ?? '';
    set((state) => ({
      scene,
      history: createHistoryState(200),
      dragBase: null,
      selection: [],
      project: {
        id: meta?.id ?? scene.id,
        revision: meta?.revision ?? 1,
        saveStatus: meta?.saveStatus ?? 'saved',
        dirty: false,
      },
      view: {
        ...state.view,
        activeFloorId: firstFloorId,
        calibratingTracingId: null,
      },
    }));
  },

  dispatch: (label, recipe) => {
    const { scene, history, pushToast, project } = get();
    try {
      const { nextScene, patches, inversePatches } = runWithPatches(scene, (draft) => {
        recipe(draft);
        reconcileSceneRooms(draft);
      });
      if (patches.length === 0) return true;
      const err = validateSceneAll(nextScene);
      if (err) {
        pushToast('error', err);
        return false;
      }
      set((state) => {
        const floorStillExists = nextScene.floors.some((f) => f.id === state.view.activeFloorId);
        const activeFloorId = floorStillExists
          ? state.view.activeFloorId
          : [...nextScene.floors].sort((a, b) => a.index - b.index)[0]?.id ?? '';
        return {
          scene: nextScene,
          history: pushHistory(history, { label, patches, inversePatches, timestamp: Date.now() }),
          project: { ...state.project, dirty: true },
          view: floorStillExists ? state.view : { ...state.view, activeFloorId },
        };
      });
      persistLocalDraft(nextScene, project.saveStatus);
      return true;
    } catch (e) {
      const msg = e instanceof CommandError ? e.message : e instanceof Error ? e.message : 'Operation failed.';
      pushToast('error', msg);
      return false;
    }
  },

  beginTransaction: () => {
    set((state) => ({ dragBase: state.scene }));
  },

  previewTransaction: (recipe) => {
    const { dragBase } = get();
    if (!dragBase) return false;
    try {
      const { nextScene } = runWithPatches(dragBase, (draft) => {
        recipe(draft);
        reconcileSceneRooms(draft);
      });
      const err = validateSceneAll(nextScene);
      if (err) return false;
      set({ scene: nextScene });
      return true;
    } catch {
      return false;
    }
  },

  commitTransaction: (label) => {
    const { dragBase, scene, history, pushToast, project } = get();
    if (!dragBase) return false;
    if (dragBase === scene) {
      set({ dragBase: null });
      return true;
    }
    const err = validateSceneAll(scene);
    if (err) {
      pushToast('error', err);
      set({ scene: dragBase, dragBase: null });
      return false;
    }
    const { nextScene, patches, inversePatches } = runWithPatches(dragBase, () => scene);
    set((state) => ({
      scene: nextScene,
      dragBase: null,
      history: pushHistory(history, { label, patches, inversePatches, timestamp: Date.now() }),
      project: { ...state.project, dirty: true },
    }));
    persistLocalDraft(nextScene, project.saveStatus);
    return true;
  },

  cancelTransaction: () => {
    const { dragBase } = get();
    if (!dragBase) return;
    set({ scene: dragBase, dragBase: null });
  },

  undo: () => {
    const { scene, history, project } = get();
    const res = undoHistory(scene, history);
    if (!res.undoneLabel) return;
    set((state) => ({
      scene: res.scene,
      history: res.history,
      project: { ...state.project, dirty: true },
    }));
    persistLocalDraft(res.scene, project.saveStatus);
  },

  redo: () => {
    const { scene, history, project } = get();
    const res = redoHistory(scene, history);
    if (!res.redoneLabel) return;
    set((state) => ({
      scene: res.scene,
      history: res.history,
      project: { ...state.project, dirty: true },
    }));
    persistLocalDraft(res.scene, project.saveStatus);
  },

  setSelection: (items) => set({ selection: items }),

  toggleSelection: (item) =>
    set((state) => {
      const exists = state.selection.some((s) => s.type === item.type && s.id === item.id);
      return {
        selection: exists
          ? state.selection.filter((s) => !(s.type === item.type && s.id === item.id))
          : [...state.selection, item],
      };
    }),

  clearSelection: () => set({ selection: [] }),

  selectAllOnActiveFloor: () => {
    const { scene, view } = get();
    const fid = view.activeFloorId;
    const items: SelectionItem[] = [
      ...scene.walls.filter((w) => w.floorId === fid).map((w) => ({ type: 'wall' as const, id: w.id })),
      ...scene.stairs.filter((s) => s.floorId === fid).map((s) => ({ type: 'stair' as const, id: s.id })),
      ...scene.objects.filter((o) => o.floorId === fid).map((o) => ({ type: 'object' as const, id: o.id })),
    ];
    set({ selection: items });
  },

  deleteSelection: () => {
    const { selection, dispatch, clearSelection } = get();
    if (selection.length === 0) return;
    const ok = dispatch('Delete selection', (draft) => deleteEntitiesCommand(draft, selection));
    if (ok) clearSelection();
  },

  copySelection: () => {
    const { scene, selection, pushToast } = get();
    const payload = extractClipboardPayload(scene, selection);
    if (!payload) return;
    set({ clipboard: payload });
    pushToast('info', 'Copied selection to clipboard.');
  },

  pasteClipboard: () => {
    const { clipboard, view, dispatch, setSelection } = get();
    if (!clipboard) return;
    let pasted: SelectionItem[] = [];
    const ok = dispatch('Paste selection', (draft) => {
      pasted = pasteClipboardCommand(draft, clipboard, view.activeFloorId, 0.5);
    });
    if (ok && pasted.length > 0) setSelection(pasted);
  },

  duplicateSelection: () => {
    const { scene, selection, view, dispatch, setSelection } = get();
    const payload = extractClipboardPayload(scene, selection);
    if (!payload) return;
    let pasted: SelectionItem[] = [];
    const ok = dispatch('Duplicate selection', (draft) => {
      pasted = pasteClipboardCommand(draft, payload, view.activeFloorId, 0.5);
    });
    if (ok && pasted.length > 0) setSelection(pasted);
  },

  setTool: (tool) => set({ tool }),

  setViewMode: (mode) => set((state) => ({ view: { ...state.view, mode } })),

  setActiveFloor: (floorId) =>
    set((state) => ({
      view: { ...state.view, activeFloorId: floorId, calibratingTracingId: null },
      selection: [],
    })),

  setZoomPan: (zoom, pan) =>
    set((state) => ({
      view: { ...state.view, zoom: Math.max(8, Math.min(300, zoom)), pan },
    })),

  requestFitToView: () =>
    set((state) => ({
      view: { ...state.view, fitRequestId: state.view.fitRequestId + 1 },
    })),

  requestCameraPreset: (preset) =>
    set((state) => ({
      view: {
        ...state.view,
        firstPerson: false,
        cameraPresetRequest: { preset, seq: (state.view.cameraPresetRequest?.seq ?? 0) + 1 },
      },
    })),

  requestCameraJump: (camera) =>
    set((state) => ({
      view: {
        ...state.view,
        firstPerson: false,
        cameraJumpRequest: { camera, seq: (state.view.cameraJumpRequest?.seq ?? 0) + 1 },
      },
    })),

  setCursorPlan: (cursorPlan) => set((state) => ({ view: { ...state.view, cursorPlan } })),

  updateView: (partial) => set((state) => ({ view: { ...state.view, ...partial } })),

  setUnits: (units) => {
    get().dispatch('Change units', (draft) => {
      draft.units = units;
    });
  },

  setProjectName: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    get().dispatch('Rename project', (draft) => {
      draft.name = trimmed;
    });
  },

  setSaveStatus: (saveStatus) =>
    set((state) => ({
      project: { ...state.project, saveStatus, dirty: saveStatus === 'saved' ? false : state.project.dirty },
    })),

  pushToast: (kind, message) => {
    const id = newId();
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, kind, message }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 4500);
    }
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

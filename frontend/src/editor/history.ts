import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer';
import type { Scene } from '../scene/types';

enablePatches();

export interface HistoryEntry {
  label: string;
  patches: Patch[];
  inversePatches: Patch[];
  timestamp: number;
}

export interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  limit: number;
}

export function createHistoryState(limit = 200): HistoryState {
  return { past: [], future: [], limit };
}

export function runWithPatches(
  scene: Scene,
  recipe: (draft: Scene) => void,
): { nextScene: Scene; patches: Patch[]; inversePatches: Patch[] } {
  const [nextScene, patches, inversePatches] = produceWithPatches(scene, recipe);
  return { nextScene, patches, inversePatches };
}

export function pushHistory(history: HistoryState, entry: HistoryEntry): HistoryState {
  if (entry.patches.length === 0) return history;
  const past = [...history.past, entry];
  if (past.length > history.limit) {
    past.splice(0, past.length - history.limit);
  }
  return { ...history, past, future: [] };
}

export function undoHistory(
  scene: Scene,
  history: HistoryState,
): { scene: Scene; history: HistoryState; undoneLabel: string | null } {
  if (history.past.length === 0) {
    return { scene, history, undoneLabel: null };
  }
  const entry = history.past[history.past.length - 1];
  const nextScene = applyPatches(scene, entry.inversePatches);
  return {
    scene: nextScene,
    history: {
      ...history,
      past: history.past.slice(0, -1),
      future: [entry, ...history.future],
    },
    undoneLabel: entry.label,
  };
}

export function redoHistory(
  scene: Scene,
  history: HistoryState,
): { scene: Scene; history: HistoryState; redoneLabel: string | null } {
  if (history.future.length === 0) {
    return { scene, history, redoneLabel: null };
  }
  const [entry, ...rest] = history.future;
  const nextScene = applyPatches(scene, entry.patches);
  return {
    scene: nextScene,
    history: {
      ...history,
      past: [...history.past, entry],
      future: rest,
    },
    redoneLabel: entry.label,
  };
}

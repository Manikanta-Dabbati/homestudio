import type { SaveStatus, SelectionItem } from '../editor/store';
import type { Scene } from '../scene/types';

export interface MeshInfo {
  name: string;
  bbox: {
    min: [number, number, number];
    max: [number, number, number];
  };
  materialNames: string[];
}

export interface HomeStudioTestHooks {
  getScene: () => Scene;
  getSelection: () => SelectionItem[];
  planToScreen: (x: number, y: number) => { x: number; y: number } | null;
  getMeshInfo: (name: string) => MeshInfo | null;
  raycastWall: (wallId: string, planX: number, planY: number, height: number) => boolean;
  getSaveStatus: () => SaveStatus;
}

interface HookProviders {
  getScene?: () => Scene;
  getSelection?: () => SelectionItem[];
  getSaveStatus?: () => SaveStatus;
  planToScreen?: (x: number, y: number) => { x: number; y: number } | null;
  getMeshInfo?: (name: string) => MeshInfo | null;
  raycastWall?: (wallId: string, planX: number, planY: number, height: number) => boolean;
}

const providers: HookProviders = {};

declare global {
  interface Window {
    __HS_TEST__?: HomeStudioTestHooks;
  }
}

export function isTestHooksEnabled(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_E2E === '1');
}

export function registerTestHookProviders(partial: HookProviders): void {
  Object.assign(providers, partial);
  if (typeof window === 'undefined' || !isTestHooksEnabled()) return;

  window.__HS_TEST__ = {
    getScene: () => {
      if (!providers.getScene) throw new Error('Scene provider not mounted');
      return providers.getScene();
    },
    getSelection: () => providers.getSelection?.() ?? [],
    planToScreen: (x, y) => providers.planToScreen?.(x, y) ?? null,
    getMeshInfo: (name) => providers.getMeshInfo?.(name) ?? null,
    raycastWall: (wallId, planX, planY, height) => providers.raycastWall?.(wallId, planX, planY, height) ?? false,
    getSaveStatus: () => providers.getSaveStatus?.() ?? 'idle',
  };
}

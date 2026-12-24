import type { ProjectRepository } from './ProjectRepository';

export interface ResolvedImageAsset {
  url: string;
  naturalWidth: number;
  naturalHeight: number;
}

let activeRepo: ProjectRepository | null = null;
const imageCache = new Map<string, ResolvedImageAsset>();
const imagePending = new Map<string, Promise<ResolvedImageAsset | null>>();
const listeners = new Set<() => void>();

export function setActiveAssetRepository(repo: ProjectRepository | null): void {
  activeRepo = repo;
}

export function getActiveAssetRepository(): ProjectRepository | null {
  return activeRepo;
}

export function subscribeAssetCache(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(): void {
  for (const fn of listeners) fn();
}

export function getCachedImageAsset(assetRef: string): ResolvedImageAsset | null {
  return imageCache.get(assetRef) ?? null;
}

export function loadImageAsset(assetRef: string): Promise<ResolvedImageAsset | null> {
  const existing = imageCache.get(assetRef);
  if (existing) return Promise.resolve(existing);
  const inflight = imagePending.get(assetRef);
  if (inflight) return inflight;

  const task = (async (): Promise<ResolvedImageAsset | null> => {
    try {
      let url = assetRef;
      if (assetRef.startsWith('asset:')) {
        const assetId = assetRef.slice('asset:'.length);
        if (!activeRepo) return null;
        const bytes = await activeRepo.getAssetBytes(assetId);
        const blob = new Blob([bytes]);
        url = URL.createObjectURL(blob);
      }
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 1000, h: img.naturalHeight || 1000 });
        img.onerror = () => resolve({ w: 1000, h: 1000 });
        img.src = url;
      });
      const resolved: ResolvedImageAsset = { url, naturalWidth: dims.w, naturalHeight: dims.h };
      imageCache.set(assetRef, resolved);
      notify();
      return resolved;
    } catch {
      return null;
    } finally {
      imagePending.delete(assetRef);
    }
  })();

  imagePending.set(assetRef, task);
  return task;
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ObjectSize } from '../scene/types';
import { getActiveAssetRepository } from '../services/assetCache';
import { validateGlbBytes } from '../services/glbValidator';

export interface ParsedCustomGlb {
  /** Normalized group: bottom center sits at (0,0,0) and bounding box fits 1x1x1 unit cube */
  unitGroup: THREE.Group;
  naturalSize: ObjectSize;
}

const glbCache = new Map<string, ParsedCustomGlb>();
const glbPending = new Map<string, Promise<ParsedCustomGlb | null>>();

export async function parseAndCacheCustomGlb(assetId: string, bytes: ArrayBuffer): Promise<ParsedCustomGlb> {
  const existing = glbCache.get(assetId);
  if (existing) return existing;

  const check = validateGlbBytes(bytes);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid GLB asset.');
  }

  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(
      bytes,
      '',
      (result) => resolve(result),
      (err) => reject(err instanceof Error ? err : new Error('Failed to parse GLB geometry.')),
    );
  });

  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const sizeVec = new THREE.Vector3();
  const centerVec = new THREE.Vector3();
  box.getSize(sizeVec);
  box.getCenter(centerVec);

  const sx = Math.max(0.05, sizeVec.x);
  const sy = Math.max(0.05, sizeVec.y);
  const sz = Math.max(0.05, sizeVec.z);

  // Normalize so model sits bottom-centered at (0,0,0) and occupies unit cube [1,1,1]
  const wrapper = new THREE.Group();
  root.position.set(-centerVec.x / sx, -box.min.y / sy, -centerVec.z / sz);
  root.scale.set(1 / sx, 1 / sy, 1 / sz);
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  wrapper.add(root);

  const parsed: ParsedCustomGlb = {
    unitGroup: wrapper,
    naturalSize: {
      width: Math.max(0.1, Math.min(20, Number(sx.toFixed(2)))),
      height: Math.max(0.1, Math.min(15, Number(sy.toFixed(2)))),
      depth: Math.max(0.1, Math.min(20, Number(sz.toFixed(2)))),
    },
  };
  glbCache.set(assetId, parsed);
  return parsed;
}

export function getCachedCustomGlb(assetId: string): ParsedCustomGlb | null {
  return glbCache.get(assetId) ?? null;
}

export function loadCustomGlbByAssetId(assetId: string): Promise<ParsedCustomGlb | null> {
  const existing = glbCache.get(assetId);
  if (existing) return Promise.resolve(existing);
  const inflight = glbPending.get(assetId);
  if (inflight) return inflight;

  const task = (async (): Promise<ParsedCustomGlb | null> => {
    try {
      const repo = getActiveAssetRepository();
      if (!repo) return null;
      const bytes = await repo.getAssetBytes(assetId);
      return await parseAndCacheCustomGlb(assetId, bytes);
    } catch {
      return null;
    } finally {
      glbPending.delete(assetId);
    }
  })();

  glbPending.set(assetId, task);
  return task;
}

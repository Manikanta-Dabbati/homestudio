import { openDB, type IDBPDatabase } from 'idb';
import { newId } from '../scene/ids';
import type { Scene } from '../scene/types';
import { ApiClientError, apiRequest } from './api';
import { validateGlbBytes } from './glbValidator';

export interface ProjectSummary {
  id: string;
  name: string;
  archived: boolean;
  revision: number;
  floorCount: number;
  hasThumbnail: boolean;
  thumbnailDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  schemaVersion: number;
  scene: Scene;
}

export interface VersionSummary {
  id: string;
  projectId: string;
  name: string;
  schemaVersion: number;
  sourceRevision: number;
  createdAt: string;
}

export interface VersionDetail extends VersionSummary {
  scene: Scene;
}

export interface AssetSummary {
  id: string;
  projectId: string | null;
  kind: 'GLB' | 'IMAGE';
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ProjectRepository {
  readonly isRemote: boolean;
  listProjects(archived?: boolean): Promise<ProjectSummary[]>;
  getProject(id: string): Promise<ProjectDetail>;
  createProject(name: string, scene: Scene, thumbnailPng?: string): Promise<ProjectDetail>;
  patchProject(id: string, patch: { name?: string; archived?: boolean }): Promise<ProjectSummary>;
  deleteProject(id: string): Promise<void>;
  duplicateProject(id: string, name?: string): Promise<ProjectDetail>;
  saveScene(
    id: string,
    scene: Scene,
    baseRevision: number,
    thumbnailPng?: string,
  ): Promise<{ revision: number; updatedAt: string }>;
  getThumbnailUrl(summary: ProjectSummary): string | null;

  listVersions(projectId: string): Promise<VersionSummary[]>;
  createVersion(projectId: string, name: string): Promise<VersionSummary>;
  getVersion(projectId: string, versionId: string): Promise<VersionDetail>;
  deleteVersion(projectId: string, versionId: string): Promise<void>;
  restoreVersion(projectId: string, versionId: string): Promise<ProjectDetail>;
  duplicateVersion(projectId: string, versionId: string, name?: string): Promise<ProjectDetail>;

  uploadAsset(file: File, kind: 'GLB' | 'IMAGE', projectId?: string): Promise<AssetSummary>;
  listAssets(projectId?: string): Promise<AssetSummary[]>;
  getAssetBytes(assetId: string): Promise<ArrayBuffer>;
  deleteAsset(assetId: string): Promise<void>;
}

export class RemoteProjectRepository implements ProjectRepository {
  readonly isRemote = true;

  listProjects(archived = false): Promise<ProjectSummary[]> {
    return apiRequest<ProjectSummary[]>(`/api/projects?archived=${archived}`);
  }

  getProject(id: string): Promise<ProjectDetail> {
    return apiRequest<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`);
  }

  createProject(name: string, scene: Scene, thumbnailPng?: string): Promise<ProjectDetail> {
    return apiRequest<ProjectDetail>('/api/projects', {
      method: 'POST',
      json: { name, scene, thumbnailPng },
    });
  }

  patchProject(id: string, patch: { name?: string; archived?: boolean }): Promise<ProjectSummary> {
    return apiRequest<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      json: patch,
    });
  }

  deleteProject(id: string): Promise<void> {
    return apiRequest<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  duplicateProject(id: string, name?: string): Promise<ProjectDetail> {
    return apiRequest<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      json: name ? { name } : {},
    });
  }

  saveScene(
    id: string,
    scene: Scene,
    baseRevision: number,
    thumbnailPng?: string,
  ): Promise<{ revision: number; updatedAt: string }> {
    return apiRequest<{ revision: number; updatedAt: string }>(`/api/projects/${encodeURIComponent(id)}/scene`, {
      method: 'PUT',
      json: { scene, baseRevision, thumbnailPng },
    });
  }

  getThumbnailUrl(summary: ProjectSummary): string | null {
    if (!summary.hasThumbnail) return null;
    return `/api/projects/${encodeURIComponent(summary.id)}/thumbnail?v=${encodeURIComponent(summary.updatedAt)}`;
  }

  listVersions(projectId: string): Promise<VersionSummary[]> {
    return apiRequest<VersionSummary[]>(`/api/projects/${encodeURIComponent(projectId)}/versions`);
  }

  createVersion(projectId: string, name: string): Promise<VersionSummary> {
    return apiRequest<VersionSummary>(`/api/projects/${encodeURIComponent(projectId)}/versions`, {
      method: 'POST',
      json: { name },
    });
  }

  getVersion(projectId: string, versionId: string): Promise<VersionDetail> {
    return apiRequest<VersionDetail>(
      `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}`,
    );
  }

  deleteVersion(projectId: string, versionId: string): Promise<void> {
    return apiRequest<void>(
      `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}`,
      { method: 'DELETE' },
    );
  }

  restoreVersion(projectId: string, versionId: string): Promise<ProjectDetail> {
    return apiRequest<ProjectDetail>(
      `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: 'POST' },
    );
  }

  duplicateVersion(projectId: string, versionId: string, name?: string): Promise<ProjectDetail> {
    return apiRequest<ProjectDetail>(
      `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/duplicate`,
      { method: 'POST', json: name ? { name } : {} },
    );
  }

  async uploadAsset(file: File, kind: 'GLB' | 'IMAGE', projectId?: string): Promise<AssetSummary> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    if (projectId) fd.append('projectId', projectId);
    return apiRequest<AssetSummary>('/api/assets', { method: 'POST', body: fd });
  }

  listAssets(projectId?: string): Promise<AssetSummary[]> {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return apiRequest<AssetSummary[]>(`/api/assets${qs}`);
  }

  async getAssetBytes(assetId: string): Promise<ArrayBuffer> {
    const res = await fetch(`/api/assets/${encodeURIComponent(assetId)}`, { credentials: 'include' });
    if (!res.ok) throw new ApiClientError(res.status, 'Failed to download asset.');
    return res.arrayBuffer();
  }

  deleteAsset(assetId: string): Promise<void> {
    return apiRequest<void>(`/api/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' });
  }
}

// === Offline Local IndexedDB Repository ===

interface StoredLocalProject extends ProjectDetail {
  thumbnailPng?: string;
}

interface StoredLocalAsset extends AssetSummary {
  bytes: ArrayBuffer;
}

const LOCAL_DB_NAME = 'homestudio-local-repo';

async function openLocalDb(): Promise<IDBPDatabase> {
  return openDB(LOCAL_DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('versions')) {
        const vs = db.createObjectStore('versions', { keyPath: 'id' });
        vs.createIndex('projectId', 'projectId');
      }
      if (!db.objectStoreNames.contains('assets')) {
        db.createObjectStore('assets', { keyPath: 'id' });
      }
    },
  });
}

export class LocalProjectRepository implements ProjectRepository {
  readonly isRemote = false;

  async listProjects(archived = false): Promise<ProjectSummary[]> {
    const db = await openLocalDb();
    const all = (await db.getAll('projects')) as StoredLocalProject[];
    return all
      .filter((p) => p.archived === archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => ({
        id: p.id,
        name: p.name,
        archived: p.archived,
        revision: p.revision,
        floorCount: p.floorCount,
        hasThumbnail: Boolean(p.thumbnailPng),
        thumbnailDataUrl: p.thumbnailPng ? `data:image/png;base64,${p.thumbnailPng}` : undefined,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
  }

  async getProject(id: string): Promise<ProjectDetail> {
    const db = await openLocalDb();
    const p = (await db.get('projects', id)) as StoredLocalProject | undefined;
    if (!p) throw new ApiClientError(404, 'Local project not found.');
    return p;
  }

  async createProject(name: string, scene: Scene, thumbnailPng?: string): Promise<ProjectDetail> {
    const db = await openLocalDb();
    const id = newId();
    const now = new Date().toISOString();
    const normalized: Scene = { ...scene, id, name: name.trim() };
    const record: StoredLocalProject = {
      id,
      name: normalized.name,
      archived: false,
      revision: 1,
      schemaVersion: normalized.schemaVersion,
      floorCount: normalized.floors.length,
      hasThumbnail: Boolean(thumbnailPng),
      thumbnailPng,
      thumbnailDataUrl: thumbnailPng ? `data:image/png;base64,${thumbnailPng}` : undefined,
      scene: normalized,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('projects', record);
    return record;
  }

  async patchProject(id: string, patch: { name?: string; archived?: boolean }): Promise<ProjectSummary> {
    const db = await openLocalDb();
    const p = (await db.get('projects', id)) as StoredLocalProject | undefined;
    if (!p) throw new ApiClientError(404, 'Project not found.');
    if (patch.name !== undefined) {
      p.name = patch.name.trim();
      p.scene = { ...p.scene, name: p.name };
    }
    if (patch.archived !== undefined) p.archived = patch.archived;
    p.updatedAt = new Date().toISOString();
    await db.put('projects', p);
    return p;
  }

  async deleteProject(id: string): Promise<void> {
    const db = await openLocalDb();
    await db.delete('projects', id);
    const versions = (await db.getAllFromIndex('versions', 'projectId', id)) as VersionDetail[];
    for (const v of versions) {
      await db.delete('versions', v.id);
    }
  }

  async duplicateProject(id: string, name?: string): Promise<ProjectDetail> {
    const src = (await this.getProject(id)) as StoredLocalProject;
    return this.createProject(name ?? `${src.name} (Copy)`, structuredClone(src.scene), src.thumbnailPng);
  }

  async saveScene(
    id: string,
    scene: Scene,
    baseRevision: number,
    thumbnailPng?: string,
  ): Promise<{ revision: number; updatedAt: string }> {
    const db = await openLocalDb();
    const p = (await db.get('projects', id)) as StoredLocalProject | undefined;
    if (!p) throw new ApiClientError(404, 'Project not found.');
    if (p.revision !== baseRevision) {
      throw new ApiClientError(409, 'Revision conflict.', undefined, p.revision);
    }
    p.scene = structuredClone(scene);
    p.name = scene.name;
    p.floorCount = scene.floors.length;
    p.revision += 1;
    p.updatedAt = new Date().toISOString();
    if (thumbnailPng) {
      p.thumbnailPng = thumbnailPng;
      p.hasThumbnail = true;
      p.thumbnailDataUrl = `data:image/png;base64,${thumbnailPng}`;
    }
    await db.put('projects', p);
    return { revision: p.revision, updatedAt: p.updatedAt };
  }

  getThumbnailUrl(summary: ProjectSummary): string | null {
    return summary.thumbnailDataUrl ?? null;
  }

  async listVersions(projectId: string): Promise<VersionSummary[]> {
    const db = await openLocalDb();
    const all = (await db.getAllFromIndex('versions', 'projectId', projectId)) as VersionDetail[];
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createVersion(projectId: string, name: string): Promise<VersionSummary> {
    const db = await openLocalDb();
    const p = await this.getProject(projectId);
    const ver: VersionDetail = {
      id: newId(),
      projectId,
      name: name.trim(),
      schemaVersion: p.schemaVersion,
      sourceRevision: p.revision,
      scene: structuredClone(p.scene),
      createdAt: new Date().toISOString(),
    };
    await db.put('versions', ver);
    return ver;
  }

  async getVersion(projectId: string, versionId: string): Promise<VersionDetail> {
    const db = await openLocalDb();
    const v = (await db.get('versions', versionId)) as VersionDetail | undefined;
    if (!v || v.projectId !== projectId) throw new ApiClientError(404, 'Version not found.');
    return v;
  }

  async deleteVersion(projectId: string, versionId: string): Promise<void> {
    await this.getVersion(projectId, versionId);
    const db = await openLocalDb();
    await db.delete('versions', versionId);
  }

  async restoreVersion(projectId: string, versionId: string): Promise<ProjectDetail> {
    const db = await openLocalDb();
    const p = (await db.get('projects', projectId)) as StoredLocalProject | undefined;
    if (!p) throw new ApiClientError(404, 'Project not found.');
    const target = await this.getVersion(projectId, versionId);

    // Safety snapshot of current state before restoring
    await this.createVersion(projectId, `Before restore (${target.name})`);

    p.scene = structuredClone(target.scene);
    p.floorCount = p.scene.floors.length;
    p.revision += 1;
    p.updatedAt = new Date().toISOString();
    await db.put('projects', p);
    return p;
  }

  async duplicateVersion(projectId: string, versionId: string, name?: string): Promise<ProjectDetail> {
    const p = await this.getProject(projectId);
    const v = await this.getVersion(projectId, versionId);
    return this.createProject(name ?? `${p.name} — ${v.name}`, structuredClone(v.scene));
  }

  async uploadAsset(file: File, kind: 'GLB' | 'IMAGE', projectId?: string): Promise<AssetSummary> {
    const bytes = await file.arrayBuffer();
    // Local safety validation mirroring server checks
    if (kind === 'GLB') {
      const check = validateGlbBytes(bytes);
      if (!check.valid) throw new ApiClientError(422, check.error ?? 'Invalid GLB file.');
    } else {
      if (file.name.toLowerCase().endsWith('.svg')) throw new ApiClientError(422, 'SVG images are not allowed.');
      if (bytes.byteLength > 10 * 1024 * 1024) throw new ApiClientError(422, 'Image exceeds 10 MB limit.');
    }

    const db = await openLocalDb();
    const record: StoredLocalAsset = {
      id: newId(),
      projectId: projectId ?? null,
      kind,
      filename: file.name,
      contentType: file.type || (kind === 'GLB' ? 'model/gltf-binary' : 'image/png'),
      sizeBytes: bytes.byteLength,
      createdAt: new Date().toISOString(),
      bytes,
    };
    await db.put('assets', record);
    return record;
  }

  async listAssets(projectId?: string): Promise<AssetSummary[]> {
    const db = await openLocalDb();
    const all = (await db.getAll('assets')) as StoredLocalAsset[];
    return all.filter((a) => (!projectId ? true : a.projectId === projectId));
  }

  async getAssetBytes(assetId: string): Promise<ArrayBuffer> {
    const db = await openLocalDb();
    const a = (await db.get('assets', assetId)) as StoredLocalAsset | undefined;
    if (!a) throw new ApiClientError(404, 'Asset not found.');
    return a.bytes;
  }

  async deleteAsset(assetId: string): Promise<void> {
    const db = await openLocalDb();
    await db.delete('assets', assetId);
  }
}

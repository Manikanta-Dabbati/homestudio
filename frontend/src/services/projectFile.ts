import { validateSceneAll } from '../geometry/validate';
import { migrateScene, MigrationError } from '../scene/migrations';
import { SceneSchema } from '../scene/schema';
import type { Scene } from '../scene/types';

export interface ProjectFileAsset {
  id: string;
  kind: 'GLB' | 'IMAGE';
  filename: string;
  mime: string;
  dataBase64: string;
}

export interface HomeStudioProjectFile {
  format: 'homestudio-project';
  formatVersion: 1;
  exportedAt: string;
  scene: Scene;
  assets: ProjectFileAsset[];
}

export type ProjectImportResult =
  | { ok: true; scene: Scene; assets: ProjectFileAsset[] }
  | { ok: false; error: string; issues: Array<{ path: string; message: string }> };

export function serializeProjectFile(scene: Scene, assets: ProjectFileAsset[] = []): string {
  const payload: HomeStudioProjectFile = {
    format: 'homestudio-project',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    scene,
    assets,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function parseProjectFileText(rawText: string): ProjectImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'File is not valid JSON.',
      issues: [{ path: '<file>', message: 'JSON syntax error.' }],
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return {
      ok: false,
      error: 'Project file must contain a JSON object.',
      issues: [{ path: '<root>', message: 'Expected JSON object.' }],
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'homestudio-project') {
    return {
      ok: false,
      error: 'Unsupported file format. Expected a HomeStudio (.homestudio.json) project file.',
      issues: [{ path: 'format', message: `Expected "homestudio-project", got "${String(obj.format ?? '')}".` }],
    };
  }

  if (obj.formatVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported project file formatVersion ${String(obj.formatVersion)}.`,
      issues: [{ path: 'formatVersion', message: 'Only formatVersion 1 is supported.' }],
    };
  }

  let migrated: Scene;
  try {
    migrated = migrateScene(obj.scene);
  } catch (e) {
    const msg = e instanceof MigrationError ? e.message : 'Scene migration failed.';
    return {
      ok: false,
      error: msg,
      issues: [{ path: 'scene', message: msg }],
    };
  }

  const schemaCheck = SceneSchema.safeParse(migrated);
  if (!schemaCheck.success) {
    return {
      ok: false,
      error: 'Imported scene failed schema validation.',
      issues: schemaCheck.error.issues.map((i) => ({
        path: `scene.${i.path.join('.')}`,
        message: i.message,
      })),
    };
  }

  const integrityErr = validateSceneAll(migrated);
  if (integrityErr) {
    return {
      ok: false,
      error: `Imported scene failed integrity check: ${integrityErr}`,
      issues: [{ path: 'scene', message: integrityErr }],
    };
  }

  const rawAssets = Array.isArray(obj.assets) ? (obj.assets as ProjectFileAsset[]) : [];
  return { ok: true, scene: migrated, assets: rawAssets };
}

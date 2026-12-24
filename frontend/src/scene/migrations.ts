import { createBlankScene } from './defaults';
import { newId } from './ids';
import { createBuiltinMaterialMap } from './materials';
import { CURRENT_SCHEMA_VERSION, SceneSchema } from './schema';
import type { Scene } from './types';

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationError';
  }
}

interface LegacyV0Wall {
  id?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  height?: number | null;
}

interface LegacyV0Scene {
  schemaVersion: 0;
  id?: string;
  name?: string;
  units?: 'metric' | 'imperial';
  plotWidth?: number;
  plotDepth?: number;
  walls?: LegacyV0Wall[];
}

function migrateV0ToV1(raw: LegacyV0Scene): Scene {
  const base = createBlankScene({
    id: raw.id ?? newId(),
    name: raw.name ?? 'Migrated Project',
    units: raw.units ?? 'metric',
    plotWidth: raw.plotWidth ?? 20,
    plotDepth: raw.plotDepth ?? 24,
  });
  const floorId = base.floors[0].id;
  base.materials = createBuiltinMaterialMap();
  base.walls = (raw.walls ?? []).map((w) => ({
    id: w.id ?? newId(),
    floorId,
    start: { x: w.x1, y: w.y1 },
    end: { x: w.x2, y: w.y2 },
    thickness: w.thickness ?? 0.2,
    height: w.height ?? null,
    kind: 'building',
    leftMaterialId: 'mat-paint-white',
    rightMaterialId: 'mat-facade-stucco',
  }));
  return base;
}

const MIGRATIONS: Record<number, (data: unknown) => unknown> = {
  0: (data) => migrateV0ToV1(data as LegacyV0Scene),
};

export function migrateScene(raw: unknown): Scene {
  if (typeof raw !== 'object' || raw === null) {
    throw new MigrationError('Scene data must be a JSON object.');
  }

  const record = raw as Record<string, unknown>;
  const version = record.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new MigrationError('Scene data is missing an integer schemaVersion.');
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new MigrationError(
      `Unsupported scene schemaVersion ${version}; this version of HomeStudio supports up to schemaVersion ${CURRENT_SCHEMA_VERSION}.`,
    );
  }
  if (version < 0) {
    throw new MigrationError(`Invalid negative schemaVersion ${version}.`);
  }

  let current: unknown = raw;
  let v = version;
  while (v < CURRENT_SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) {
      throw new MigrationError(`No migration path from schemaVersion ${v} to ${v + 1}.`);
    }
    current = step(current);
    v += 1;
  }

  const parsed = SceneSchema.safeParse(current);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    throw new MigrationError(`Migrated scene failed validation: ${details}`);
  }
  return parsed.data;
}

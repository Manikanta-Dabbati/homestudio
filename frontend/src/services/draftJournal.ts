import { openDB, type IDBPDatabase } from 'idb';
import type { Scene } from '../scene/types';

export interface DraftJournalEntry {
  projectId: string;
  baseRevision: number;
  scene: Scene;
  savedAt: string;
}

const DB_NAME = 'homestudio-journal';
const STORE_NAME = 'drafts';

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'projectId' });
      }
    },
  });
}

export async function saveDraftJournal(entry: DraftJournalEntry): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.put(STORE_NAME, entry);
}

export async function loadDraftJournal(projectId: string): Promise<DraftJournalEntry | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await getDb();
  const entry = (await db.get(STORE_NAME, projectId)) as DraftJournalEntry | undefined;
  return entry ?? null;
}

export async function clearDraftJournal(projectId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.delete(STORE_NAME, projectId);
}

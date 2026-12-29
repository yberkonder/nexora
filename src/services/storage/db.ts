import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Stroke } from '../../features/stylus/engine/types';
import type { NotebookPageMeta } from '../../types/notebook';

export interface NexoraDbSchema extends DBSchema {
  pages: {
    key: string;
    value: NotebookPageMeta;
    indexes: { byNotebookId: string };
  };
  strokes: {
    key: string;
    value: Stroke;
    indexes: { byPageId: string };
  };
  settings: {
    key: string;
    value: { key: string; value: unknown; updatedAt: number };
  };
  // Future-ready stores for Phases 3–6 (kept empty until implemented)
  notebooks: {
    key: string;
    value: { id: string; title: string; updatedAt: number };
  };
  pdfs: {
    key: string;
    value: { id: string; title: string; updatedAt: number };
  };
  annotations: {
    key: string;
    value: { id: string; pdfId: string; updatedAt: number };
  };
  dictionary: {
    key: string;
    value: { id: string; term: string; updatedAt: number };
  };
}

const DB_NAME = 'nexora-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<NexoraDbSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<NexoraDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<NexoraDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pages')) {
          const pagesStore = db.createObjectStore('pages', { keyPath: 'id' });
          pagesStore.createIndex('byNotebookId', 'notebookId');
        }
        if (!db.objectStoreNames.contains('strokes')) {
          const strokesStore = db.createObjectStore('strokes', { keyPath: 'id' });
          strokesStore.createIndex('byPageId', 'pageId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('notebooks')) {
          db.createObjectStore('notebooks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pdfs')) {
          db.createObjectStore('pdfs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('annotations')) {
          db.createObjectStore('annotations', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('dictionary')) {
          db.createObjectStore('dictionary', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Resets cached database handle (primarily for isolated unit tests).
 */
export async function resetDbConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

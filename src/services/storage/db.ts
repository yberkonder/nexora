import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Stroke } from '../../features/stylus/engine/types';
import type { DictionaryEntry, TranslationCacheRecord } from '../../types/dictionary';
import type { DocumentTagRecord, KnowledgeLink } from '../../types/knowledge';
import type {
  NotebookFolder,
  NotebookPageMeta,
  NotebookRecord,
  PageElement,
} from '../../types/notebook';
import type { PdfPageAnnotation, PdfRecord } from '../../types/pdf';
import type { WorkspacePreset } from '../../types/workspace';

export type SearchIndexSection =
  | 'title'
  | 'pdf-text'
  | 'ocr'
  | 'notebook-text'
  | 'annotation'
  | 'metadata';

export interface SearchIndexEntry {
  id: string;
  docKey: string;
  docType: 'pdf' | 'notebook';
  docId: string;
  title: string;
  source: 'local' | 'google-drive';
  folderId?: string | null;
  tags: string[];
  section: SearchIndexSection;
  pageNumber: number;
  pageId?: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface NexoraDbSchema extends DBSchema {
  folders: {
    key: string;
    value: NotebookFolder;
    indexes: { byParentId: string };
  };
  notebooks: {
    key: string;
    value: NotebookRecord;
    indexes: { byFolderId: string };
  };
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
  pageElements: {
    key: string;
    value: PageElement;
    indexes: { byPageId: string };
  };
  pdfs: {
    key: string;
    value: PdfRecord;
  };
  annotations: {
    key: string;
    value: PdfPageAnnotation;
    indexes: { byPdfId: string };
  };
  dictionary: {
    key: string;
    value: DictionaryEntry;
    indexes: { byLanguage: string };
  };
  translationCache: {
    key: string;
    value: TranslationCacheRecord;
  };
  workspaces: {
    key: string;
    value: WorkspacePreset;
  };
  knowledgeLinks: {
    key: string;
    value: KnowledgeLink;
    indexes: { bySourceId: string; byTargetId: string };
  };
  docTags: {
    key: string;
    value: DocumentTagRecord;
  };
  searchIndex: {
    key: string;
    value: SearchIndexEntry;
    indexes: { byDocKey: string; byDocType: string };
  };
  settings: {
    key: string;
    value: { key: string; value: unknown; updatedAt: number };
  };
}

const DB_NAME = 'nexora-db';
const DB_VERSION = 4;

let dbPromise: Promise<IDBPDatabase<NexoraDbSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<NexoraDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<NexoraDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, transaction) {
        if (!db.objectStoreNames.contains('folders')) {
          const store = db.createObjectStore('folders', { keyPath: 'id' });
          store.createIndex('byParentId', 'parentId');
        }
        if (!db.objectStoreNames.contains('notebooks')) {
          const store = db.createObjectStore('notebooks', { keyPath: 'id' });
          store.createIndex('byFolderId', 'folderId');
        } else {
          const store = transaction.objectStore('notebooks');
          if (!store.indexNames.contains('byFolderId')) {
            store.createIndex('byFolderId', 'folderId');
          }
        }
        if (!db.objectStoreNames.contains('pages')) {
          const store = db.createObjectStore('pages', { keyPath: 'id' });
          store.createIndex('byNotebookId', 'notebookId');
        }
        if (!db.objectStoreNames.contains('strokes')) {
          const store = db.createObjectStore('strokes', { keyPath: 'id' });
          store.createIndex('byPageId', 'pageId');
        }
        if (!db.objectStoreNames.contains('pageElements')) {
          const store = db.createObjectStore('pageElements', { keyPath: 'id' });
          store.createIndex('byPageId', 'pageId');
        }
        if (!db.objectStoreNames.contains('pdfs')) {
          db.createObjectStore('pdfs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('annotations')) {
          const store = db.createObjectStore('annotations', { keyPath: 'id' });
          store.createIndex('byPdfId', 'pdfId');
        } else {
          const store = transaction.objectStore('annotations');
          if (!store.indexNames.contains('byPdfId')) {
            store.createIndex('byPdfId', 'pdfId');
          }
        }
        if (!db.objectStoreNames.contains('dictionary')) {
          const store = db.createObjectStore('dictionary', { keyPath: 'id' });
          store.createIndex('byLanguage', 'language');
        } else {
          const store = transaction.objectStore('dictionary');
          if (!store.indexNames.contains('byLanguage')) {
            store.createIndex('byLanguage', 'language');
          }
        }
        if (!db.objectStoreNames.contains('translationCache')) {
          db.createObjectStore('translationCache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('workspaces')) {
          db.createObjectStore('workspaces', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('knowledgeLinks')) {
          const store = db.createObjectStore('knowledgeLinks', { keyPath: 'id' });
          store.createIndex('bySourceId', 'sourceId');
          store.createIndex('byTargetId', 'targetId');
        }
        if (!db.objectStoreNames.contains('docTags')) {
          db.createObjectStore('docTags', { keyPath: 'docKey' });
        }
        if (!db.objectStoreNames.contains('searchIndex')) {
          const store = db.createObjectStore('searchIndex', { keyPath: 'id' });
          store.createIndex('byDocKey', 'docKey');
          store.createIndex('byDocType', 'docType');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function resetDbConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

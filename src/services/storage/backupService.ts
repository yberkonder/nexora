import type { Stroke } from '../../features/stylus/engine/types';
import type { DictionaryEntry } from '../../types/dictionary';
import {
  DEFAULT_PAGE_ID,
  type NotebookFolder,
  type NotebookPageMeta,
  type NotebookRecord,
  type PageElement,
} from '../../types/notebook';
import type { PdfPageAnnotation } from '../../types/pdf';
import { getDb } from './db';
import { loadUserSettings, saveUserSettings, type UserSettings } from './settingsRepository';
import { getAllStrokes, savePageStrokes } from './strokeRepository';

export interface NexoraBackupPayload {
  app: 'NEXORA';
  version: 2;
  exportedAt: string;
  settings: UserSettings;
  folders: NotebookFolder[];
  notebooks: NotebookRecord[];
  pages: NotebookPageMeta[];
  strokes: Stroke[];
  pageElements: PageElement[];
  annotations: PdfPageAnnotation[];
  dictionary: DictionaryEntry[];
}

export async function exportWorkspaceBackup(): Promise<NexoraBackupPayload> {
  const db = await getDb();
  const [settings, strokes, folders, notebooks, pages, pageElements, annotations, dictionary] =
    await Promise.all([
      loadUserSettings(),
      getAllStrokes(),
      db.getAll('folders'),
      db.getAll('notebooks'),
      db.getAll('pages'),
      db.getAll('pageElements'),
      db.getAll('annotations'),
      db.getAll('dictionary'),
    ]);

  return {
    app: 'NEXORA',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    folders,
    notebooks,
    pages,
    strokes,
    pageElements,
    annotations,
    dictionary,
  };
}

export function triggerBackupDownload(payload: NexoraBackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `nexora-backup-${dateStamp}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function importWorkspaceBackup(
  rawJson: string
): Promise<{ strokeCount: number; dictionaryCount: number; notebookCount: number }> {
  const parsed = JSON.parse(rawJson) as Partial<NexoraBackupPayload>;

  if (parsed.app !== 'NEXORA' || !Array.isArray(parsed.strokes)) {
    throw new Error('Geçersiz NEXORA yedek dosyası formatı.');
  }

  const db = await getDb();

  const byPage = new Map<string, Stroke[]>();
  for (const stroke of parsed.strokes) {
    if (!stroke || typeof stroke.id !== 'string' || !Array.isArray(stroke.points)) continue;
    const pageId = stroke.pageId || DEFAULT_PAGE_ID;
    const list = byPage.get(pageId) ?? [];
    list.push({ ...stroke, pageId });
    byPage.set(pageId, list);
  }
  for (const [pageId, pageStrokes] of byPage.entries()) {
    await savePageStrokes(pageId, pageStrokes);
  }

  if (Array.isArray(parsed.folders)) {
    const tx = db.transaction('folders', 'readwrite');
    for (const f of parsed.folders) await tx.store.put(f);
    await tx.done;
  }
  if (Array.isArray(parsed.notebooks)) {
    const tx = db.transaction('notebooks', 'readwrite');
    for (const nb of parsed.notebooks) await tx.store.put(nb);
    await tx.done;
  }
  if (Array.isArray(parsed.pages)) {
    const tx = db.transaction('pages', 'readwrite');
    for (const p of parsed.pages) await tx.store.put(p);
    await tx.done;
  }
  if (Array.isArray(parsed.pageElements)) {
    const tx = db.transaction('pageElements', 'readwrite');
    for (const el of parsed.pageElements) await tx.store.put(el);
    await tx.done;
  }
  if (Array.isArray(parsed.annotations)) {
    const tx = db.transaction('annotations', 'readwrite');
    for (const ann of parsed.annotations) await tx.store.put(ann);
    await tx.done;
  }
  if (Array.isArray(parsed.dictionary)) {
    const tx = db.transaction('dictionary', 'readwrite');
    for (const w of parsed.dictionary) await tx.store.put(w);
    await tx.done;
  }
  if (parsed.settings) {
    await saveUserSettings(parsed.settings);
  }

  return {
    strokeCount: parsed.strokes.length,
    dictionaryCount: parsed.dictionary?.length ?? 0,
    notebookCount: parsed.notebooks?.length ?? 0,
  };
}

export async function clearAllLocalStrokes(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('strokes', 'readwrite');
  await tx.store.clear();
  await tx.done;
}

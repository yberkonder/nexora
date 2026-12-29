import type { Stroke } from '../../features/stylus/engine/types';
import { DEFAULT_PAGE_ID } from '../../types/notebook';
import { getDb } from './db';
import { loadUserSettings, saveUserSettings, type UserSettings } from './settingsRepository';
import { getAllStrokes, savePageStrokes } from './strokeRepository';

export interface NexoraBackupPayload {
  app: 'NEXORA';
  version: 1;
  exportedAt: string;
  settings: UserSettings;
  strokes: Stroke[];
}

export async function exportWorkspaceBackup(): Promise<NexoraBackupPayload> {
  const [settings, strokes] = await Promise.all([loadUserSettings(), getAllStrokes()]);
  return {
    app: 'NEXORA',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    strokes,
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

export async function importWorkspaceBackup(rawJson: string): Promise<{ strokeCount: number }> {
  const parsed = JSON.parse(rawJson) as Partial<NexoraBackupPayload>;

  if (parsed.app !== 'NEXORA' || !Array.isArray(parsed.strokes)) {
    throw new Error('Geçersiz NEXORA yedek dosyası formatı.');
  }

  const byPage = new Map<string, Stroke[]>();
  for (const stroke of parsed.strokes) {
    if (!stroke || typeof stroke.id !== 'string' || !Array.isArray(stroke.points)) {
      continue;
    }
    const pageId = stroke.pageId || DEFAULT_PAGE_ID;
    const list = byPage.get(pageId) ?? [];
    list.push({ ...stroke, pageId });
    byPage.set(pageId, list);
  }

  for (const [pageId, pageStrokes] of byPage.entries()) {
    await savePageStrokes(pageId, pageStrokes);
  }

  if (parsed.settings) {
    await saveUserSettings(parsed.settings);
  }

  return { strokeCount: parsed.strokes.length };
}

export async function clearAllLocalStrokes(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('strokes', 'readwrite');
  await tx.store.clear();
  await tx.done;
}

import type { Stroke } from '../../features/stylus/engine/types';
import { getDb } from './db';

export async function loadPageStrokes(pageId: string): Promise<Stroke[]> {
  const db = await getDb();
  const strokes = await db.getAllFromIndex('strokes', 'byPageId', pageId);
  return strokes.sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Atomically replaces all stored strokes for a given page inside a single transaction.
 */
export async function savePageStrokes(pageId: string, strokes: Stroke[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('strokes', 'readwrite');
  const index = tx.store.index('byPageId');

  const existingKeys = await index.getAllKeys(pageId);
  for (const key of existingKeys) {
    await tx.store.delete(key);
  }

  for (const stroke of strokes) {
    await tx.store.put(stroke.pageId === pageId ? stroke : { ...stroke, pageId });
  }

  await tx.done;
}

export async function clearPageStrokes(pageId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('strokes', 'readwrite');
  const index = tx.store.index('byPageId');
  const keys = await index.getAllKeys(pageId);
  for (const key of keys) {
    await tx.store.delete(key);
  }
  await tx.done;
}

export async function getAllStrokes(): Promise<Stroke[]> {
  const db = await getDb();
  const strokes = await db.getAll('strokes');
  return strokes.sort((a, b) => a.createdAt - b.createdAt);
}

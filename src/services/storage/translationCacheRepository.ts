import type { TranslationResult } from '../../types/dictionary';
import { getDb } from './db';

export function buildTranslationCacheKey(
  text: string,
  sourceLang: string,
  targetLang: string,
  context?: string
): string {
  const norm = text.trim().toLowerCase();
  const ctx = (context ?? '').trim().toLowerCase().slice(0, 60);
  return `${sourceLang}:${targetLang}:${norm}::${ctx}`;
}

export async function getCachedTranslation(key: string): Promise<TranslationResult | null> {
  try {
    const db = await getDb();
    const record = await db.get('translationCache', key);
    return record?.result ?? null;
  } catch {
    return null;
  }
}

export async function setCachedTranslation(key: string, result: TranslationResult): Promise<void> {
  try {
    const db = await getDb();
    await db.put('translationCache', {
      key,
      result,
      cachedAt: Date.now(),
    });
  } catch {
    // Cache writes are best-effort
  }
}

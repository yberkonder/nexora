import type { CefrLevel, DictionaryEntry, SupportedLanguage, WordStatus } from '../../types/dictionary';
import { createId } from '../../utils/id';
import { getDb } from './db';

export interface DictionaryFilter {
  search?: string;
  language?: SupportedLanguage | 'all';
  cefrLevel?: CefrLevel | 'all';
  partOfSpeech?: string;
  category?: string;
  status?: WordStatus | 'all';
  favoritesOnly?: boolean;
}

export async function listDictionaryEntries(): Promise<DictionaryEntry[]> {
  const db = await getDb();
  const list = await db.getAll('dictionary');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function upsertDictionaryEntry(
  input: Omit<DictionaryEntry, 'id' | 'createdAt' | 'updatedAt' | 'easeFactor' | 'intervalDays' | 'repetitions' | 'nextReviewAt' | 'status'> &
    Partial<Pick<DictionaryEntry, 'id' | 'createdAt' | 'updatedAt' | 'easeFactor' | 'intervalDays' | 'repetitions' | 'nextReviewAt' | 'status'>>
): Promise<DictionaryEntry> {
  const db = await getDb();
  const now = Date.now();
  const entry: DictionaryEntry = {
    id: input.id ?? createId('wrd'),
    term: input.term.trim(),
    translation: input.translation.trim(),
    language: input.language,
    partOfSpeech: input.partOfSpeech || 'Bilinmiyor',
    article: input.article,
    plural: input.plural,
    conjugation: input.conjugation,
    cefrLevel: input.cefrLevel || 'A1',
    exampleSentence: input.exampleSentence || '',
    exampleTranslation: input.exampleTranslation || '',
    category: input.category || 'Genel',
    isFavorite: Boolean(input.isFavorite),
    status: input.status ?? 'new',
    easeFactor: input.easeFactor ?? 2.5,
    intervalDays: input.intervalDays ?? 0,
    repetitions: input.repetitions ?? 0,
    nextReviewAt: input.nextReviewAt ?? now,
    createdAt: input.createdAt ?? now,
    updatedAt: now,
  };
  await db.put('dictionary', entry);
  return entry;
}

export async function deleteDictionaryEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('dictionary', id);
}

export function filterDictionaryEntries(
  entries: DictionaryEntry[],
  filter: DictionaryFilter
): DictionaryEntry[] {
  const query = (filter.search ?? '').trim().toLowerCase();
  return entries.filter((item) => {
    if (filter.favoritesOnly && !item.isFavorite) return false;
    if (filter.language && filter.language !== 'all' && item.language !== filter.language) return false;
    if (filter.cefrLevel && filter.cefrLevel !== 'all' && item.cefrLevel !== filter.cefrLevel) return false;
    if (filter.partOfSpeech && filter.partOfSpeech !== 'all' && item.partOfSpeech !== filter.partOfSpeech) return false;
    if (filter.category && filter.category !== 'all' && item.category !== filter.category) return false;
    if (filter.status && filter.status !== 'all' && item.status !== filter.status) return false;
    if (query) {
      const haystack = `${item.term} ${item.translation} ${item.exampleSentence} ${item.category} ${item.article ?? ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from '../db';
import {
  deleteDictionaryEntry,
  filterDictionaryEntries,
  listDictionaryEntries,
  upsertDictionaryEntry,
} from '../dictionaryRepository';

describe('dictionaryRepository (IndexedDB v2)', () => {
  beforeEach(async () => {
    await resetDbConnection();
  });

  it('creates, filters, and deletes dictionary entries', async () => {
    const a = await upsertDictionaryEntry({
      term: 'Vertrag',
      article: 'der',
      translation: 'sözleşme',
      language: 'de',
      partOfSpeech: 'İsim',
      cefrLevel: 'B1',
      exampleSentence: 'Ich unterschreibe den Vertrag.',
      exampleTranslation: 'Sözleşmeyi imzalıyorum.',
      category: 'İş',
      isFavorite: true,
    });

    const b = await upsertDictionaryEntry({
      term: 'apple',
      translation: 'elma',
      language: 'en',
      partOfSpeech: 'İsim',
      cefrLevel: 'A1',
      exampleSentence: '',
      exampleTranslation: '',
      category: 'Günlük',
      isFavorite: false,
    });

    const all = await listDictionaryEntries();
    expect(all.length).toBeGreaterThanOrEqual(2);

    const onlyB1 = filterDictionaryEntries(all, { cefrLevel: 'B1' });
    expect(onlyB1.map((w) => w.id)).toContain(a.id);
    expect(onlyB1.map((w) => w.id)).not.toContain(b.id);

    const favSearch = filterDictionaryEntries(all, { favoritesOnly: true, search: 'sözleş' });
    expect(favSearch.map((w) => w.id)).toContain(a.id);

    await deleteDictionaryEntry(a.id);
    await deleteDictionaryEntry(b.id);
  });
});

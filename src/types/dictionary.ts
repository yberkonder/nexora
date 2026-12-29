export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type WordStatus = 'new' | 'review' | 'mastered';
export type SupportedLanguage = 'de' | 'en' | 'other';

export interface DictionaryEntry {
  id: string;
  term: string;
  translation: string;
  language: SupportedLanguage;
  partOfSpeech: string;
  article?: string;
  plural?: string;
  conjugation?: string;
  cefrLevel: CefrLevel;
  exampleSentence: string;
  exampleTranslation: string;
  category: string;
  isFavorite: boolean;
  status: WordStatus;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface TranslationResult {
  sourceText: string;
  translation: string;
  sourceLang: string;
  targetLang: string;
  partOfSpeech: string;
  article?: string;
  plural?: string;
  conjugation?: string;
  cefrLevel?: CefrLevel;
  exampleSentence?: string;
  exampleTranslation?: string;
  source: 'cache' | 'ai-proxy' | 'translate-proxy' | 'dictionary-api';
  cachedAt: number;
}

export interface TranslationCacheRecord {
  key: string;
  result: TranslationResult;
  cachedAt: number;
}

import type { DictionaryEntry, WordStatus } from '../../types/dictionary';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pure SM-2 Spaced Repetition scheduler.
 * quality: 0 (tamamen unuttum) .. 5 (çok kolay hatırladım)
 */
export function applySm2Review(entry: DictionaryEntry, quality: number, now = Date.now()): DictionaryEntry {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let { easeFactor, intervalDays, repetitions } = entry;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(1.3, Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));

  let status: WordStatus = 'review';
  if (repetitions >= 3 && intervalDays >= 14) status = 'mastered';
  else if (repetitions === 0 && q < 3) status = 'new';

  return {
    ...entry,
    easeFactor,
    intervalDays,
    repetitions,
    status,
    nextReviewAt: now + intervalDays * DAY_MS,
    updatedAt: now,
  };
}

export function getDueWords(entries: DictionaryEntry[], now = Date.now()): DictionaryEntry[] {
  return entries.filter((e) => e.nextReviewAt <= now).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
}

export interface QuizQuestion {
  entry: DictionaryEntry;
  options: string[];
  correctAnswer: string;
}

export function buildMultipleChoiceQuiz(
  entries: DictionaryEntry[],
  limit = 10
): QuizQuestion[] {
  if (entries.length === 0) return [];
  const shuffled = [...entries].sort(() => Math.random() - 0.5).slice(0, limit);
  const allTranslations = Array.from(new Set(entries.map((e) => e.translation)));

  return shuffled.map((entry) => {
    const distractors = allTranslations
      .filter((t) => t !== entry.translation)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [entry.translation, ...distractors].sort(() => Math.random() - 0.5);
    return {
      entry,
      options,
      correctAnswer: entry.translation,
    };
  });
}

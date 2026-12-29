import { describe, expect, it } from 'vitest';
import type { DictionaryEntry } from '../../../types/dictionary';
import { applySm2Review, buildMultipleChoiceQuiz, getDueWords } from '../spacedRepetition';

function makeWord(id: string, overrides: Partial<DictionaryEntry> = {}): DictionaryEntry {
  return {
    id,
    term: `Wort_${id}`,
    translation: `Anlam_${id}`,
    language: 'de',
    partOfSpeech: 'İsim',
    cefrLevel: 'A1',
    exampleSentence: '',
    exampleTranslation: '',
    category: 'Genel',
    isFavorite: false,
    status: 'new',
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    nextReviewAt: 1000,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('SM-2 spaced repetition & quiz', () => {
  it('advances repetitions and promotes word to mastered after steady recall', () => {
    const now = 1_700_000_000_000;
    let word = makeWord('1');
    word = applySm2Review(word, 5, now);
    expect(word.repetitions).toBe(1);
    expect(word.intervalDays).toBe(1);
    expect(word.status).toBe('review');

    word = applySm2Review(word, 5, now);
    expect(word.repetitions).toBe(2);
    expect(word.intervalDays).toBe(6);

    word = applySm2Review(word, 5, now);
    expect(word.repetitions).toBe(3);
    expect(word.intervalDays).toBeGreaterThanOrEqual(14);
    expect(word.status).toBe('mastered');
  });

  it('resets progress on failed recall', () => {
    let word = makeWord('2', { repetitions: 4, intervalDays: 20, status: 'mastered' });
    word = applySm2Review(word, 1, 5000);
    expect(word.repetitions).toBe(0);
    expect(word.intervalDays).toBe(1);
    expect(word.status).toBe('new');
  });

  it('identifies due words and builds multiple-choice quiz questions', () => {
    const w1 = makeWord('1', { nextReviewAt: 100 });
    const w2 = makeWord('2', { nextReviewAt: 5000 });
    const w3 = makeWord('3', { nextReviewAt: 200 });
    const w4 = makeWord('4', { nextReviewAt: 300 });

    const due = getDueWords([w1, w2, w3, w4], 1000);
    expect(due.map((w) => w.id)).toEqual(['1', '3', '4']);

    const quiz = buildMultipleChoiceQuiz([w1, w2, w3, w4], 3);
    expect(quiz).toHaveLength(3);
    for (const q of quiz) {
      expect(q.options).toContain(q.correctAnswer);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
    }
  });
});

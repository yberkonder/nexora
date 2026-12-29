import { describe, expect, it } from 'vitest';
import { buildStudyPrompt, parseExtractedVocab } from '../aiService';

describe('aiService helpers', () => {
  it('builds structured prompts for study actions', () => {
    const prompt = buildStudyPrompt('summarize', 'Der Vertrag gilt ab morgen.', 'Hukuk dersi');
    expect(prompt).toContain('özet');
    expect(prompt).toContain('Der Vertrag gilt ab morgen.');
    expect(prompt).toContain('Hukuk dersi');
  });

  it('parses extracted German vocabulary lines cleanly', () => {
    const raw = [
      '- `der Vertrag — sözleşme [B1]`',
      '2. die Entscheidung — karar [B2]',
      'verstehen – anlamak [A2]',
    ].join('\n');

    const items = parseExtractedVocab(raw);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ term: 'Vertrag', article: 'der', translation: 'sözleşme', cefrLevel: 'B1' });
    expect(items[1]).toMatchObject({ term: 'Entscheidung', article: 'die', translation: 'karar', cefrLevel: 'B2' });
    expect(items[2]).toMatchObject({ term: 'verstehen', article: undefined, translation: 'anlamak', cefrLevel: 'A2' });
  });
});

import { describe, expect, it } from 'vitest';
import { buildGroundedDocumentPrompt } from '../documentAssistant';

describe('documentAssistant citation-grounded prompts', () => {
  it('enforces mandatory source citations and includes multi-PDF chunks', () => {
    const prompt = buildGroundedDocumentPrompt(
      'compare-pdfs',
      [
        {
          docId: 'p1',
          docTitle: 'CNC_A.pdf',
          docType: 'pdf',
          pageNumber: 4,
          text: 'Kesme hızı 220 m/dk olarak belirtilmiştir.',
        },
        {
          docId: 'p2',
          docTitle: 'CNC_B.pdf',
          docType: 'pdf',
          pageNumber: 9,
          text: 'Kesme hızı 180 m/dk önerilmektedir.',
        },
      ],
      'Hangisi daha yüksek hız öneriyor?'
    );

    expect(prompt).toContain('ZORUNLU KAYNAK KURALI');
    expect(prompt).toContain('[Kaynak: <Belge Adı>, s.<Sayfa>]');
    expect(prompt).toContain('CNC_A.pdf');
    expect(prompt).toContain('Sayfa: 4');
    expect(prompt).toContain('CNC_B.pdf');
    expect(prompt).toContain('Sayfa: 9');
    expect(prompt).toContain('Hangisi daha yüksek hız öneriyor?');
  });
});

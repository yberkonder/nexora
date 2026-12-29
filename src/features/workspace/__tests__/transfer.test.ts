import { describe, expect, it } from 'vitest';
import {
  createElementFromTransfer,
  parseTransferPayload,
  serializeTransferPayload,
} from '../transfer';

describe('workspace cross-document transfer helpers', () => {
  const sourceRef = {
    sourceType: 'pdf' as const,
    sourceId: 'pdf_cnc_1',
    sourceTitle: 'CNC_Torna_Klavuzu.pdf',
    sourcePage: 14,
    driveFileId: 'drive_abc123',
    copiedAt: 1_700_000_000_000,
  };

  it('round-trips serialized transfer payloads safely', () => {
    const raw = serializeTransferPayload({
      kind: 'text',
      text: 'Kesme hızı Vc = 220 m/dk',
      sourceRef,
    });
    const parsed = parseTransferPayload(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.sourceRef.driveFileId).toBe('drive_abc123');
    expect(parseTransferPayload('{invalid')).toBeNull();
  });

  it('creates text, image, table, and formula PageElements with preserved sourceRef', () => {
    const textEl = createElementFromTransfer(
      { kind: 'text', text: 'Önemli tolerans', sourceRef },
      'page_1',
      40,
      80
    );
    expect(textEl.type).toBe('text');
    expect(textEl.sourceRef?.sourcePage).toBe(14);

    const tableEl = createElementFromTransfer(
      { kind: 'table', rows: [['D', 'n'], ['50', '1400']], sourceRef },
      'page_1'
    );
    expect(tableEl.type).toBe('table');
    if (tableEl.type === 'table') {
      expect(tableEl.rows).toHaveLength(2);
    }

    const formulaEl = createElementFromTransfer(
      { kind: 'formula', expression: 'Vc = pi*D*n/1000', note: 'Torna', unit: 'm/dk', sourceRef },
      'page_1'
    );
    expect(formulaEl.type).toBe('formula');
    expect(formulaEl.sourceRef?.sourceTitle).toBe('CNC_Torna_Klavuzu.pdf');

    const imgEl = createElementFromTransfer(
      { kind: 'image', dataUrl: 'data:image/jpeg;base64,abc', sourceRef },
      'page_1'
    );
    expect(imgEl.type).toBe('image');
  });
});

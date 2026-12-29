import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  applyBatchPdfTransform,
  buildResultsZip,
  formatBatchFileName,
} from '../batchEngine';
import type { BatchOptions } from '../types';

const DEFAULT_OPTS: BatchOptions = {
  renamePattern: '{name}_out_{n}',
  rotateDegrees: 90,
  pagesSpec: '2',
  watermarkText: 'NEXORA TASLAK',
  headerText: 'Teknik Dokuman',
  footerText: 'Sayfa Alt',
  metaTitle: 'CNC Rapor',
  metaAuthor: 'NEXORA',
  metaSubject: 'Torna',
  saveToLibrary: false,
};

async function createSamplePdf(pages: number): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) {
    doc.addPage([400, 600]);
  }
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('batchEngine', () => {
  it('formats batch filenames using placeholders cleanly', () => {
    expect(formatBatchFileName('dokuman.pdf', '{name}_v{n}', 3)).toBe('dokuman_v03.pdf');
    expect(formatBatchFileName('dokuman.pdf', '{name}_img', 1, '.zip')).toBe('dokuman_img.zip');
  });

  it('applies rotate, delete-pages, reverse, watermark, page-numbers, header-footer, and metadata', async () => {
    const src = await createSamplePdf(3);

    const rot = await applyBatchPdfTransform(src, 'rotate', DEFAULT_OPTS);
    expect(rot.pageCount).toBe(3);

    const del = await applyBatchPdfTransform(src, 'delete-pages', DEFAULT_OPTS);
    expect(del.pageCount).toBe(2);

    const rev = await applyBatchPdfTransform(src, 'reverse-pages', DEFAULT_OPTS);
    expect(rev.pageCount).toBe(3);

    const wm = await applyBatchPdfTransform(src, 'watermark', DEFAULT_OPTS);
    expect(wm.bytes.byteLength).toBeGreaterThan(0);

    const pn = await applyBatchPdfTransform(src, 'page-numbers', DEFAULT_OPTS);
    expect(pn.pageCount).toBe(3);

    const hf = await applyBatchPdfTransform(src, 'header-footer', DEFAULT_OPTS);
    expect(hf.pageCount).toBe(3);

    const meta = await applyBatchPdfTransform(src, 'metadata', DEFAULT_OPTS);
    const loaded = await PDFDocument.load(meta.bytes);
    expect(loaded.getTitle()).toBe('CNC Rapor');
    expect(loaded.getAuthor()).toBe('NEXORA');
  });

  it('packages successful batch outputs into a ZIP archive', async () => {
    const zipBytes = await buildResultsZip([
      {
        id: '1',
        name: 'a.pdf',
        mimeType: 'application/pdf',
        size: 10,
        source: 'local',
        status: 'done',
        progress: 100,
        resultName: 'a_out.pdf',
        resultBytes: new Uint8Array([1, 2, 3]),
      },
      {
        id: '2',
        name: 'b.pdf',
        mimeType: 'application/pdf',
        size: 10,
        source: 'local',
        status: 'failed',
        progress: 100,
        error: 'Bozuk PDF',
      },
    ]);
    expect(zipBytes.byteLength).toBeGreaterThan(50);
  });
});

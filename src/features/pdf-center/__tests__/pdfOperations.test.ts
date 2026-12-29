import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  compressPdfBuffer,
  extractPdfFormFields,
  mergePdfBuffers,
  parsePageRanges,
  splitPdfBuffer,
} from '../pdfOperations';

async function createTestPdf(pageCount: number, withFormField = false): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([400, 600]);
    if (withFormField && i === 0) {
      const form = doc.getForm();
      const field = form.createTextField('ad_soyad');
      field.setText('NEXORA');
      field.addToPage(page, { x: 40, y: 500, width: 160, height: 24 });
    }
  }
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('pdfOperations (pdf-lib)', () => {
  it('parses human page range expressions safely', () => {
    expect(parsePageRanges('1-3, 5, 2, 99', 6)).toEqual([1, 2, 3, 5]);
    expect(parsePageRanges('4-2', 5)).toEqual([2, 3, 4]);
    expect(parsePageRanges('', 5)).toEqual([]);
  });

  it('merges, splits, and compresses PDF buffers without corrupting page counts', async () => {
    const a = await createTestPdf(2);
    const b = await createTestPdf(3);

    const mergedBytes = await mergePdfBuffers([a, b]);
    const mergedDoc = await PDFDocument.load(mergedBytes);
    expect(mergedDoc.getPageCount()).toBe(5);

    const mergedBuf = mergedBytes.buffer.slice(
      mergedBytes.byteOffset,
      mergedBytes.byteOffset + mergedBytes.byteLength
    ) as ArrayBuffer;
    const splitBytes = await splitPdfBuffer(mergedBuf, [1, 3, 5]);
    const splitDoc = await PDFDocument.load(splitBytes);
    expect(splitDoc.getPageCount()).toBe(3);

    const compressed = await compressPdfBuffer(mergedBuf);
    expect(compressed.compressedSize).toBeGreaterThan(0);
    const compDoc = await PDFDocument.load(compressed.bytes);
    expect(compDoc.getPageCount()).toBe(5);
  });

  it('extracts interactive AcroForm fields accurately', async () => {
    const withForm = await createTestPdf(1, true);
    const fields = await extractPdfFormFields(withForm);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ name: 'ad_soyad', kind: 'text', value: 'NEXORA' });
  });
});

import { loadPdfDocument } from '../pdfLoader';

export type OptimizePreset = 'high' | 'balanced' | 'compact';

export interface PdfValidationReport {
  valid: boolean;
  pageCount: number;
  encrypted: boolean;
  sizeBytes: number;
  firstPageSize?: { width: number; height: number };
  message: string;
}

export async function validatePdfStructure(buffer: ArrayBuffer): Promise<PdfValidationReport> {
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buffer.slice(0), { ignoreEncryption: true });
    const isEncrypted = doc.isEncrypted;
    const count = doc.getPageCount();
    const first = count > 0 ? doc.getPage(0).getSize() : undefined;
    return {
      valid: !isEncrypted && count > 0,
      pageCount: count,
      encrypted: isEncrypted,
      sizeBytes: buffer.byteLength,
      firstPageSize: first,
      message: isEncrypted
        ? 'PDF parolayla korunuyor; düzenleme için önce parola kaldırılmalıdır.'
        : `Yapı geçerli: ${count} sayfa, ${(buffer.byteLength / 1024).toFixed(1)} KB.`,
    };
  } catch (err) {
    return {
      valid: false,
      pageCount: 0,
      encrypted: false,
      sizeBytes: buffer.byteLength,
      message: err instanceof Error ? `Bozuk PDF yapısı: ${err.message}` : 'PDF yapısı doğrulanamadı.',
    };
  }
}

export async function optimizePdfBuffer(
  buffer: ArrayBuffer,
  preset: OptimizePreset
): Promise<{ bytes: Uint8Array; originalSize: number; optimizedSize: number; savedPercent: number }> {
  const { PDFDocument } = await import('pdf-lib');

  // 'high' keeps 100% vector quality and repacks object streams cleanly
  if (preset === 'high' || typeof document === 'undefined') {
    const doc = await PDFDocument.load(buffer.slice(0));
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const saved = Math.max(0, Math.round((1 - bytes.byteLength / Math.max(1, buffer.byteLength)) * 100));
    return { bytes, originalSize: buffer.byteLength, optimizedSize: bytes.byteLength, savedPercent: saved };
  }

  // 'balanced' / 'compact': re-encodes pages as controlled-DPI JPEGs (great for heavy scanned PDFs)
  const scale = preset === 'balanced' ? 1.5 : 1.05;
  const quality = preset === 'balanced' ? 0.78 : 0.56;
  const jsDoc = await loadPdfDocument(buffer);
  const outDoc = await PDFDocument.create();

  for (let p = 1; p <= jsDoc.numPages; p += 1) {
    const jsPage = await jsDoc.getPage(p);
    const baseVp = jsPage.getViewport({ scale: 1 });
    const vp = jsPage.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await jsPage.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const jpgBytes = await fetch(canvas.toDataURL('image/jpeg', quality)).then((r) => r.arrayBuffer());
    const jpg = await outDoc.embedJpg(jpgBytes);
    const page = outDoc.addPage([baseVp.width, baseVp.height]);
    page.drawImage(jpg, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  const saved = Math.round((1 - outBytes.byteLength / Math.max(1, buffer.byteLength)) * 100);
  return {
    bytes: outBytes,
    originalSize: buffer.byteLength,
    optimizedSize: outBytes.byteLength,
    savedPercent: saved,
  };
}

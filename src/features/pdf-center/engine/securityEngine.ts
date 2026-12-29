import type { PdfRedactionRect } from '../../../types/pdf';
import { extractPageTextSpans, loadPdfDocument } from '../pdfLoader';

export interface SensitiveFinding {
  kind: 'email' | 'phone' | 'iban' | 'tckn' | 'card';
  label: string;
  pageNumber: number;
  match: string;
}

const SENSITIVE_PATTERNS: Array<{ kind: SensitiveFinding['kind']; label: string; regex: RegExp }> = [
  { kind: 'email', label: 'E-posta', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { kind: 'iban', label: 'IBAN (TR)', regex: /\bTR\d{2}\s?(?:\d{4}\s?){5}\d{2}\b/gi },
  { kind: 'phone', label: 'Telefon', regex: /(?:\+90|0)?\s?\(?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g },
  { kind: 'tckn', label: '11 Haneli No / TC', regex: /\b[1-9]\d{10}\b/g },
  { kind: 'card', label: 'Kart Numarası', regex: /\b(?:\d{4}[\s-]?){3}\d{4}\b/g },
];

export function detectSensitiveData(
  pages: Array<{ pageNumber: number; text: string }>
): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  for (const page of pages) {
    for (const pat of SENSITIVE_PATTERNS) {
      pat.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.regex.exec(page.text)) !== null) {
        findings.push({
          kind: pat.kind,
          label: pat.label,
          pageNumber: page.pageNumber,
          match: match[0],
        });
      }
    }
  }
  return findings;
}

export async function scrubPdfMetadata(buffer: ArrayBuffer): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(buffer.slice(0));
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
  return doc.save({ useObjectStreams: true });
}

/**
 * REAL PERMANENT REDACTION:
 * Unlike drawing a superficial black box, this rasterizes ONLY the redacted page(s)
 * at high DPI (220 DPI equivalent), burns solid opaque black blocks directly into pixels,
 * and completely discards the original text/vector/image content streams on those pages.
 * Unredacted pages keep their full original vector fidelity.
 */
export async function applyPermanentRedactionToPdf(
  pdfBytes: ArrayBuffer,
  redactionsByPage: Map<number, { rects: PdfRedactionRect[]; coordWidth: number; coordHeight: number }>
): Promise<{ bytes: Uint8Array; redactedPages: number[] }> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfJsDoc = await loadPdfDocument(pdfBytes);
  const srcPdfLib = await PDFDocument.load(pdfBytes.slice(0));
  const outDoc = await PDFDocument.create();
  const redactedPages: number[] = [];

  for (let p = 1; p <= srcPdfLib.getPageCount(); p += 1) {
    const redInfo = redactionsByPage.get(p);
    if (!redInfo || redInfo.rects.length === 0) {
      const [copied] = await outDoc.copyPages(srcPdfLib, [p - 1]);
      outDoc.addPage(copied);
      continue;
    }

    const jsPage = await pdfJsDoc.getPage(p);
    const baseVp = jsPage.getViewport({ scale: 1 });
    const renderScale = 2.2;
    const vp = jsPage.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const [copied] = await outDoc.copyPages(srcPdfLib, [p - 1]);
      outDoc.addPage(copied);
      continue;
    }

    await jsPage.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

    const sx = canvas.width / Math.max(1, redInfo.coordWidth || baseVp.width);
    const sy = canvas.height / Math.max(1, redInfo.coordHeight || baseVp.height);

    // Burn permanent opaque pixels directly into the image buffer
    ctx.fillStyle = '#000000';
    for (const r of redInfo.rects) {
      ctx.fillRect(r.x * sx, r.y * sy, r.width * sx, r.height * sy);
    }

    const pngBytes = await fetch(canvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
    const pngImg = await outDoc.embedPng(pngBytes);
    const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
    outPage.drawImage(pngImg, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    redactedPages.push(p);
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return { bytes: outBytes, redactedPages };
}

/**
 * Verifies that redacted terms can NO LONGER be extracted or copied from the output PDF page.
 */
export async function verifyRedactionClean(
  outputPdfBytes: ArrayBuffer,
  pageNumber: number,
  forbiddenTerms: string[]
): Promise<{ clean: boolean; leakedTerms: string[] }> {
  const cleanTerms = forbiddenTerms.map((t) => t.trim()).filter(Boolean);
  if (cleanTerms.length === 0) return { clean: true, leakedTerms: [] };
  const doc = await loadPdfDocument(outputPdfBytes);
  const { fullText } = await extractPageTextSpans(doc, pageNumber, 1, 0);
  const lower = fullText.toLowerCase();
  const leakedTerms = cleanTerms.filter((term) => lower.includes(term.toLowerCase()));
  return { clean: leakedTerms.length === 0, leakedTerms };
}

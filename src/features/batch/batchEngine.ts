import { extractPageTextSpans, loadPdfDocument } from '../pdf-center/pdfLoader';
import { parsePageRanges } from '../pdf-center/pdfOperations';
import type { BatchFileItem, BatchOperation, BatchOptions } from './types';

export function formatBatchFileName(
  originalName: string,
  pattern: string,
  index1Based: number,
  newExt?: string
): string {
  const dotIdx = originalName.lastIndexOf('.');
  const base = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  const ext = newExt ?? (dotIdx > 0 ? originalName.slice(dotIdx) : '.pdf');
  const dateStr = new Date().toISOString().slice(0, 10);
  const safePattern = pattern.trim() || '{name}';

  const formatted = safePattern
    .replace(/\{name\}/g, base)
    .replace(/\{n\}/g, String(index1Based).padStart(2, '0'))
    .replace(/\{date\}/g, dateStr);

  return formatted.endsWith(ext) ? formatted : `${formatted}${ext}`;
}

export function sanitizeAscii(text: string): string {
  return text
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C');
}

export async function applyBatchPdfTransform(
  bytes: ArrayBuffer,
  operation: BatchOperation,
  options: BatchOptions
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const { degrees, PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes.slice(0));
  const total = doc.getPageCount();

  if (operation === 'rotate') {
    for (const page of doc.getPages()) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + options.rotateDegrees) % 360));
    }
  } else if (operation === 'delete-pages') {
    const toRemove = new Set(parsePageRanges(options.pagesSpec, total));
    if (toRemove.size >= total) {
      throw new Error('Tüm sayfalar silinemez; en az bir sayfa kalmalıdır.');
    }
    const indicesDesc = Array.from(toRemove)
      .map((p) => p - 1)
      .sort((a, b) => b - a);
    for (const idx of indicesDesc) {
      doc.removePage(idx);
    }
  } else if (operation === 'reverse-pages') {
    const reversed = await PDFDocument.create();
    const indices = doc.getPageIndices().reverse();
    const copied = await reversed.copyPages(doc, indices);
    for (const page of copied) reversed.addPage(page);
    const out = await reversed.save({ useObjectStreams: true });
    return { bytes: out, pageCount: reversed.getPageCount() };
  } else if (operation === 'split') {
    const keep = parsePageRanges(options.pagesSpec, total);
    if (keep.length === 0) {
      throw new Error('Geçerli sayfa aralığı girin (ör. 1-2, 4).');
    }
    const splitDoc = await PDFDocument.create();
    const copied = await splitDoc.copyPages(
      doc,
      keep.map((p) => p - 1)
    );
    for (const page of copied) splitDoc.addPage(page);
    const out = await splitDoc.save({ useObjectStreams: true });
    return { bytes: out, pageCount: splitDoc.getPageCount() };
  } else if (operation === 'watermark') {
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const text = sanitizeAscii(options.watermarkText.trim() || 'NEXORA');
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      page.drawText(text, {
        x: width * 0.18,
        y: height * 0.42,
        size: Math.min(48, Math.max(24, width / 12)),
        font,
        color: rgb(0.45, 0.55, 0.68),
        opacity: 0.25,
        rotate: degrees(35),
      });
    }
  } else if (operation === 'page-numbers') {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    pages.forEach((page, idx) => {
      const { width } = page.getSize();
      const label = `${idx + 1} / ${pages.length}`;
      page.drawText(label, {
        x: width / 2 - label.length * 3,
        y: 18,
        size: 10,
        font,
        color: rgb(0.25, 0.3, 0.4),
      });
    });
  } else if (operation === 'header-footer') {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const header = sanitizeAscii(options.headerText.trim());
    const footer = sanitizeAscii(options.footerText.trim());
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      if (header) {
        page.drawText(header, {
          x: 32,
          y: height - 24,
          size: 9.5,
          font,
          color: rgb(0.28, 0.34, 0.44),
        });
      }
      if (footer) {
        page.drawText(footer, {
          x: 32,
          y: 18,
          size: 9.5,
          font,
          color: rgb(0.28, 0.34, 0.44),
        });
      }
      void width;
    }
  } else if (operation === 'metadata') {
    if (options.metaTitle.trim()) doc.setTitle(options.metaTitle.trim());
    if (options.metaAuthor.trim()) doc.setAuthor(options.metaAuthor.trim());
    if (options.metaSubject.trim()) doc.setSubject(options.metaSubject.trim());
    doc.setModificationDate(new Date());
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return { bytes: outBytes, pageCount: doc.getPageCount() };
}

export async function convertPdfToImagesZip(
  bytes: ArrayBuffer,
  baseName: string
): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const pdfDoc = await loadPdfDocument(bytes);
  const safeBase = baseName.replace(/\.pdf$/i, '');

  for (let p = 1; p <= pdfDoc.numPages; p += 1) {
    const page = await pdfDoc.getPage(p);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    const b64 = dataUrl.split(',')[1] ?? '';
    zip.file(`${safeBase}_s${String(p).padStart(2, '0')}.png`, b64, { base64: true });
  }

  return zip.generateAsync({ type: 'uint8array' });
}

export async function extractPdfNativeTextSummary(bytes: ArrayBuffer): Promise<string[]> {
  const pdfDoc = await loadPdfDocument(bytes);
  const pages: string[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p += 1) {
    const { fullText } = await extractPageTextSpans(pdfDoc, p, 1, 0);
    pages.push(fullText);
  }
  return pages;
}

export async function buildResultsZip(items: BatchFileItem[]): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  let added = 0;

  for (const item of items) {
    if (item.status === 'done' && item.resultBytes && item.resultName) {
      zip.file(item.resultName, item.resultBytes);
      added += 1;
    }
  }

  if (added === 0) {
    throw new Error('ZIP arşivine eklenecek başarılı dosya bulunamadı.');
  }

  return zip.generateAsync({ type: 'uint8array' });
}

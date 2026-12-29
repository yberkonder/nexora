import { loadAllPdfAnnotations } from '../../services/storage/pdfRepository';
import type { PdfRecord } from '../../types/pdf';
import { renderStrokeList } from '../stylus/engine/renderer';

export async function exportAnnotatedPdf(
  record: PdfRecord,
  originalBytes: ArrayBuffer
): Promise<void> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.load(originalBytes.slice(0));
  const annotations = await loadAllPdfAnnotations(record.id);
  const byPage = new Map(annotations.map((a) => [a.pageNumber, a]));

  const totalPages = pdfDoc.getPageCount();
  for (let i = 0; i < totalPages; i += 1) {
    const pageNum = i + 1;
    const ann = byPage.get(pageNum);
    if (!ann || (ann.strokes.length === 0 && ann.notes.length === 0)) continue;

    const pdfPage = pdfDoc.getPage(i);
    const { width, height } = pdfPage.getSize();

    const canvas = document.createElement('canvas');
    const scale = 1.5;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.scale(scale, scale);
    renderStrokeList(ctx, width, height, ann.strokes, 'light');

    for (const note of ann.notes) {
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(note.x, note.y, 160, 44);
      ctx.strokeStyle = '#D97706';
      ctx.strokeRect(note.x, note.y, 160, 44);
      ctx.fillStyle = '#0F1B2D';
      ctx.font = '11px -apple-system, sans-serif';
      ctx.fillText(note.text.slice(0, 28), note.x + 6, note.y + 24);
    }

    const pngBytes = await fetch(canvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
    const pngImg = await pdfDoc.embedPng(pngBytes);
    pdfPage.drawImage(pngImg, { x: 0, y: 0, width, height });
  }

  const outBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = record.title.replace(/\.pdf$/i, '').replace(/[^\w\s-]/g, '').trim() || 'nexora-pdf';
  a.href = url;
  a.download = `${safe}-annotated.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

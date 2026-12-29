import { loadPageElements } from '../../services/storage/notebookRepository';
import { loadPageStrokes } from '../../services/storage/strokeRepository';
import type { NotebookPageMeta, NotebookRecord, PageElement } from '../../types/notebook';
import { renderPageTemplate, renderStrokeList } from '../stylus/engine/renderer';

function drawElementToCanvas(ctx: CanvasRenderingContext2D, el: PageElement): Promise<void> {
  return new Promise((resolve) => {
    ctx.save();
    if (el.type === 'text') {
      ctx.fillStyle = el.color;
      ctx.font = `${el.fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
      const lines = el.content.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, el.x + 8, el.y + el.fontSize + 4 + idx * (el.fontSize * 1.35));
      });
      ctx.restore();
      resolve();
    } else if (el.type === 'shape') {
      ctx.strokeStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      if (el.shapeKind === 'rect') {
        ctx.strokeRect(el.x, el.y, el.width, el.height);
      } else if (el.shapeKind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(el.x + el.width / 2, el.y + el.height / 2, el.width / 2, el.height / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (el.shapeKind === 'line') {
        ctx.beginPath();
        ctx.moveTo(el.x + 6, el.y + el.height - 6);
        ctx.lineTo(el.x + el.width - 6, el.y + 6);
        ctx.stroke();
      } else if (el.shapeKind === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(el.x + 8, el.y + el.height / 2);
        ctx.lineTo(el.x + el.width - 10, el.y + el.height / 2);
        ctx.moveTo(el.x + el.width - 22, el.y + el.height / 2 - 9);
        ctx.lineTo(el.x + el.width - 8, el.y + el.height / 2);
        ctx.lineTo(el.x + el.width - 22, el.y + el.height / 2 + 9);
        ctx.stroke();
      }
      ctx.restore();
      resolve();
    } else if (el.type === 'image') {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, el.x, el.y, el.width, el.height);
        ctx.restore();
        resolve();
      };
      img.onerror = () => {
        ctx.restore();
        resolve();
      };
      img.src = el.dataUrl;
    } else {
      ctx.restore();
      resolve();
    }
  });
}

export async function exportNotebookToPdf(
  notebook: NotebookRecord,
  pages: NotebookPageMeta[]
): Promise<void> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();

  for (const pageMeta of pages) {
    const [strokes, elements] = await Promise.all([
      loadPageStrokes(pageMeta.id),
      loadPageElements(pageMeta.id),
    ]);

    const canvas = document.createElement('canvas');
    const scale = 1.5;
    canvas.width = Math.round(pageMeta.width * scale);
    canvas.height = Math.round(pageMeta.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.scale(scale, scale);
    renderPageTemplate(ctx, pageMeta.width, pageMeta.height, pageMeta.template, 'light');
    renderStrokeList(ctx, pageMeta.width, pageMeta.height, strokes, 'light');
    for (const el of elements) {
      await drawElementToCanvas(ctx, el);
    }

    const pngBytes = await fetch(canvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
    const pngImage = await pdfDoc.embedPng(pngBytes);
    const pdfPage = pdfDoc.addPage([pageMeta.width * 0.66, pageMeta.height * 0.66]);
    pdfPage.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: pdfPage.getWidth(),
      height: pdfPage.getHeight(),
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = notebook.title.replace(/[^\w\s-]/g, '').trim() || 'nexora-notebook';
  a.href = url;
  a.download = `${safeName}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

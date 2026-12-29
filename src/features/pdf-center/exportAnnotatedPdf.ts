import { loadAllPdfAnnotations } from '../../services/storage/pdfRepository';
import type { PdfPageAnnotation, PdfRecord } from '../../types/pdf';
import { renderStrokeList } from '../stylus/engine/renderer';

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function fontCss(family: 'sans' | 'serif' | 'mono', size: number): string {
  const map = {
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: 'ui-monospace, Menlo, "Courier New", monospace',
  };
  return `${size}px ${map[family]}`;
}

async function renderAnnotationOverlayCanvas(
  ann: PdfPageAnnotation,
  pdfWidth: number,
  pdfHeight: number
): Promise<HTMLCanvasElement | null> {
  const hasContent =
    ann.strokes.length > 0 ||
    ann.highlights.length > 0 ||
    ann.notes.length > 0 ||
    (ann.textEdits?.length ?? 0) > 0 ||
    (ann.shapes?.length ?? 0) > 0 ||
    (ann.signatures?.length ?? 0) > 0;

  if (!hasContent) return null;

  const scale = 2;
  const srcW = ann.coordWidth && ann.coordWidth > 0 ? ann.coordWidth : pdfWidth;
  const srcH = ann.coordHeight && ann.coordHeight > 0 ? ann.coordHeight : pdfHeight;
  const sx = pdfWidth / srcW;
  const sy = pdfHeight / srcH;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(pdfWidth * scale);
  canvas.height = Math.round(pdfHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale * sx, scale * sy);

  // 1. Highlights & Underlines
  for (const h of ann.highlights) {
    ctx.save();
    if (h.style === 'underline') {
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + h.height);
      ctx.lineTo(h.x + h.width, h.y + h.height);
      ctx.stroke();
    } else {
      ctx.fillStyle = h.color;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(h.x, h.y, h.width, h.height);
    }
    ctx.restore();
  }

  // 2. Text Edits (Native replacement, OCR replacement, and New overlay text)
  // Full Unicode (including Turkish characters) rendered cleanly at 2x DPI.
  for (const edit of ann.textEdits ?? []) {
    ctx.save();
    if (edit.mode === 'native-text-edit' || edit.mode === 'ocr-text-edit') {
      ctx.fillStyle = edit.bgColor || '#FFFFFF';
      ctx.fillRect(edit.origX - 1, edit.origY - 1, edit.origWidth + 3, edit.origHeight + 3);
    }

    if (!edit.deleted && edit.newText.trim().length > 0) {
      ctx.fillStyle = edit.color || '#0F1B2D';
      ctx.font = fontCss(edit.fontFamily, edit.fontSize);
      ctx.textBaseline = 'top';
      ctx.textAlign = edit.align;
      const lines = edit.newText.split(/\r?\n/);
      const lineHeight = edit.fontSize * 1.28;
      const anchorX =
        edit.align === 'center'
          ? edit.x + edit.width / 2
          : edit.align === 'right'
            ? edit.x + edit.width - 2
            : edit.x + 2;

      lines.forEach((line, idx) => {
        ctx.fillText(line, anchorX, edit.y + 2 + idx * lineHeight);
      });
    }
    ctx.restore();
  }

  // 3. Geometric Shapes & Arrows
  for (const s of ann.shapes ?? []) {
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.shapeKind === 'rect') {
      ctx.strokeRect(s.x, s.y, s.width, s.height);
    } else if (s.shapeKind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(s.x + s.width / 2, s.y + s.height / 2, s.width / 2, s.height / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.shapeKind === 'line') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + s.height);
      ctx.lineTo(s.x + s.width, s.y);
      ctx.stroke();
    } else if (s.shapeKind === 'arrow') {
      const cy = s.y + s.height / 2;
      ctx.beginPath();
      ctx.moveTo(s.x + 4, cy);
      ctx.lineTo(s.x + s.width - 6, cy);
      ctx.moveTo(s.x + s.width - 16, cy - 8);
      ctx.lineTo(s.x + s.width - 4, cy);
      ctx.lineTo(s.x + s.width - 16, cy + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Apple Pencil / Stylus Strokes
  if (ann.strokes.length > 0) {
    renderStrokeList(ctx, srcW, srcH, ann.strokes, 'light');
  }

  // 5. Signatures
  for (const sig of ann.signatures ?? []) {
    const img = await loadImage(sig.dataUrl);
    if (img) {
      ctx.drawImage(img, sig.x, sig.y, sig.width, sig.height);
    }
  }

  // 6. Sticky Notes
  for (const note of ann.notes) {
    ctx.save();
    ctx.fillStyle = note.color || '#FEF3C7';
    ctx.fillRect(note.x, note.y, 175, 48);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1;
    ctx.strokeRect(note.x, note.y, 175, 48);
    ctx.fillStyle = '#0F1B2D';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.fillText(note.text.slice(0, 32), note.x + 6, note.y + 22);
    ctx.restore();
  }

  return canvas;
}

/**
 * Generates a NEW edited PDF byte array preserving the original bytes untouched.
 * Applies virtual page order, duplicates, blank insertions, rotations, crops,
 * AcroForm values, text edits (native/OCR/overlay), shapes, strokes, signatures, and notes.
 */
export async function buildEditedPdfBytes(
  record: PdfRecord,
  originalBytes: ArrayBuffer
): Promise<Uint8Array> {
  const { degrees, PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } = await import('pdf-lib');
  const srcDoc = await PDFDocument.load(originalBytes.slice(0));

  // Apply AcroForm values on source doc before copying pages (if present)
  if (record.formValues && Object.keys(record.formValues).length > 0) {
    try {
      const form = srcDoc.getForm();
      for (const [name, val] of Object.entries(record.formValues)) {
        try {
          const field = form.getField(name);
          if (field instanceof PDFTextField && typeof val === 'string') {
            field.setText(val);
          } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
            if (val) field.check();
            else field.uncheck();
          } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
            field.select(val);
          }
        } catch {
          // Ignore individual mismatched field names
        }
      }
    } catch {
      // PDF has no interactive AcroForm
    }
  }

  const outDoc = await PDFDocument.create();
  const virtualPages =
    record.virtualPages && record.virtualPages.length > 0
      ? record.virtualPages
      : Array.from({ length: srcDoc.getPageCount() }, (_, i) => i + 1);

  const annotations = await loadAllPdfAnnotations(record.id);
  const byAnnPage = new Map(annotations.map((a) => [a.pageNumber, a]));

  for (let i = 0; i < virtualPages.length; i += 1) {
    const origNum = virtualPages[i];
    let outPage;

    if (origNum === 0 || origNum > srcDoc.getPageCount()) {
      outPage = outDoc.addPage([595.28, 841.89]);
    } else {
      const [copied] = await outDoc.copyPages(srcDoc, [origNum - 1]);
      outPage = outDoc.addPage(copied);
    }

    const rotOverride = record.rotations?.[i];
    if (rotOverride !== undefined) {
      outPage.setRotation(degrees(rotOverride));
    }

    const { width, height } = outPage.getSize();
    const ann = byAnnPage.get(i + 1);

    if (ann?.crop) {
      const left = (width * ann.crop.left) / 100;
      const right = (width * ann.crop.right) / 100;
      const top = (height * ann.crop.top) / 100;
      const bottom = (height * ann.crop.bottom) / 100;
      outPage.setCropBox(left, bottom, Math.max(40, width - left - right), Math.max(40, height - top - bottom));
    }

    if (ann) {
      const overlayCanvas = await renderAnnotationOverlayCanvas(ann, width, height);
      if (overlayCanvas) {
        const pngBytes = await fetch(overlayCanvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
        const pngImg = await outDoc.embedPng(pngBytes);
        outPage.drawImage(pngImg, { x: 0, y: 0, width, height });
      }
    }
  }

  return outDoc.save({ useObjectStreams: true });
}

export async function exportAnnotatedPdf(
  record: PdfRecord,
  originalBytes: ArrayBuffer
): Promise<void> {
  const outBytes = await buildEditedPdfBytes(record, originalBytes);
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = record.title.replace(/\.pdf$/i, '').replace(/[^\w\s-]/g, '').trim() || 'nexora-pdf';
  a.href = url;
  a.download = `${safe}-edited.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

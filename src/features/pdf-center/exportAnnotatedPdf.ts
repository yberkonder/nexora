import { loadAllPdfAnnotations } from '../../services/storage/pdfRepository';
import type { PdfPageAnnotation, PdfRecord } from '../../types/pdf';
import { renderStrokeList } from '../stylus/engine/renderer';
import { isLayerVisible } from './engine/layerEngine';
import { applyPermanentRedactionToPdf } from './engine/securityEngine';
import { computeLineHeightPx, formatCanvasFont } from './engine/textEditingEngine';

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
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
    (ann.images?.length ?? 0) > 0 ||
    (ann.signatures?.length ?? 0) > 0 ||
    (ann.measurements?.length ?? 0) > 0 ||
    (ann.symbols?.length ?? 0) > 0;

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

  const showText = isLayerVisible(ann.layers, 'layer-text-editing');
  const showAnn = isLayerVisible(ann.layers, 'layer-annotations');
  const showImg = isLayerVisible(ann.layers, 'layer-images');
  const showMeasure = isLayerVisible(ann.layers, 'layer-measurements');
  const showDraw = isLayerVisible(ann.layers, 'layer-drawings');

  // 1. Highlights & Underlines
  if (showAnn) {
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
  }

  // 2. Text Edits (Native replacement, OCR replacement, and New overlay text)
  if (showText) {
    for (const edit of ann.textEdits ?? []) {
      ctx.save();
      if (edit.mode === 'native-text-edit' || edit.mode === 'ocr-text-edit') {
        ctx.fillStyle = edit.bgColor || '#FFFFFF';
        ctx.fillRect(edit.origX - 1, edit.origY - 1, edit.origWidth + 3, edit.origHeight + 3);
      }

      if (!edit.deleted && edit.newText.trim().length > 0) {
        ctx.fillStyle = edit.color || '#0F1B2D';
        ctx.font = formatCanvasFont(edit);
        ctx.textBaseline = 'top';
        ctx.textAlign = edit.align;
        const lines = edit.newText.split(/\r?\n/);
        const lineHeight = computeLineHeightPx(edit.fontSize, edit.lineHeight);
        const anchorX =
          edit.align === 'center'
            ? edit.x + edit.width / 2
            : edit.align === 'right'
              ? edit.x + edit.width - 2
              : edit.x + 2;

        lines.forEach((line, idx) => {
          const ly = edit.y + 2 + idx * lineHeight;
          ctx.fillText(line, anchorX, ly);
          if (edit.underline) {
            const metrics = ctx.measureText(line);
            const lx =
              edit.align === 'center'
                ? anchorX - metrics.width / 2
                : edit.align === 'right'
                  ? anchorX - metrics.width
                  : anchorX;
            ctx.fillRect(lx, ly + edit.fontSize + 1, metrics.width, 1.2);
          }
        });
      }
      ctx.restore();
    }
  }

  // 3. Images (opacity + rotation)
  if (showImg) {
    for (const imgObj of ann.images ?? []) {
      const img = await loadImage(imgObj.dataUrl);
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = imgObj.opacity;
      const cx = imgObj.x + imgObj.width / 2;
      const cy = imgObj.y + imgObj.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate((imgObj.rotation * Math.PI) / 180);
      ctx.drawImage(img, -imgObj.width / 2, -imgObj.height / 2, imgObj.width, imgObj.height);
      ctx.restore();
    }
  }

  // 4. Geometric Shapes & Arrows
  if (showDraw) {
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

    if (ann.strokes.length > 0) {
      renderStrokeList(ctx, srcW, srcH, ann.strokes, 'light');
    }
  }

  // 5. Technical Measurements & GD&T Symbols
  if (showMeasure) {
    for (const m of ann.measurements ?? []) {
      if (m.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.points[0].x, m.points[0].y);
      for (let i = 1; i < m.points.length; i += 1) {
        ctx.lineTo(m.points[i].x, m.points[i].y);
      }
      if (m.kind === 'area' || m.kind === 'perimeter') ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = m.color;
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(m.label, m.points[0].x + 6, m.points[0].y - 8);
      ctx.restore();
    }

    for (const sym of ann.symbols ?? []) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = sym.color;
      ctx.lineWidth = 1.4;
      ctx.fillRect(sym.x, sym.y, 26 + sym.note.length * 7, sym.size + 10);
      ctx.strokeRect(sym.x, sym.y, 26 + sym.note.length * 7, sym.size + 10);
      ctx.fillStyle = sym.color;
      ctx.font = `700 ${sym.size}px -apple-system, sans-serif`;
      ctx.fillText(`${sym.glyph} ${sym.note}`.trim(), sym.x + 5, sym.y + sym.size);
      ctx.restore();
    }
  }

  // 6. Signatures
  for (const sig of ann.signatures ?? []) {
    const img = await loadImage(sig.dataUrl);
    if (img) ctx.drawImage(img, sig.x, sig.y, sig.width, sig.height);
  }

  // 7. Sticky Notes
  if (showAnn) {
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
  }

  return canvas;
}

export async function buildEditedPdfBytes(
  record: PdfRecord,
  originalBytes: ArrayBuffer
): Promise<Uint8Array> {
  const { degrees, PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } = await import('pdf-lib');
  const annotations = await loadAllPdfAnnotations(record.id);
  const byAnnPage = new Map(annotations.map((a) => [a.pageNumber, a]));

  // First burn any permanent redactions directly into pixels so text/objects are truly destroyed
  const redactionMap = new Map<number, { rects: NonNullable<PdfPageAnnotation['redactions']>; coordWidth: number; coordHeight: number }>();
  for (const ann of annotations) {
    if (ann.redactions && ann.redactions.length > 0) {
      redactionMap.set(ann.pageNumber, {
        rects: ann.redactions,
        coordWidth: ann.coordWidth ?? 760,
        coordHeight: ann.coordHeight ?? 1020,
      });
    }
  }

  let workingBytes = originalBytes.slice(0);
  if (redactionMap.size > 0 && typeof document !== 'undefined') {
    const redacted = await applyPermanentRedactionToPdf(workingBytes, redactionMap);
    workingBytes = redacted.bytes.buffer.slice(
      redacted.bytes.byteOffset,
      redacted.bytes.byteOffset + redacted.bytes.byteLength
    ) as ArrayBuffer;
  }

  const srcDoc = await PDFDocument.load(workingBytes);

  if (record.formValues && Object.keys(record.formValues).length > 0) {
    try {
      const form = srcDoc.getForm();
      for (const [name, val] of Object.entries(record.formValues)) {
        try {
          const field = form.getField(name);
          if (field instanceof PDFTextField && typeof val === 'string') field.setText(val);
          else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
            if (val) field.check();
            else field.uncheck();
          } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
            field.select(val);
          }
        } catch {
          // Ignore mismatched field names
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
    if (rotOverride !== undefined) outPage.setRotation(degrees(rotOverride));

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

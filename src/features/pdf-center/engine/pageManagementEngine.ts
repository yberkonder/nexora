export type PageSizeKey = 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal';

/** Dimensions in PDF points (1 pt = 1/72 inch) */
export const PAGE_SIZE_PRESETS: Record<PageSizeKey, { width: number; height: number; label: string }> = {
  A4: { width: 595.28, height: 841.89, label: 'A4 (210×297 mm)' },
  A3: { width: 841.89, height: 1190.55, label: 'A3 (297×420 mm)' },
  A5: { width: 419.53, height: 595.28, label: 'A5 (148×210 mm)' },
  Letter: { width: 612, height: 792, label: 'Letter (8.5×11 in)' },
  Legal: { width: 612, height: 1008, label: 'Legal (8.5×14 in)' },
};

async function ensureEmbeddablePages(
  pages: Array<import('pdf-lib').PDFPage>
): Promise<void> {
  const { rgb } = await import('pdf-lib');
  for (const page of pages) {
    if (!page.node.Contents()) {
      page.drawRectangle({ x: 0, y: 0, width: 1, height: 1, color: rgb(1, 1, 1), opacity: 0 });
    }
  }
}

export async function resizePdfPages(
  buffer: ArrayBuffer,
  targetWidth: number,
  targetHeight: number,
  options: { orientation?: 'portrait' | 'landscape'; marginPt?: number; scaleToFit?: boolean } = {}
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer.slice(0));
  const out = await PDFDocument.create();

  const isLandscape = options.orientation === 'landscape';
  const w = isLandscape ? Math.max(targetWidth, targetHeight) : Math.min(targetWidth, targetHeight);
  const h = isLandscape ? Math.min(targetWidth, targetHeight) : Math.max(targetWidth, targetHeight);
  const margin = Math.max(0, options.marginPt ?? 0);
  const scaleToFit = options.scaleToFit !== false;

  const srcPages = src.getPages();
  await ensureEmbeddablePages(srcPages);
  const embeddedPages = await out.embedPages(srcPages);
  for (const emb of embeddedPages) {
    const page = out.addPage([w, h]);
    const availW = Math.max(20, w - margin * 2);
    const availH = Math.max(20, h - margin * 2);
    const scale = scaleToFit ? Math.min(availW / emb.width, availH / emb.height) : 1;
    const drawW = emb.width * scale;
    const drawH = emb.height * scale;
    page.drawPage(emb, {
      x: (w - drawW) / 2,
      y: (h - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return out.save({ useObjectStreams: true });
}

/**
 * Arranges 2 or 4 source pages onto a single sheet (N-up layout) preserving vector sharpness.
 */
export async function createNUpPdf(
  buffer: ArrayBuffer,
  pagesPerSheet: 2 | 4,
  sheetSize: PageSizeKey = 'A4'
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer.slice(0));
  const out = await PDFDocument.create();

  const base = PAGE_SIZE_PRESETS[sheetSize];
  const sheetW = pagesPerSheet === 2 ? base.height : base.width;
  const sheetH = pagesPerSheet === 2 ? base.width : base.height;
  const cols = 2;
  const rows = pagesPerSheet === 2 ? 1 : 2;
  const gap = 16;
  const cellW = (sheetW - gap * (cols + 1)) / cols;
  const cellH = (sheetH - gap * (rows + 1)) / rows;

  const srcPages = src.getPages();
  await ensureEmbeddablePages(srcPages);
  const embedded = await out.embedPages(srcPages);

  for (let i = 0; i < embedded.length; i += pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < pagesPerSheet; slot += 1) {
      const emb = embedded[i + slot];
      if (!emb) break;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const scale = Math.min(cellW / emb.width, cellH / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      const cellX = gap + col * (cellW + gap);
      const cellY = sheetH - gap - (row + 1) * cellH - row * gap;

      sheet.drawPage(emb, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + (cellH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return out.save({ useObjectStreams: true });
}

/**
 * Splits a single PDF page vertically (left/right) or horizontally (top/bottom) into 2 pages.
 */
export async function splitSinglePageInTwo(
  buffer: ArrayBuffer,
  pageNumber1Based: number,
  axis: 'horizontal' | 'vertical' = 'horizontal'
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer.slice(0));
  const out = await PDFDocument.create();
  const idx = Math.max(0, Math.min(src.getPageCount() - 1, pageNumber1Based - 1));
  const target = src.getPage(idx);
  await ensureEmbeddablePages([target]);
  const { width, height } = target.getSize();
  const [emb] = await out.embedPages([target]);

  if (axis === 'vertical') {
    const p1 = out.addPage([width / 2, height]);
    p1.drawPage(emb, { x: 0, y: 0, width, height });
    const p2 = out.addPage([width / 2, height]);
    p2.drawPage(emb, { x: -width / 2, y: 0, width, height });
  } else {
    const p1 = out.addPage([width, height / 2]);
    p1.drawPage(emb, { x: 0, y: -height / 2, width, height });
    const p2 = out.addPage([width, height / 2]);
    p2.drawPage(emb, { x: 0, y: 0, width, height });
  }

  return out.save({ useObjectStreams: true });
}

export async function importPagesFromExternalPdf(
  baseBuffer: ArrayBuffer,
  externalBuffer: ArrayBuffer,
  insertAt1Based?: number
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const baseDoc = await PDFDocument.load(baseBuffer.slice(0));
  const extDoc = await PDFDocument.load(externalBuffer.slice(0));
  const copied = await baseDoc.copyPages(extDoc, extDoc.getPageIndices());
  const pos = insertAt1Based !== undefined ? Math.max(0, Math.min(baseDoc.getPageCount(), insertAt1Based)) : baseDoc.getPageCount();
  copied.forEach((p, idx) => baseDoc.insertPage(pos + idx, p));
  return baseDoc.save({ useObjectStreams: true });
}

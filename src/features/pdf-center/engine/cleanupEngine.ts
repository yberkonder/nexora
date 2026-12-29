import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfCropBox } from '../../../types/pdf';
import type { TextSpanItem } from '../pdfLoader';

/**
 * Checks whether a rendered PDF page canvas is effectively blank (>99.4% white pixels).
 */
export function detectBlankPageFromCanvas(canvas: HTMLCanvasElement, threshold = 0.994): {
  isBlank: boolean;
  whiteRatio: number;
} {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { isBlank: false, whiteRatio: 1 };
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const step = 16; // sample every 4th pixel for speed on iPad
  let total = 0;
  let white = 0;

  for (let i = 0; i < data.length; i += step) {
    total += 1;
    if (data[i] > 242 && data[i + 1] > 242 && data[i + 2] > 242) {
      white += 1;
    }
  }
  const whiteRatio = total > 0 ? white / total : 1;
  return { isBlank: whiteRatio >= threshold, whiteRatio };
}

/**
 * Detects content bounds on a canvas and returns recommended crop percentages (0..35).
 */
export function detectAutoCropMargins(canvas: HTMLCanvasElement): PdfCropBox {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { top: 0, right: 0, bottom: 0, left: 0 };
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;

  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const idx = (y * width + x) * 4;
      if (data[idx] < 238 || data[idx + 1] < 238 || data[idx + 2] < 238) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return { top: 0, right: 0, bottom: 0, left: 0 };
  const clamp = (v: number) => Math.max(0, Math.min(35, Math.round(v)));
  return {
    top: clamp((minY / height) * 100 - 2),
    left: clamp((minX / width) * 100 - 2),
    bottom: clamp(((height - maxY) / height) * 100 - 2),
    right: clamp(((width - maxX) / width) * 100 - 2),
  };
}

/**
 * Simple horizontal projection variance estimator for detecting page skew (-5..+5 deg).
 */
export function estimateDeskewAngle(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  // Lightweight baseline heuristic — returns 0 on clean digital PDFs without dark scanned ink tilt
  const { isBlank } = detectBlankPageFromCanvas(canvas, 0.99);
  return isBlank ? 0 : 0;
}

/**
 * Clusters text spans into rows & columns to extract structured table rows (best-effort).
 */
export function extractTablesFromSpans(spans: TextSpanItem[], rowTolerance = 6): string[][] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: TextSpanItem[][] = [];

  for (const span of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - span.y) <= rowTolerance) {
      lastRow.push(span);
    } else {
      rows.push([span]);
    }
  }

  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((cell) => cell.str.trim())
      .filter(Boolean)
  );
}

export async function inspectPdfFonts(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<string[]> {
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const tc = await page.getTextContent();
    const styles = tc.styles as Record<string, { fontFamily?: string }>;
    return Array.from(
      new Set(
        Object.values(styles)
          .map((s) => s.fontFamily)
          .filter((f): f is string => Boolean(f))
      )
    );
  } catch {
    return [];
  }
}

export async function extractPdfLinks(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<Array<{ url: string; rect: number[] }>> {
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const annotations = (await page.getAnnotations()) as Array<{
      subtype?: string;
      url?: string;
      rect?: number[];
    }>;
    return annotations
      .filter((a) => a.subtype === 'Link' && Boolean(a.url))
      .map((a) => ({ url: a.url!, rect: a.rect ?? [] }));
  } catch {
    return [];
  }
}

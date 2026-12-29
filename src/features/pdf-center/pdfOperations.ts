export interface PdfFormFieldInfo {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

/**
 * Parses human page range expressions such as "1-3, 5, 7-8" into sorted unique 1-based page indices.
 */
export function parsePageRanges(spec: string, totalPages: number): number[] {
  if (!spec.trim() || totalPages <= 0) return [];
  const result: number[] = [];
  const seen = new Set<number>();

  for (const part of spec.split(',')) {
    const cleaned = part.trim();
    if (!cleaned) continue;

    const rangeMatch = cleaned.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p += 1) {
        if (!seen.has(p)) {
          seen.add(p);
          result.push(p);
        }
      }
      continue;
    }

    const single = Number(cleaned);
    if (Number.isInteger(single) && single >= 1 && single <= totalPages && !seen.has(single)) {
      seen.add(single);
      result.push(single);
    }
  }

  return result;
}

export async function mergePdfBuffers(buffers: ArrayBuffer[]): Promise<Uint8Array> {
  if (buffers.length === 0) {
    throw new Error('Birleştirilecek en az bir PDF seçilmelidir.');
  }
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();

  for (const buf of buffers) {
    const src = await PDFDocument.load(buf.slice(0));
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }

  return merged.save({ useObjectStreams: true });
}

export async function splitPdfBuffer(
  buffer: ArrayBuffer,
  pages1Based: number[]
): Promise<Uint8Array> {
  if (pages1Based.length === 0) {
    throw new Error('Geçerli bir sayfa aralığı girin (ör. 1-3, 5).');
  }
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer.slice(0));
  const out = await PDFDocument.create();
  const zeroBased = pages1Based
    .filter((p) => p >= 1 && p <= src.getPageCount())
    .map((p) => p - 1);

  if (zeroBased.length === 0) {
    throw new Error('Seçilen sayfa aralığı PDF sayfa sayısının dışında.');
  }

  const copied = await out.copyPages(src, zeroBased);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save({ useObjectStreams: true });
}

export async function imagesToPdfBuffer(
  files: Array<{ bytes: ArrayBuffer; mimeType: string }>
): Promise<Uint8Array> {
  if (files.length === 0) {
    throw new Error('Dönüştürülecek en az bir görsel seçin.');
  }
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();

  for (const file of files) {
    const bytes = new Uint8Array(file.bytes);
    const img = file.mimeType.includes('png')
      ? await doc.embedPng(bytes)
      : await doc.embedJpg(bytes);
    const maxW = 595.28; // A4 width pt
    const maxH = 841.89; // A4 height pt
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const page = doc.addPage([maxW, maxH]);
    page.drawImage(img, {
      x: (maxW - drawW) / 2,
      y: (maxH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return doc.save({ useObjectStreams: true });
}

export async function compressPdfBuffer(
  buffer: ArrayBuffer
): Promise<{ bytes: Uint8Array; originalSize: number; compressedSize: number }> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(buffer.slice(0));
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    originalSize: buffer.byteLength,
    compressedSize: bytes.byteLength,
  };
}

export async function extractPdfFormFields(buffer: ArrayBuffer): Promise<PdfFormFieldInfo[]> {
  const { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } = await import('pdf-lib');
  const doc = await PDFDocument.load(buffer.slice(0));
  const form = doc.getForm();
  const fields = form.getFields();
  const results: PdfFormFieldInfo[] = [];

  for (const field of fields) {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      results.push({
        name,
        kind: 'text',
        value: field.getText() ?? '',
      });
    } else if (field instanceof PDFCheckBox) {
      results.push({
        name,
        kind: 'checkbox',
        value: field.isChecked(),
      });
    } else if (field instanceof PDFDropdown) {
      results.push({
        name,
        kind: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    }
  }

  return results;
}

/**
 * Samples border pixels around a detected text box so masking blends naturally
 * on scanned, cream, or shaded PDF pages.
 */
export function sampleCanvasBackgroundColor(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number
): string {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#FFFFFF';
    const dpr = canvas.width / Math.max(1, parseFloat(canvas.style.width) || canvas.width);
    const sx = Math.max(0, Math.min(canvas.width - 1, Math.round(x * dpr)));
    const sy = Math.max(0, Math.min(canvas.height - 1, Math.round(y * dpr)));
    const ex = Math.max(0, Math.min(canvas.width - 1, Math.round((x + width) * dpr)));
    const ey = Math.max(0, Math.min(canvas.height - 1, Math.round((y + height) * dpr)));

    const coords: Array<[number, number]> = [
      [Math.max(0, sx - 2), sy],
      [Math.min(canvas.width - 1, ex + 2), sy],
      [sx, Math.max(0, sy - 2)],
      [sx, Math.min(canvas.height - 1, ey + 2)],
    ];

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (const [px, py] of coords) {
      const data = ctx.getImageData(px, py, 1, 1).data;
      if (data[3] > 200) {
        r += data[0];
        g += data[1];
        b += data[2];
        count += 1;
      }
    }
    if (count === 0) return '#FFFFFF';
    const toHex = (n: number) => Math.round(n / count).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  } catch {
    return '#FFFFFF';
  }
}

export function triggerBytesDownload(bytes: Uint8Array, fileName: string, mimeType = 'application/pdf'): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

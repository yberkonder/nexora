import type { PDFDocumentProxy } from 'pdfjs-dist';

let pdfjsConfigured = false;

export async function loadPdfDocument(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    pdfjsConfigured = true;
  }
  const copy = data.slice(0);
  const task = pdfjsLib.getDocument({ data: copy });
  return task.promise;
}

export interface TextSpanItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export async function extractPageTextSpans(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
  rotation: number
): Promise<{ items: TextSpanItem[]; fullText: string }> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale, rotation });
  const textContent = await page.getTextContent();
  const items: TextSpanItem[] = [];
  const textParts: string[] = [];

  for (const raw of textContent.items) {
    if (!('str' in raw) || !raw.str.trim()) continue;
    textParts.push(raw.str);
    const tx = viewport.transform;
    const itemTx = raw.transform;
    // Compose viewport transform with item transform
    const a = tx[0] * itemTx[0] + tx[2] * itemTx[1];
    const b = tx[1] * itemTx[0] + tx[3] * itemTx[1];
    const e = tx[0] * itemTx[4] + tx[2] * itemTx[5] + tx[4];
    const f = tx[1] * itemTx[4] + tx[3] * itemTx[5] + tx[5];
    const fontHeight = Math.hypot(a, b) || Math.abs(raw.height * scale) || 12;

    items.push({
      str: raw.str,
      x: e,
      y: f - fontHeight,
      width: Math.max(8, (raw.width || raw.str.length * 6) * scale),
      height: fontHeight * 1.15,
      fontSize: fontHeight,
    });
  }

  return { items, fullText: textParts.join(' ') };
}

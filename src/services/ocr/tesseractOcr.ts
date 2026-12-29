import type { OcrProvider, OcrWordBox } from './index';

/**
 * Lazy-loaded Tesseract.js OCR provider.
 * Keeps Tesseract WASM completely out of the initial NEXORA bundle on iPad Air 4.
 */
export class TesseractOcrProvider implements OcrProvider {
  public readonly id = 'tesseract-js';

  public async recognizePage(
    imageSource: ImageBitmap | HTMLCanvasElement,
    lang = 'deu+eng'
  ): Promise<OcrWordBox[]> {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(lang);
    try {
      const result = await worker.recognize(imageSource as HTMLCanvasElement);
      const data = result.data as {
        blocks?: Array<{
          paragraphs?: Array<{
            lines?: Array<{
              words?: Array<{
                text: string;
                confidence: number;
                bbox: { x0: number; y0: number; x1: number; y1: number };
              }>;
            }>;
          }>;
        }>;
      };

      const words: OcrWordBox[] = [];
      for (const block of data.blocks ?? []) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            for (const w of line.words ?? []) {
              const text = w.text.trim();
              if (!text) continue;
              words.push({
                text,
                x: w.bbox.x0,
                y: w.bbox.y0,
                width: w.bbox.x1 - w.bbox.x0,
                height: w.bbox.y1 - w.bbox.y0,
                confidence: w.confidence,
              });
            }
          }
        }
      }
      return words;
    } finally {
      await worker.terminate();
    }
  }
}

export const tesseractOcrProvider = new TesseractOcrProvider();

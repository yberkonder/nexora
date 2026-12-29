/**
 * OCR Service Abstraction — Phase 5.
 * Will extract text with bounding coordinates for scanned PDFs and handwriting search.
 */
export interface OcrWordBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export interface OcrProvider {
  readonly id: string;
  recognizePage(imageSource: ImageBitmap | HTMLCanvasElement): Promise<OcrWordBox[]>;
}

import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfImageObject } from '../../../types/pdf';
import { createId } from '../../../utils/id';

export function createImageObject(
  dataUrl: string,
  x = 80,
  y = 100,
  width = 240,
  height = 180
): PdfImageObject {
  return {
    id: createId('img'),
    x,
    y,
    width,
    height,
    dataUrl,
    opacity: 1,
    rotation: 0,
    layerId: 'layer-images',
  };
}

/**
 * Inspects a PDF page operator list to count/detect embedded raster image XObjects.
 * Note: Not all embedded images expose raw PNG/JPEG streams directly to JS in PDF.js.
 */
export async function detectEmbeddedImageCount(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<number> {
  try {
    const pdfjsLib = await import('pdfjs-dist');
    const page = await pdfDoc.getPage(pageNumber);
    const opList = await page.getOperatorList();
    let count = 0;
    for (const fn of opList.fnArray) {
      if (
        fn === pdfjsLib.OPS.paintImageXObject ||
        fn === pdfjsLib.OPS.paintInlineImageXObject
      ) {
        count += 1;
      }
    }
    return count;
  } catch {
    return 0;
  }
}

export function transformImageObject(
  img: PdfImageObject,
  patch: Partial<Pick<PdfImageObject, 'x' | 'y' | 'width' | 'height' | 'opacity' | 'rotation' | 'crop' | 'locked' | 'zIndex'>>
): PdfImageObject {
  return {
    ...img,
    ...patch,
    opacity: patch.opacity !== undefined ? Math.min(1, Math.max(0.1, patch.opacity)) : img.opacity,
    rotation: patch.rotation !== undefined ? ((patch.rotation % 360) + 360) % 360 : img.rotation,
  };
}

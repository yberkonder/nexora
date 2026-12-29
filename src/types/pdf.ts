import type { Stroke } from '../features/stylus/engine/types';
import type { ShapeKind } from './notebook';

export type PdfSourceType = 'local' | 'google-drive';

/**
 * Strictly separates the 3 PDF text editing methods so users always know
 * how their edit is applied.
 */
export type PdfTextEditMode = 'native-text-edit' | 'ocr-text-edit' | 'overlay-text';

export interface PdfTextEdit {
  id: string;
  mode: PdfTextEditMode;
  origX: number;
  origY: number;
  origWidth: number;
  origHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  originalText: string;
  newText: string;
  deleted?: boolean;
  fontFamily: 'sans' | 'serif' | 'mono';
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  /** Sampled background color used to cleanly mask original/OCR text region */
  bgColor: string;
  updatedAt: number;
}

export interface PdfShape {
  id: string;
  shapeKind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
}

export interface PdfSignaturePlacement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
}

export interface PdfCropBox {
  /** Crop percentages (0..40) from each edge */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PdfRecord {
  id: string;
  title: string;
  source: PdfSourceType;
  driveFileId?: string;
  size: number;
  pageCount: number;
  modifiedTime: string;
  lastSyncedAt?: number;
  /** Stored only for local PDFs; Google Drive PDFs remain on Drive */
  localBlob?: ArrayBuffer;
  /** Virtual page ordering (1-indexed original PDF page numbers; 0 means blank inserted note page) */
  virtualPages?: number[];
  /** Per-page rotation overrides (index -> degrees 0/90/180/270) */
  rotations?: Record<number, number>;
  /** AcroForm field values keyed by field name */
  formValues?: Record<string, string | boolean>;
  createdAt: number;
  updatedAt: number;
}

export interface PdfHighlight {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  text?: string;
  style?: 'highlight' | 'underline';
}

export interface PdfNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface PdfPageAnnotation {
  id: string;
  pdfId: string;
  pageNumber: number;
  strokes: Stroke[];
  highlights: PdfHighlight[];
  notes: PdfNote[];
  textEdits?: PdfTextEdit[];
  shapes?: PdfShape[];
  signatures?: PdfSignaturePlacement[];
  crop?: PdfCropBox;
  /** Logical page dimensions when the annotation coordinates were captured */
  coordWidth?: number;
  coordHeight?: number;
  updatedAt: number;
}

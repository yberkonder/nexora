import type { Stroke } from '../features/stylus/engine/types';

export type PdfSourceType = 'local' | 'google-drive';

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
  updatedAt: number;
}

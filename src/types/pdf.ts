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
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  lineHeight?: number;
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
  layerId?: string;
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
  rotation?: number;
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
  layerId?: string;
}

export interface PdfImageObject {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  opacity: number;
  rotation: number;
  crop?: { top: number; right: number; bottom: number; left: number };
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
  layerId?: string;
}

export interface PdfSignaturePlacement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  locked?: boolean;
  layerId?: string;
}

export interface PdfCropBox {
  /** Crop percentages (0..40) from each edge */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type PdfLayerKind =
  | 'original'
  | 'text-editing'
  | 'annotations'
  | 'images'
  | 'measurements'
  | 'drawings'
  | 'watermarks'
  | 'user-content'
  | 'custom';

export interface PdfLayer {
  id: string;
  name: string;
  kind: PdfLayerKind;
  visible: boolean;
  locked: boolean;
  order: number;
}

export type MeasurementUnit = 'mm' | 'cm' | 'm' | 'in';

export interface PdfScaleCalibration {
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  realDistance: number;
  unit: MeasurementUnit;
  pixelsPerUnit: number;
  calibratedAt: number;
}

export type PdfMeasurementKind = 'distance' | 'diameter' | 'radius' | 'angle' | 'area' | 'perimeter' | 'polyline';

export interface PdfMeasurement {
  id: string;
  kind: PdfMeasurementKind;
  points: Array<{ x: number; y: number }>;
  value: number;
  unit: string;
  label: string;
  color: string;
  layerId?: string;
}

export interface PdfTechnicalSymbol {
  id: string;
  symbolKey: string;
  glyph: string;
  label: string;
  note: string;
  x: number;
  y: number;
  size: number;
  color: string;
  layerId?: string;
}

export interface PdfRedactionRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  reason?: string;
  /** Matched text captured before burning into pixels for post-redaction verification */
  matchedText?: string;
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
  images?: PdfImageObject[];
  signatures?: PdfSignaturePlacement[];
  layers?: PdfLayer[];
  measurements?: PdfMeasurement[];
  calibration?: PdfScaleCalibration;
  symbols?: PdfTechnicalSymbol[];
  redactions?: PdfRedactionRect[];
  crop?: PdfCropBox;
  /** Logical page dimensions when the annotation coordinates were captured */
  coordWidth?: number;
  coordHeight?: number;
  updatedAt: number;
}

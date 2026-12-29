export type PageTemplate =
  | 'blank'
  | 'ruled'
  | 'grid'
  | 'dotted'
  | 'cornell'
  | 'weekly-planner'
  | 'daily-planner'
  | 'meeting-notes'
  | 'freeform';

export const PAGE_TEMPLATE_META: Array<{ id: PageTemplate; label: string }> = [
  { id: 'blank', label: 'Boş' },
  { id: 'ruled', label: 'Çizgili' },
  { id: 'grid', label: 'Kareli' },
  { id: 'dotted', label: 'Noktalı' },
  { id: 'cornell', label: 'Cornell' },
  { id: 'weekly-planner', label: 'Haftalık Plan' },
  { id: 'daily-planner', label: 'Günlük Plan' },
  { id: 'meeting-notes', label: 'Toplantı Notu' },
  { id: 'freeform', label: 'Serbest' },
];

export const NOTEBOOK_COVER_COLORS = [
  { id: 'navy', label: 'Koyu Lacivert', value: '#0F1B2D' },
  { id: 'royal', label: 'NEXORA Mavi', value: '#1D4ED8' },
  { id: 'slate', label: 'Arduvaz', value: '#334155' },
  { id: 'teal', label: 'Petrol Yeşili', value: '#0F766E' },
  { id: 'burgundy', label: 'Bordo', value: '#881337' },
  { id: 'ice', label: 'Buz Mavisi', value: '#0284C7' },
] as const;

export interface NotebookFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface NotebookRecord {
  id: string;
  folderId: string | null;
  title: string;
  coverColor: string;
  isFavorite: boolean;
  pageOrder: string[];
  createdAt: number;
  updatedAt: number;
}

export interface NotebookPageMeta {
  id: string;
  notebookId: string;
  title: string;
  template: PageTemplate;
  width: number;
  height: number;
  createdAt?: number;
  updatedAt: number;
}

export interface ContentSourceRef {
  sourceType: 'pdf' | 'notebook';
  sourceId: string;
  sourceTitle: string;
  sourcePage?: number;
  driveFileId?: string;
  copiedAt: number;
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';

export type PageElement =
  | {
      id: string;
      pageId: string;
      type: 'text';
      x: number;
      y: number;
      width: number;
      height: number;
      content: string;
      color: string;
      fontSize: number;
      sourceRef?: ContentSourceRef;
      createdAt: number;
      updatedAt: number;
    }
  | {
      id: string;
      pageId: string;
      type: 'image';
      x: number;
      y: number;
      width: number;
      height: number;
      dataUrl: string;
      sourceRef?: ContentSourceRef;
      createdAt: number;
      updatedAt: number;
    }
  | {
      id: string;
      pageId: string;
      type: 'shape';
      shapeKind: ShapeKind;
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      strokeWidth: number;
      sourceRef?: ContentSourceRef;
      createdAt: number;
      updatedAt: number;
    }
  | {
      id: string;
      pageId: string;
      type: 'table';
      x: number;
      y: number;
      width: number;
      height: number;
      rows: string[][];
      sourceRef?: ContentSourceRef;
      createdAt: number;
      updatedAt: number;
    }
  | {
      id: string;
      pageId: string;
      type: 'formula';
      x: number;
      y: number;
      width: number;
      height: number;
      expression: string;
      note: string;
      unit?: string;
      sourceRef?: ContentSourceRef;
      createdAt: number;
      updatedAt: number;
    };

export const DEFAULT_PAGE_ID = 'prototype-page-1';
export const DEFAULT_NOTEBOOK_ID = 'prototype-notebook-1';
export const DEFAULT_PAGE_WIDTH = 900;
export const DEFAULT_PAGE_HEIGHT = 1240;

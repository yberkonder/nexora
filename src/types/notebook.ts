export type PageTemplate = 'blank' | 'ruled' | 'grid' | 'dotted';

export interface NotebookPageMeta {
  id: string;
  notebookId: string;
  title: string;
  template: PageTemplate;
  width: number;
  height: number;
  updatedAt: number;
}

export const DEFAULT_PAGE_ID = 'prototype-page-1';
export const DEFAULT_NOTEBOOK_ID = 'prototype-notebook-1';
export const DEFAULT_PAGE_WIDTH = 900;
export const DEFAULT_PAGE_HEIGHT = 1240;

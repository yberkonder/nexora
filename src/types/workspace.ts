import type { ContentSourceRef } from './notebook';

export type WorkspaceDocType = 'pdf' | 'notebook';
export type WorkspaceLayoutMode = 'single' | 'split';

export interface WorkspaceDocRef {
  docType: WorkspaceDocType;
  docId: string;
  title: string;
  pageNumber?: number;
  pageId?: string;
  driveFileId?: string;
}

export interface WorkspaceTab {
  id: string;
  docType: WorkspaceDocType;
  docId: string;
  title: string;
  pageNumber: number;
  pageId?: string;
  zoom: number;
  rotation: number;
  lastOpenedAt: number;
}

export interface WorkspacePaneState {
  id: string;
  tabIds: string[];
  activeTabId: string | null;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  category: string;
  layout: WorkspaceLayoutMode;
  splitRatio: number;
  panes: WorkspacePaneState[];
  tabs: WorkspaceTab[];
  createdAt: number;
  updatedAt: number;
}

export interface TransferPayload {
  kind: 'text' | 'image' | 'table' | 'formula';
  text?: string;
  dataUrl?: string;
  rows?: string[][];
  expression?: string;
  note?: string;
  unit?: string;
  sourceRef: ContentSourceRef;
}

export const WORKSPACE_PRESET_CATEGORIES = [
  'Teknik Dokümantasyon',
  'CNC Çalışma Alanı',
  'Almanca Çalışma Alanı',
  'Akademik Araştırma',
  'Genel Notlar',
  'PDF İnceleme',
] as const;

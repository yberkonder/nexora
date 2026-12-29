import { create } from 'zustand';
import { DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID, type NotebookPageMeta, type NotebookRecord } from '../types/notebook';

interface NotebookState {
  activeNotebookId: string;
  activePageId: string;
  notebooks: NotebookRecord[];
  pages: NotebookPageMeta[];
  setActiveNotebook: (notebookId: string, pageId?: string) => void;
  setActivePageId: (pageId: string) => void;
  setNotebooks: (notebooks: NotebookRecord[]) => void;
  setPages: (pages: NotebookPageMeta[]) => void;
}

export const useNotebookStore = create<NotebookState>((set) => ({
  activeNotebookId: DEFAULT_NOTEBOOK_ID,
  activePageId: DEFAULT_PAGE_ID,
  notebooks: [],
  pages: [],

  setActiveNotebook: (activeNotebookId, pageId) =>
    set((state) => ({
      activeNotebookId,
      activePageId: pageId ?? state.activePageId,
    })),
  setActivePageId: (activePageId) => set({ activePageId }),
  setNotebooks: (notebooks) => set({ notebooks }),
  setPages: (pages) => set({ pages }),
}));

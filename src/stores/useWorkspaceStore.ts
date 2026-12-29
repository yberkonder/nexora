import { create } from 'zustand';
import type { ContentSourceRef } from '../types/notebook';
import type {
  TransferPayload,
  WorkspaceDocRef,
  WorkspaceLayoutMode,
  WorkspacePaneState,
  WorkspacePreset,
  WorkspaceTab,
} from '../types/workspace';
import { createId } from '../utils/id';

interface WorkspaceState {
  layout: WorkspaceLayoutMode;
  splitRatio: number;
  panes: WorkspacePaneState[];
  tabs: WorkspaceTab[];
  activePaneIndex: number;
  recentDocs: WorkspaceDocRef[];
  pendingTransfer: TransferPayload | null;
  hydrated: boolean;

  hydrate: (preset: WorkspacePreset | null) => void;
  setLayout: (layout: WorkspaceLayoutMode) => void;
  setSplitRatio: (ratio: number) => void;
  setActivePaneIndex: (idx: number) => void;
  openDocumentInPane: (paneIndex: number, doc: WorkspaceDocRef) => void;
  closeTab: (paneIndex: number, tabId: string) => void;
  setActiveTab: (paneIndex: number, tabId: string) => void;
  updateTabViewState: (
    tabId: string,
    partial: Partial<Pick<WorkspaceTab, 'pageNumber' | 'pageId' | 'zoom' | 'rotation' | 'title'>>
  ) => void;
  swapPanes: () => void;
  loadPreset: (preset: WorkspacePreset) => void;
  setPendingTransfer: (payload: TransferPayload | null) => void;
  navigateToSource: (ref: ContentSourceRef) => void;
}

const DEFAULT_PANES: WorkspacePaneState[] = [
  { id: 'pane-left', tabIds: [], activeTabId: null },
  { id: 'pane-right', tabIds: [], activeTabId: null },
];

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  layout: 'split',
  splitRatio: 0.5,
  panes: DEFAULT_PANES,
  tabs: [],
  activePaneIndex: 0,
  recentDocs: [],
  pendingTransfer: null,
  hydrated: false,

  hydrate: (preset) => {
    if (!preset) {
      set({ hydrated: true });
      return;
    }
    set({
      layout: preset.layout,
      splitRatio: Math.min(0.75, Math.max(0.25, preset.splitRatio || 0.5)),
      panes: preset.panes.length >= 2 ? preset.panes : DEFAULT_PANES,
      tabs: preset.tabs ?? [],
      hydrated: true,
    });
  },

  setLayout: (layout) => set({ layout }),
  setSplitRatio: (splitRatio) =>
    set({ splitRatio: Math.min(0.75, Math.max(0.25, splitRatio)) }),
  setActivePaneIndex: (activePaneIndex) => set({ activePaneIndex }),

  openDocumentInPane: (paneIndex, doc) => {
    const state = get();
    const safePaneIdx = Math.min(Math.max(0, paneIndex), state.panes.length - 1);
    const pane = state.panes[safePaneIdx];

    // Check if document is already open in this pane
    const existingTab = state.tabs.find(
      (t) => pane.tabIds.includes(t.id) && t.docType === doc.docType && t.docId === doc.docId
    );

    const recent = [
      doc,
      ...state.recentDocs.filter((r) => !(r.docType === doc.docType && r.docId === doc.docId)),
    ].slice(0, 10);

    if (existingTab) {
      const updatedTabs = state.tabs.map((t) =>
        t.id === existingTab.id
          ? {
              ...t,
              pageNumber: doc.pageNumber ?? t.pageNumber,
              pageId: doc.pageId ?? t.pageId,
              lastOpenedAt: Date.now(),
            }
          : t
      );
      const updatedPanes = state.panes.map((p, idx) =>
        idx === safePaneIdx ? { ...p, activeTabId: existingTab.id } : p
      );
      set({
        tabs: updatedTabs,
        panes: updatedPanes,
        activePaneIndex: safePaneIdx,
        recentDocs: recent,
      });
      return;
    }

    const newTab: WorkspaceTab = {
      id: createId('tab'),
      docType: doc.docType,
      docId: doc.docId,
      title: doc.title,
      pageNumber: doc.pageNumber ?? 1,
      pageId: doc.pageId,
      zoom: 1.15,
      rotation: 0,
      lastOpenedAt: Date.now(),
    };

    const updatedPanes = state.panes.map((p, idx) =>
      idx === safePaneIdx
        ? { ...p, tabIds: [...p.tabIds, newTab.id], activeTabId: newTab.id }
        : p
    );

    set({
      tabs: [...state.tabs, newTab],
      panes: updatedPanes,
      activePaneIndex: safePaneIdx,
      recentDocs: recent,
    });
  },

  closeTab: (paneIndex, tabId) => {
    const state = get();
    const updatedPanes = state.panes.map((p, idx) => {
      if (idx !== paneIndex) return p;
      const nextIds = p.tabIds.filter((id) => id !== tabId);
      const nextActive =
        p.activeTabId === tabId ? (nextIds[nextIds.length - 1] ?? null) : p.activeTabId;
      return { ...p, tabIds: nextIds, activeTabId: nextActive };
    });
    const usedIds = new Set(updatedPanes.flatMap((p) => p.tabIds));
    set({
      panes: updatedPanes,
      tabs: state.tabs.filter((t) => usedIds.has(t.id)),
    });
  },

  setActiveTab: (paneIndex, tabId) => {
    set((state) => ({
      activePaneIndex: paneIndex,
      panes: state.panes.map((p, idx) => (idx === paneIndex ? { ...p, activeTabId: tabId } : p)),
    }));
  },

  updateTabViewState: (tabId, partial) => {
    set((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, ...partial } : t)),
    }));
  },

  swapPanes: () => {
    set((state) => {
      if (state.panes.length < 2) return state;
      const next = [...state.panes];
      const temp = next[0];
      next[0] = next[1];
      next[1] = temp;
      return { panes: next };
    });
  },

  loadPreset: (preset) => {
    set({
      layout: preset.layout,
      splitRatio: Math.min(0.75, Math.max(0.25, preset.splitRatio || 0.5)),
      panes: preset.panes.length >= 2 ? preset.panes : DEFAULT_PANES,
      tabs: preset.tabs,
    });
  },

  setPendingTransfer: (pendingTransfer) => set({ pendingTransfer }),

  navigateToSource: (ref) => {
    const state = get();
    // Open source PDF/Notebook in pane 0 (or switch to split so both remain visible!)
    state.setLayout('split');
    state.openDocumentInPane(0, {
      docType: ref.sourceType,
      docId: ref.sourceId,
      title: ref.sourceTitle,
      pageNumber: ref.sourcePage ?? 1,
      driveFileId: ref.driveFileId,
    });
  },
}));

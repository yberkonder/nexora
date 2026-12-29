import { create } from 'zustand';
import type { NavSection, SaveStatus, ThemeMode } from '../types/navigation';
import type { PageTemplate } from '../types/notebook';

interface AppState {
  activeSection: NavSection;
  sidebarOpen: boolean;
  theme: ThemeMode;
  pageTemplate: PageTemplate;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  saveError: string | null;
  isOnline: boolean;
  googleClientId: string;
  googlePickerApiKey: string;
  aiProxyUrl: string;
  aiModel: string;
  translateProxyUrl: string;
  setActiveSection: (section: NavSection) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setTheme: (theme: ThemeMode) => void;
  setPageTemplate: (template: PageTemplate) => void;
  setSaveState: (status: SaveStatus, error?: string | null) => void;
  setIsOnline: (online: boolean) => void;
  setIntegrationSettings: (partial: {
    googleClientId?: string;
    googlePickerApiKey?: string;
    aiProxyUrl?: string;
    aiModel?: string;
    translateProxyUrl?: string;
  }) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeSection: 'notes',
  sidebarOpen: typeof window !== 'undefined' ? window.innerWidth > 900 : true,
  theme: 'light',
  pageTemplate: 'ruled',
  saveStatus: 'idle',
  lastSavedAt: null,
  saveError: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  googleClientId: '',
  googlePickerApiKey: '',
  aiProxyUrl: '',
  aiModel: '',
  translateProxyUrl: '',

  setActiveSection: (activeSection) => set({ activeSection }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    set({ theme });
  },
  setPageTemplate: (pageTemplate) => set({ pageTemplate }),
  setSaveState: (saveStatus, saveError = null) =>
    set((state) => ({
      saveStatus,
      saveError,
      lastSavedAt:
        saveStatus === 'saved' || saveStatus === 'offline-saved'
          ? Date.now()
          : state.lastSavedAt,
    })),
  setIsOnline: (isOnline) => set({ isOnline }),
  setIntegrationSettings: (partial) => set((state) => ({ ...state, ...partial })),
}));

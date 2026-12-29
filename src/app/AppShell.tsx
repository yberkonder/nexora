import React from 'react';
import {
  Activity,
  BookOpen,
  Columns2,
  FileOutput,
  FileText,
  FolderKanban,
  Layers,
  Moon,
  Network,
  NotebookPen,
  PanelLeft,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { NexoraLogo } from '../components/NexoraLogo';
import { SaveStatusBadge } from '../components/SaveStatusBadge';
import { useAppStore } from '../stores/useAppStore';
import { useStylusStore } from '../stores/useStylusStore';
import type { NavSection } from '../types/navigation';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof NotebookPen;
}> = [
  { id: 'workspace', label: 'Workspace', icon: Columns2 },
  { id: 'library', label: 'Library', icon: FolderKanban },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'pdf-center', label: 'PDF Center', icon: FileText },
  { id: 'batch', label: 'Batch', icon: Layers },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'export-center', label: 'Export', icon: FileOutput },
  { id: 'knowledge', label: 'Knowledge', icon: Network },
  { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
  { id: 'ai-assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  workspace: { title: 'Workspace', subtitle: 'Çoklu belge & bölünmüş ekran' },
  library: { title: 'Library', subtitle: 'Defterler & klasörler' },
  notes: { title: 'Notes', subtitle: 'Dijital Defter & Apple Pencil' },
  'pdf-center': { title: 'PDF Center', subtitle: 'PDF okuma, düzenleme & Drive' },
  batch: { title: 'Batch Processing', subtitle: 'Toplu PDF işlem merkezi' },
  search: { title: 'Advanced Search', subtitle: 'İndeksli içerik & anlamsal arama' },
  'export-center': { title: 'Export Center', subtitle: 'Dışa aktarma & ZIP yedekleme' },
  knowledge: { title: 'Knowledge Hub', subtitle: 'Arama, etiketler & bağlantılar' },
  dictionary: { title: 'Dictionary', subtitle: 'Yardımcı kelime arşivi' },
  'ai-assistant': { title: 'AI Assistant', subtitle: 'Kaynak gösterimli belge analizi' },
  settings: { title: 'Settings', subtitle: 'Tema, kalem, Drive & AI ayarları' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const activeSection = useAppStore((s) => s.activeSection);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const theme = useAppStore((s) => s.theme);
  const isOnline = useAppStore((s) => s.isOnline);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const setTheme = useAppStore((s) => s.setTheme);

  const showDiagnostics = useStylusStore((s) => s.showDiagnostics);
  const setShowDiagnostics = useStylusStore((s) => s.setShowDiagnostics);

  const currentMeta = SECTION_TITLES[activeSection];

  const handleSelectNav = (id: NavSection) => {
    setActiveSection(id);
    if (window.innerWidth <= 900) {
      setSidebarOpen(false);
    }
  };

  return (
    <div className={`nx-shell ${sidebarOpen ? '' : 'is-sidebar-hidden'}`}>
      <div
        className="nx-sidebar-backdrop"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className="nx-sidebar" aria-label="Ana navigasyon">
        <div className="nx-sidebar-brand">
          <div className="nx-brand-mark">
            <NexoraLogo size={30} />
            <div>
              <span>NEXORA</span>
              <span className="nx-brand-tagline">Think. Write. Understand.</span>
            </div>
          </div>
        </div>

        <nav className="nx-nav-list">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nx-nav-item ${activeSection === id ? 'is-active' : ''}`}
              onClick={() => handleSelectNav(id)}
              aria-current={activeSection === id ? 'page' : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="nx-sidebar-footer">
          <span>{isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}</span>
          <span>v1.0 · P1–P8</span>
        </div>
      </aside>

      <div className="nx-main">
        <header className="nx-topbar">
          <div className="nx-topbar-left">
            <button
              type="button"
              className={`nx-icon-btn ${sidebarOpen ? 'is-active' : ''}`}
              onClick={toggleSidebar}
              title={sidebarOpen ? 'Menüyü gizle' : 'Menüyü göster'}
              aria-label={sidebarOpen ? 'Menüyü gizle' : 'Menüyü göster'}
            >
              <PanelLeft size={18} />
            </button>
            <span className="nx-topbar-title">{currentMeta.title}</span>
            <span className="nx-topbar-subtitle">— {currentMeta.subtitle}</span>
          </div>

          <div className="nx-topbar-right">
            <SaveStatusBadge />
            {activeSection === 'notes' && (
              <button
                type="button"
                className={`nx-btn nx-btn-secondary ${showDiagnostics ? 'is-active' : ''}`}
                style={{
                  height: 32,
                  padding: '0 10px',
                  fontSize: 12,
                  borderColor: showDiagnostics ? 'var(--nx-accent)' : undefined,
                  color: showDiagnostics ? 'var(--nx-accent-text)' : undefined,
                }}
                onClick={() => setShowDiagnostics(!showDiagnostics)}
              >
                <Activity size={14} />
                <span>Tanılama</span>
              </button>
            )}
            <button
              type="button"
              className="nx-icon-btn"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
              aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
            >
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </header>

        <main className="nx-content">{children}</main>
      </div>
    </div>
  );
}

import { lazy, Suspense, useEffect, useRef } from 'react';
import { NotebookWorkspace } from '../features/notebook/NotebookWorkspace';
import { SettingsView } from '../features/settings/SettingsView';
import { loadUserSettings, saveUserSettings } from '../services/storage/settingsRepository';
import { useAppStore } from '../stores/useAppStore';
import { useStylusStore } from '../stores/useStylusStore';
import { AppShell } from './AppShell';

const WorkspaceView = lazy(() =>
  import('../features/workspace/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const KnowledgeHubView = lazy(() =>
  import('../features/knowledge/KnowledgeHubView').then((m) => ({ default: m.KnowledgeHubView }))
);
const LibraryView = lazy(() =>
  import('../features/library/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const PdfCenterView = lazy(() =>
  import('../features/pdf-center/PdfCenterView').then((m) => ({ default: m.PdfCenterView }))
);
const BatchProcessingView = lazy(() =>
  import('../features/batch/BatchProcessingView').then((m) => ({ default: m.BatchProcessingView }))
);
const AdvancedSearchView = lazy(() =>
  import('../features/search/AdvancedSearchView').then((m) => ({ default: m.AdvancedSearchView }))
);
const ExportCenterView = lazy(() =>
  import('../features/export-center/ExportCenterView').then((m) => ({ default: m.ExportCenterView }))
);
const DictionaryView = lazy(() =>
  import('../features/dictionary/DictionaryView').then((m) => ({ default: m.DictionaryView }))
);
const AiAssistantView = lazy(() =>
  import('../features/ai-assistant/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);

function SectionLoading() {
  return (
    <div style={{ padding: 32, textAlign: 'center', color: 'var(--nx-text-muted)', fontSize: 13.5 }}>
      Modül yükleniyor...
    </div>
  );
}

export function App() {
  const activeSection = useAppStore((s) => s.activeSection);
  const theme = useAppStore((s) => s.theme);
  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);
  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const translateProxyUrl = useAppStore((s) => s.translateProxyUrl);

  const setTheme = useAppStore((s) => s.setTheme);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const setIntegrationSettings = useAppStore((s) => s.setIntegrationSettings);

  const inputMode = useStylusStore((s) => s.inputMode);
  const palmRejection = useStylusStore((s) => s.palmRejection);
  const showDiagnostics = useStylusStore((s) => s.showDiagnostics);
  const setInputMode = useStylusStore((s) => s.setInputMode);
  const setPalmRejection = useStylusStore((s) => s.setPalmRejection);
  const setShowDiagnostics = useStylusStore((s) => s.setShowDiagnostics);

  const hydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    loadUserSettings().then((settings) => {
      if (!active) return;
      setTheme(settings.theme);
      setPageTemplate(settings.pageTemplate);
      setInputMode(settings.inputMode);
      setPalmRejection(settings.palmRejection);
      setShowDiagnostics(settings.showDiagnostics);
      setIntegrationSettings({
        googleClientId: settings.googleClientId,
        googlePickerApiKey: settings.googlePickerApiKey,
        aiProxyUrl: settings.aiProxyUrl,
        aiModel: settings.aiModel,
        translateProxyUrl: settings.translateProxyUrl,
      });
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [setTheme, setPageTemplate, setInputMode, setPalmRejection, setShowDiagnostics, setIntegrationSettings]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveUserSettings({
      theme,
      inputMode,
      palmRejection,
      pageTemplate,
      showDiagnostics,
      googleClientId,
      googlePickerApiKey,
      aiProxyUrl,
      aiModel,
      translateProxyUrl,
    }).catch(() => undefined);
  }, [
    theme,
    inputMode,
    palmRejection,
    pageTemplate,
    showDiagnostics,
    googleClientId,
    googlePickerApiKey,
    aiProxyUrl,
    aiModel,
    translateProxyUrl,
  ]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setIsOnline]);

  const renderSection = () => {
    switch (activeSection) {
      case 'workspace':
        return (
          <Suspense fallback={<SectionLoading />}>
            <WorkspaceView />
          </Suspense>
        );
      case 'library':
        return (
          <Suspense fallback={<SectionLoading />}>
            <LibraryView />
          </Suspense>
        );
      case 'notes':
        return <NotebookWorkspace />;
      case 'pdf-center':
        return (
          <Suspense fallback={<SectionLoading />}>
            <PdfCenterView />
          </Suspense>
        );
      case 'batch':
        return (
          <Suspense fallback={<SectionLoading />}>
            <BatchProcessingView />
          </Suspense>
        );
      case 'search':
        return (
          <Suspense fallback={<SectionLoading />}>
            <AdvancedSearchView />
          </Suspense>
        );
      case 'export-center':
        return (
          <Suspense fallback={<SectionLoading />}>
            <ExportCenterView />
          </Suspense>
        );
      case 'knowledge':
        return (
          <Suspense fallback={<SectionLoading />}>
            <KnowledgeHubView />
          </Suspense>
        );
      case 'dictionary':
        return (
          <Suspense fallback={<SectionLoading />}>
            <DictionaryView />
          </Suspense>
        );
      case 'ai-assistant':
        return (
          <Suspense fallback={<SectionLoading />}>
            <AiAssistantView />
          </Suspense>
        );
      case 'settings':
        return <SettingsView />;
    }
  };

  return <AppShell>{renderSection()}</AppShell>;
}

import { useEffect, useRef } from 'react';
import { AiAssistantView } from '../features/ai-assistant/AiAssistantView';
import { DictionaryView } from '../features/dictionary/DictionaryView';
import { LibraryView } from '../features/library/LibraryView';
import { NotebookWorkspace } from '../features/notebook/NotebookWorkspace';
import { PdfCenterView } from '../features/pdf-center/PdfCenterView';
import { SettingsView } from '../features/settings/SettingsView';
import { loadUserSettings, saveUserSettings } from '../services/storage/settingsRepository';
import { useAppStore } from '../stores/useAppStore';
import { useStylusStore } from '../stores/useStylusStore';
import { AppShell } from './AppShell';

export function App() {
  const activeSection = useAppStore((s) => s.activeSection);
  const theme = useAppStore((s) => s.theme);
  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setTheme = useAppStore((s) => s.setTheme);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const setIsOnline = useAppStore((s) => s.setIsOnline);

  const inputMode = useStylusStore((s) => s.inputMode);
  const palmRejection = useStylusStore((s) => s.palmRejection);
  const showDiagnostics = useStylusStore((s) => s.showDiagnostics);
  const setInputMode = useStylusStore((s) => s.setInputMode);
  const setPalmRejection = useStylusStore((s) => s.setPalmRejection);
  const setShowDiagnostics = useStylusStore((s) => s.setShowDiagnostics);

  const hydratedRef = useRef(false);

  // Hydrate persisted user preferences from IndexedDB
  useEffect(() => {
    let active = true;
    loadUserSettings().then((settings) => {
      if (!active) return;
      setTheme(settings.theme);
      setPageTemplate(settings.pageTemplate);
      setInputMode(settings.inputMode);
      setPalmRejection(settings.palmRejection);
      setShowDiagnostics(settings.showDiagnostics);
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [setTheme, setPageTemplate, setInputMode, setPalmRejection, setShowDiagnostics]);

  // Persist preference changes back to IndexedDB
  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveUserSettings({
      theme,
      inputMode,
      palmRejection,
      pageTemplate,
      showDiagnostics,
    }).catch(() => undefined);
  }, [theme, inputMode, palmRejection, pageTemplate, showDiagnostics]);

  // Track online / offline transitions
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
      case 'library':
        return <LibraryView />;
      case 'notes':
        return <NotebookWorkspace />;
      case 'pdf-center':
        return <PdfCenterView />;
      case 'dictionary':
        return <DictionaryView />;
      case 'ai-assistant':
        return <AiAssistantView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return <AppShell>{renderSection()}</AppShell>;
}

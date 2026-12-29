import { useEffect, useState } from 'react';
import { FileText, NotebookPen, Plus, X } from 'lucide-react';
import { googleDriveProvider } from '../../services/cloud-storage';
import { savePdfRecord } from '../../services/storage/pdfRepository';
import { useAppStore } from '../../stores/useAppStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';
import type { WorkspaceDocRef, WorkspaceTab } from '../../types/workspace';
import { NotebookWorkspace } from '../notebook/NotebookWorkspace';
import { PdfViewer } from '../pdf-center/PdfViewer';

interface WorkspacePaneProps {
  paneIndex: number;
  label: string;
  notebooks: NotebookRecord[];
  pdfs: PdfRecord[];
  onRefreshDocs: () => void;
}

export function WorkspacePane({
  paneIndex,
  label,
  notebooks,
  pdfs,
  onRefreshDocs,
}: WorkspacePaneProps) {
  const pane = useWorkspaceStore((s) => s.panes[paneIndex]);
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activePaneIndex = useWorkspaceStore((s) => s.activePaneIndex);
  const setActivePaneIndex = useWorkspaceStore((s) => s.setActivePaneIndex);
  const setActiveTab = useWorkspaceStore((s) => s.setActiveTab);
  const closeTab = useWorkspaceStore((s) => s.closeTab);
  const openDocumentInPane = useWorkspaceStore((s) => s.openDocumentInPane);
  const updateTabViewState = useWorkspaceStore((s) => s.updateTabViewState);
  const navigateToSource = useWorkspaceStore((s) => s.navigateToSource);

  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);

  const [showPicker, setShowPicker] = useState(false);
  const [pdfBytesMap, setPdfBytesMap] = useState<Record<string, ArrayBuffer>>({});
  const [loadingPdfId, setLoadingPdfId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const paneTabs: WorkspaceTab[] = pane
    ? pane.tabIds
        .map((id) => tabs.find((t) => t.id === id))
        .filter((t): t is WorkspaceTab => Boolean(t))
    : [];

  const activeTab = paneTabs.find((t) => t.id === pane?.activeTabId) ?? null;
  const activePdfRecord =
    activeTab?.docType === 'pdf' ? pdfs.find((p) => p.id === activeTab.docId) ?? null : null;

  // Load PDF bytes lazily when a PDF tab is active
  useEffect(() => {
    if (!activePdfRecord) return;
    if (pdfBytesMap[activePdfRecord.id]) return;

    let cancelled = false;
    setPdfError(null);

    if (activePdfRecord.source === 'local') {
      if (activePdfRecord.localBlob) {
        setPdfBytesMap((prev) => ({ ...prev, [activePdfRecord.id]: activePdfRecord.localBlob! }));
      } else {
        setPdfError('Yerel PDF içeriği bulunamadı.');
      }
      return;
    }

    if (!activePdfRecord.driveFileId) {
      setPdfError('Google Drive dosya kimliği eksik.');
      return;
    }

    setLoadingPdfId(activePdfRecord.id);
    googleDriveProvider.configure(googleClientId, googlePickerApiKey);
    googleDriveProvider
      .downloadFile(activePdfRecord.driveFileId)
      .then((bytes) => {
        if (cancelled) return;
        setPdfBytesMap((prev) => ({ ...prev, [activePdfRecord.id]: bytes }));
      })
      .catch((err) => {
        if (!cancelled) setPdfError(err instanceof Error ? err.message : 'PDF indirilemedi.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPdfId(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activePdfRecord, pdfBytesMap, googleClientId, googlePickerApiKey]);

  const handleSelectDoc = (doc: WorkspaceDocRef) => {
    openDocumentInPane(paneIndex, doc);
    setShowPicker(false);
  };

  const isFocused = activePaneIndex === paneIndex;

  return (
    <section
      onMouseDown={() => setActivePaneIndex(paneIndex)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        minHeight: 0,
        height: '100%',
        background: 'var(--nx-bg-app)',
        borderTop: isFocused ? '2px solid var(--nx-accent)' : '2px solid transparent',
      }}
      aria-label={label}
    >
      {/* Tab Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '5px 8px',
          background: 'var(--nx-bg-surface)',
          borderBottom: '1px solid var(--nx-border)',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        {paneTabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <div
              key={tab.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 30,
                padding: '0 6px 0 9px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: isActive ? 600 : 500,
                background: isActive ? 'var(--nx-accent-soft)' : 'var(--nx-bg-subtle)',
                color: isActive ? 'var(--nx-accent-text)' : 'var(--nx-text-secondary)',
                border: isActive ? '1px solid var(--nx-accent)' : '1px solid transparent',
                flexShrink: 0,
                maxWidth: 185,
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab(paneIndex, tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {tab.docType === 'pdf' ? <FileText size={13} /> : <NotebookPen size={13} />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{tab.title}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(paneIndex, tab.id);
                }}
                style={{ display: 'inline-flex', opacity: 0.7 }}
                aria-label={`${tab.title} sekmesini kapat`}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          className="nx-btn nx-btn-secondary"
          style={{ height: 30, fontSize: 11.5, padding: '0 8px', flexShrink: 0 }}
          onClick={() => setShowPicker((v) => !v)}
        >
          <Plus size={13} />
          <span>Belge Aç</span>
        </button>
      </div>

      {/* Quick Document Picker Dropdown */}
      {showPicker && (
        <div
          style={{
            padding: 10,
            background: 'var(--nx-bg-elevated)',
            borderBottom: '1px solid var(--nx-border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxHeight: 220,
            overflowY: 'auto',
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--nx-text-muted)' }}>
            DEFTERLER ({notebooks.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {notebooks.map((nb) => (
              <button
                key={nb.id}
                type="button"
                className="nx-btn nx-btn-secondary"
                style={{ height: 30, fontSize: 12 }}
                onClick={() =>
                  handleSelectDoc({
                    docType: 'notebook',
                    docId: nb.id,
                    title: nb.title,
                    pageId: nb.pageOrder[0],
                    pageNumber: 1,
                  })
                }
              >
                <NotebookPen size={13} />
                <span>{nb.title}</span>
              </button>
            ))}
          </div>

          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--nx-text-muted)', marginTop: 4 }}>
            PDF BELGELERİ ({pdfs.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {pdfs.length === 0 && (
              <span style={{ fontSize: 12, color: 'var(--nx-text-muted)' }}>
                Henüz PDF eklenmemiş. PDF Center üzerinden yerel veya Google Drive PDF ekleyebilirsiniz.
              </span>
            )}
            {pdfs.map((pdf) => (
              <button
                key={pdf.id}
                type="button"
                className="nx-btn nx-btn-secondary"
                style={{ height: 30, fontSize: 12 }}
                onClick={() =>
                  handleSelectDoc({
                    docType: 'pdf',
                    docId: pdf.id,
                    title: pdf.title,
                    pageNumber: 1,
                    driveFileId: pdf.driveFileId,
                  })
                }
              >
                <FileText size={13} />
                <span>{pdf.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Pane Content */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {!activeTab && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 24,
              color: 'var(--nx-text-muted)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--nx-text-secondary)' }}>
              {label}
            </div>
            <div style={{ fontSize: 12.5 }}>
              Aynı anda iki PDF, PDF + Defter veya iki farklı Defter açabilirsiniz.
            </div>
            <button
              type="button"
              className="nx-btn nx-btn-primary"
              onClick={() => setShowPicker(true)}
            >
              <Plus size={15} />
              <span>Belge Seç</span>
            </button>
          </div>
        )}

        {activeTab?.docType === 'notebook' && (
          <NotebookWorkspace
            key={activeTab.id}
            notebookId={activeTab.docId}
            initialPageId={activeTab.pageId}
            compact
            onOpenSource={(ref) => navigateToSource(ref)}
            onPageChange={(pageId, pageNumber) =>
              updateTabViewState(activeTab.id, { pageId, pageNumber })
            }
          />
        )}

        {activeTab?.docType === 'pdf' && loadingPdfId === activeTab.docId && (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--nx-accent-text)', fontSize: 13 }}>
            PDF yükleniyor...
          </div>
        )}

        {activeTab?.docType === 'pdf' && pdfError && (
          <div style={{ margin: 16, padding: 12, borderRadius: 10, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 12.5 }}>
            {pdfError}
          </div>
        )}

        {activeTab?.docType === 'pdf' && activePdfRecord && pdfBytesMap[activePdfRecord.id] && (
          <PdfViewer
            key={activeTab.id}
            record={activePdfRecord}
            pdfBytes={pdfBytesMap[activePdfRecord.id]}
            initialPage={activeTab.pageNumber}
            compact
            hideBackButton
            onBack={() => closeTab(paneIndex, activeTab.id)}
            onPageChange={(pageNumber) => updateTabViewState(activeTab.id, { pageNumber })}
            onUpdateRecord={(updated) => {
              void savePdfRecord(updated).then(onRefreshDocs);
            }}
          />
        )}
      </div>
    </section>
  );
}

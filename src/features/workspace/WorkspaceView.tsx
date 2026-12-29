import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Columns2,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import {
  ensureDefaultNotebook,
  listNotebooks,
} from '../../services/storage/notebookRepository';
import { listPdfs } from '../../services/storage/pdfRepository';
import {
  deleteWorkspacePreset,
  listWorkspacePresets,
  loadLastWorkspaceState,
  saveLastWorkspaceState,
  saveWorkspacePreset,
} from '../../services/storage/workspaceRepository';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';
import {
  WORKSPACE_PRESET_CATEGORIES,
  type WorkspacePreset,
} from '../../types/workspace';
import { createId } from '../../utils/id';
import { WorkspacePane } from './WorkspacePane';

export function WorkspaceView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef(false);

  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [pdfs, setPdfs] = useState<PdfRecord[]>([]);
  const [presets, setPresets] = useState<WorkspacePreset[]>([]);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetCategory, setPresetCategory] = useState<string>(WORKSPACE_PRESET_CATEGORIES[0]);

  const layout = useWorkspaceStore((s) => s.layout);
  const splitRatio = useWorkspaceStore((s) => s.splitRatio);
  const panes = useWorkspaceStore((s) => s.panes);
  const tabs = useWorkspaceStore((s) => s.tabs);
  const hydrated = useWorkspaceStore((s) => s.hydrated);

  const hydrate = useWorkspaceStore((s) => s.hydrate);
  const setLayout = useWorkspaceStore((s) => s.setLayout);
  const setSplitRatio = useWorkspaceStore((s) => s.setSplitRatio);
  const swapPanes = useWorkspaceStore((s) => s.swapPanes);
  const loadPreset = useWorkspaceStore((s) => s.loadPreset);
  const openDocumentInPane = useWorkspaceStore((s) => s.openDocumentInPane);

  const refreshDocs = useCallback(async () => {
    await ensureDefaultNotebook();
    const [nbList, pdfList, presetList] = await Promise.all([
      listNotebooks(),
      listPdfs(),
      listWorkspacePresets(),
    ]);
    setNotebooks(nbList);
    setPdfs(pdfList);
    setPresets(presetList);
    return { nbList, pdfList };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [{ nbList }] = await Promise.all([refreshDocs()]);
      if (!hydrated && active) {
        const last = await loadLastWorkspaceState();
        hydrate(last);
        if ((!last || last.tabs.length === 0) && nbList[0]) {
          openDocumentInPane(0, {
            docType: 'notebook',
            docId: nbList[0].id,
            title: nbList[0].title,
            pageId: nbList[0].pageOrder[0],
            pageNumber: 1,
          });
        }
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save last workspace state so reloading resumes exactly where user left off
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      void saveLastWorkspaceState({ layout, splitRatio, panes, tabs }).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(t);
  }, [hydrated, layout, splitRatio, panes, tabs]);

  const handleSplitterDown = (e: React.PointerEvent) => {
    draggingSplitRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleSplitterMove = (e: React.PointerEvent) => {
    if (!draggingSplitRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    setSplitRatio((e.clientX - rect.left) / rect.width);
  };

  const handleSplitterUp = () => {
    draggingSplitRef.current = false;
  };

  const handleSavePreset = async () => {
    const name = presetName.trim();
    if (!name) return;
    const now = Date.now();
    await saveWorkspacePreset({
      id: createId('ws'),
      name,
      category: presetCategory,
      layout,
      splitRatio,
      panes,
      tabs,
      createdAt: now,
      updatedAt: now,
    });
    setPresetName('');
    setShowPresetForm(false);
    setPresets(await listWorkspacePresets());
  };

  const handleDeletePreset = async (id: string) => {
    if (!window.confirm('Bu çalışma alanı ön ayarı silinsin mi?')) return;
    await deleteWorkspacePreset(id);
    setPresets(await listWorkspacePresets());
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {/* Workspace Control Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          padding: '6px 12px',
          background: 'var(--nx-bg-surface)',
          borderBottom: '1px solid var(--nx-border)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="nx-segmented">
            <button
              type="button"
              className={layout === 'single' ? 'is-active' : ''}
              onClick={() => setLayout('single')}
              title="Tek Panel"
            >
              <Square size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Tek
            </button>
            <button
              type="button"
              className={layout === 'split' ? 'is-active' : ''}
              onClick={() => setLayout('split')}
              title="Bölünmüş Ekran"
            >
              <Columns2 size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Bölünmüş
            </button>
          </div>
          {layout === 'split' && (
            <button
              type="button"
              className="nx-btn nx-btn-secondary"
              style={{ height: 30, fontSize: 12, padding: '0 9px' }}
              onClick={swapPanes}
              title="Panelleri değiştir"
            >
              <ArrowLeftRight size={14} />
              <span>Yer Değiştir</span>
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {presets.map((p) => (
            <div key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                style={{ height: 28, fontSize: 11.5, padding: '0 9px' }}
                onClick={() => loadPreset(p)}
                title={p.category}
              >
                <Bookmark size={13} />
                <span>{p.name}</span>
              </button>
              <button
                type="button"
                className="nx-icon-btn"
                style={{ width: 24, height: 24, color: 'var(--nx-danger)' }}
                onClick={() => void handleDeletePreset(p.id)}
                title="Ön ayarı sil"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            style={{ height: 28, fontSize: 11.5, padding: '0 10px' }}
            onClick={() => setShowPresetForm((v) => !v)}
          >
            <Save size={13} />
            <span>Alanı Kaydet</span>
          </button>
        </div>
      </div>

      {showPresetForm && (
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            padding: '8px 12px',
            background: 'var(--nx-bg-subtle)',
            borderBottom: '1px solid var(--nx-border)',
          }}
        >
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Çalışma alanı adı (ör. CNC Çalışma Alanı)"
            className="nx-mode-pill"
            style={{ height: 32, minWidth: 220, fontWeight: 400 }}
          />
          <select
            value={presetCategory}
            onChange={(e) => setPresetCategory(e.target.value)}
            className="nx-mode-pill"
            style={{ height: 32 }}
          >
            {WORKSPACE_PRESET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button type="button" className="nx-btn nx-btn-primary" style={{ height: 32 }} onClick={() => void handleSavePreset()}>
            Kaydet
          </button>
        </div>
      )}

      {/* Split / Single Panes Container */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          width: '100%',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: layout === 'split' ? `${splitRatio * 100}%` : '100%',
            minWidth: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <WorkspacePane
            paneIndex={0}
            label="Sol Panel"
            notebooks={notebooks}
            pdfs={pdfs}
            onRefreshDocs={() => void refreshDocs()}
          />
        </div>

        {layout === 'split' && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Panel genişlik ayırıcısı"
              onPointerDown={handleSplitterDown}
              onPointerMove={handleSplitterMove}
              onPointerUp={handleSplitterUp}
              style={{
                width: 8,
                cursor: 'col-resize',
                background: 'var(--nx-border)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                touchAction: 'none',
              }}
            >
              <div style={{ width: 2, height: 36, borderRadius: 2, background: 'var(--nx-text-muted)', opacity: 0.6 }} />
            </div>

            <div
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <WorkspacePane
                paneIndex={1}
                label="Sağ Panel"
                notebooks={notebooks}
                pdfs={pdfs}
                onRefreshDocs={() => void refreshDocs()}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

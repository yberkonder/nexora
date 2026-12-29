import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Plus,
  Shapes,
  Trash2,
  Type,
} from 'lucide-react';
import { useAutoSave } from '../../hooks/useAutoSave';
import {
  addNotebookPage,
  deleteNotebookPage,
  duplicateNotebookPage,
  ensureDefaultNotebook,
  listNotebookPages,
  loadPageElements,
  reorderNotebookPages,
  savePageElements,
  updatePageMeta,
} from '../../services/storage/notebookRepository';
import { loadPageStrokes } from '../../services/storage/strokeRepository';
import { useAppStore } from '../../stores/useAppStore';
import { useNotebookStore } from '../../stores/useNotebookStore';
import { useStylusStore } from '../../stores/useStylusStore';
import {
  DEFAULT_PAGE_HEIGHT,
  DEFAULT_PAGE_WIDTH,
  type NotebookPageMeta,
  type NotebookRecord,
  type PageElement,
  type ShapeKind,
} from '../../types/notebook';
import { createId } from '../../utils/id';
import { StylusDiagnosticsPanel } from '../stylus/components/StylusDiagnosticsPanel';
import { StylusToolbar } from '../stylus/components/StylusToolbar';
import { StylusCanvas, type StylusCanvasHandle } from '../stylus/engine/StylusCanvas';
import type { Stroke } from '../stylus/engine/types';
import { exportNotebookToPdf } from './exportNotebookPdf';
import { PageElementsLayer } from './PageElementsLayer';

export function NotebookWorkspace() {
  const canvasRef = useRef<StylusCanvasHandle | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const [notebook, setNotebook] = useState<NotebookRecord | null>(null);
  const [pages, setPages] = useState<NotebookPageMeta[]>([]);
  const [initialStrokes, setInitialStrokes] = useState<Stroke[]>([]);
  const [elements, setElements] = useState<PageElement[]>([]);
  const [editElementsMode, setEditElementsMode] = useState(false);
  const [showPageStrip, setShowPageStrip] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeNotebookId = useNotebookStore((s) => s.activeNotebookId);
  const activePageId = useNotebookStore((s) => s.activePageId);
  const setActiveNotebook = useNotebookStore((s) => s.setActiveNotebook);
  const setActivePageId = useNotebookStore((s) => s.setActivePageId);

  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const activeColor = useStylusStore((s) => s.color);
  const { scheduleSave, flush } = useAutoSave(activePageId);

  // Hydrate active notebook and pages
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await ensureDefaultNotebook(pageTemplate);
        if (!active) return;

        let targetNotebook = result.notebook;
        let targetPages = result.pages;

        if (activeNotebookId && activeNotebookId !== targetNotebook.id) {
          const pagesForSelected = await listNotebookPages(activeNotebookId);
          if (pagesForSelected.length > 0) {
            targetNotebook = { ...targetNotebook, id: activeNotebookId };
            targetPages = pagesForSelected;
          }
        }

        if (!active) return;
        setNotebook(targetNotebook);
        setPages(targetPages);
        const validPage = targetPages.find((p) => p.id === activePageId) ?? targetPages[0];
        if (validPage) {
          setActiveNotebook(targetNotebook.id, validPage.id);
          setPageTemplate(validPage.template);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Defter yüklenemedi.');
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotebookId]);

  // Load strokes + elements whenever activePageId changes
  useEffect(() => {
    let active = true;
    Promise.all([loadPageStrokes(activePageId), loadPageElements(activePageId)])
      .then(([loadedStrokes, loadedElements]) => {
        if (!active) return;
        setInitialStrokes(loadedStrokes);
        setElements(loadedElements);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Sayfa yüklenemedi.');
      });
    return () => {
      active = false;
    };
  }, [activePageId]);

  // Persist template change onto current page metadata
  const currentPage = pages.find((p) => p.id === activePageId) ?? null;
  useEffect(() => {
    if (!currentPage || currentPage.template === pageTemplate) return;
    const updated: NotebookPageMeta = { ...currentPage, template: pageTemplate, updatedAt: Date.now() };
    setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    void updatePageMeta(updated).catch(() => undefined);
  }, [pageTemplate, currentPage]);

  const handleStrokesChange = useCallback(
    (strokes: Stroke[]) => {
      scheduleSave(strokes);
    },
    [scheduleSave]
  );

  const handleElementsChange = (next: PageElement[]) => {
    setElements(next);
    void savePageElements(activePageId, next).catch(() => undefined);
  };

  const handleSwitchPage = async (nextPageId: string) => {
    if (nextPageId === activePageId) return;
    await flush();
    const target = pages.find((p) => p.id === nextPageId);
    setActivePageId(nextPageId);
    if (target) setPageTemplate(target.template);
  };

  const handleAddPage = async () => {
    if (!notebook) return;
    await flush();
    const { page } = await addNotebookPage(notebook.id, pageTemplate, activePageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    setActivePageId(page.id);
  };

  const handleDuplicatePage = async (pageId: string) => {
    if (!notebook) return;
    await flush();
    const { page } = await duplicateNotebookPage(notebook.id, pageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    setActivePageId(page.id);
  };

  const handleDeletePage = async (pageId: string) => {
    if (!notebook || pages.length <= 1) return;
    if (!window.confirm('Bu sayfa ve içindeki çizimler silinsin mi?')) return;
    await deleteNotebookPage(notebook.id, pageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    if (activePageId === pageId && updatedPages[0]) {
      setActivePageId(updatedPages[0].id);
      setPageTemplate(updatedPages[0].template);
    }
  };

  const handleMovePage = async (index: number, delta: -1 | 1) => {
    if (!notebook) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= pages.length) return;
    const next = [...pages];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setPages(next);
    await reorderNotebookPages(
      notebook.id,
      next.map((p) => p.id)
    );
  };

  const addTextBox = () => {
    const now = Date.now();
    const el: PageElement = {
      id: createId('el'),
      pageId: activePageId,
      type: 'text',
      x: 80,
      y: 120 + (elements.length % 5) * 30,
      width: 260,
      height: 84,
      content: '',
      color: activeColor,
      fontSize: 18,
      createdAt: now,
      updatedAt: now,
    };
    handleElementsChange([...elements, el]);
    setEditElementsMode(true);
  };

  const addShape = (shapeKind: ShapeKind) => {
    const now = Date.now();
    const el: PageElement = {
      id: createId('el'),
      pageId: activePageId,
      type: 'shape',
      shapeKind,
      x: 120,
      y: 160 + (elements.length % 5) * 28,
      width: shapeKind === 'line' || shapeKind === 'arrow' ? 180 : 160,
      height: shapeKind === 'arrow' ? 40 : 110,
      color: activeColor,
      strokeWidth: 3,
      createdAt: now,
      updatedAt: now,
    };
    handleElementsChange([...elements, el]);
    setEditElementsMode(true);
    setShapeMenuOpen(false);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const now = Date.now();
      const el: PageElement = {
        id: createId('el'),
        pageId: activePageId,
        type: 'image',
        x: 90,
        y: 140,
        width: 280,
        height: 220,
        dataUrl: reader.result,
        createdAt: now,
        updatedAt: now,
      };
      handleElementsChange([...elements, el]);
      setEditElementsMode(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportPdf = async () => {
    if (!notebook || pages.length === 0) return;
    setExporting(true);
    try {
      await flush();
      await exportNotebookToPdf(notebook, pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  };

  const currentIdx = pages.findIndex((p) => p.id === activePageId);

  const extraControls = (
    <div className="nx-toolbar-group" style={{ position: 'relative' }}>
      <button type="button" className="nx-icon-btn" onClick={addTextBox} title="Metin kutusu ekle" aria-label="Metin kutusu ekle">
        <Type size={16} />
      </button>
      <button
        type="button"
        className={`nx-icon-btn ${shapeMenuOpen ? 'is-active' : ''}`}
        onClick={() => setShapeMenuOpen((v) => !v)}
        title="Şekil / ok ekle"
        aria-label="Şekil veya ok ekle"
      >
        <Shapes size={16} />
      </button>
      {shapeMenuOpen && (
        <div
          className="nx-card"
          style={{
            position: 'absolute',
            top: 42,
            left: 0,
            padding: 6,
            display: 'flex',
            gap: 4,
            zIndex: 50,
            boxShadow: 'var(--nx-shadow-md)',
          }}
        >
          <button type="button" className="nx-tool-btn" onClick={() => addShape('rect')}>Kare</button>
          <button type="button" className="nx-tool-btn" onClick={() => addShape('ellipse')}>Elips</button>
          <button type="button" className="nx-tool-btn" onClick={() => addShape('line')}>Çizgi</button>
          <button type="button" className="nx-tool-btn" onClick={() => addShape('arrow')}>Ok</button>
        </div>
      )}
      <button
        type="button"
        className="nx-icon-btn"
        onClick={() => imageInputRef.current?.click()}
        title="Görsel ekle"
        aria-label="Görsel ekle"
      >
        <ImageIcon size={16} />
      </button>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleImagePick}
      />
      <button
        type="button"
        className={`nx-icon-btn ${editElementsMode ? 'is-active' : ''}`}
        onClick={() => setEditElementsMode((v) => !v)}
        title={editElementsMode ? 'Kalem çizimine dön' : 'Metin/şekil/görsel düzenle'}
        aria-label="Öğe düzenleme modu"
      >
        <MousePointerClick size={16} />
      </button>
      <button
        type="button"
        className={`nx-icon-btn ${showPageStrip ? 'is-active' : ''}`}
        onClick={() => setShowPageStrip((v) => !v)}
        title="Sayfaları göster"
        aria-label="Sayfa yöneticisi"
      >
        <Layers size={16} />
      </button>
      <button
        type="button"
        className="nx-icon-btn"
        onClick={handleExportPdf}
        disabled={exporting}
        title="PDF olarak dışa aktar"
        aria-label="PDF olarak dışa aktar"
      >
        <Download size={16} />
      </button>
    </div>
  );

  return (
    <div className="nx-notebook">
      <StylusToolbar
        onUndo={() => canvasRef.current?.undo()}
        onRedo={() => canvasRef.current?.redo()}
        onClearPage={() => canvasRef.current?.clearPage()}
        selectedCount={selectedCount}
        onDeleteSelected={() => canvasRef.current?.deleteSelected()}
        extraControls={extraControls}
      />

      {showPageStrip && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            overflowX: 'auto',
            borderBottom: '1px solid var(--nx-border)',
            background: 'var(--nx-bg-surface)',
          }}
        >
          {pages.map((p, idx) => (
            <div
              key={p.id}
              className={`nx-card`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 8px',
                borderColor: p.id === activePageId ? 'var(--nx-accent)' : undefined,
                background: p.id === activePageId ? 'var(--nx-accent-soft)' : undefined,
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                style={{ fontSize: 12, fontWeight: 600, padding: '2px 6px' }}
                onClick={() => void handleSwitchPage(p.id)}
              >
                {idx + 1}. {p.title}
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleMovePage(idx, -1)} disabled={idx === 0} title="Sola taşı">
                <ArrowLeft size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleMovePage(idx, 1)} disabled={idx === pages.length - 1} title="Sağa taşı">
                <ArrowRight size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleDuplicatePage(p.id)} title="Çoğalt">
                <Copy size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleDeletePage(p.id)} disabled={pages.length <= 1} title="Sil">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            style={{ height: 30, fontSize: 12, flexShrink: 0 }}
            onClick={() => void handleAddPage()}
          >
            <Plus size={14} />
            <span>Yeni Sayfa</span>
          </button>
        </div>
      )}

      {error && (
        <div
          style={{
            margin: '0 16px 8px',
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--nx-danger-soft)',
            color: 'var(--nx-danger)',
            fontSize: 12.5,
          }}
          role="alert"
        >
          {error}
        </div>
      )}

      {pages.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 10,
            fontSize: 11.5,
            color: 'var(--nx-text-muted)',
            paddingBottom: 4,
          }}
        >
          <span>{notebook?.title ?? 'Defter'}</span>
          <span>•</span>
          <span>
            Sayfa {Math.max(1, currentIdx + 1)} / {pages.length}
          </span>
          {editElementsMode && (
            <span className="nx-badge nx-badge-accent" style={{ height: 18, fontSize: 10 }}>
              Öğe Düzenleme Açık
            </span>
          )}
        </div>
      )}

      <div className="nx-stage">
        <div style={{ position: 'relative', width: DEFAULT_PAGE_WIDTH, height: DEFAULT_PAGE_HEIGHT }}>
          <StylusCanvas
            ref={canvasRef}
            pageId={activePageId}
            width={DEFAULT_PAGE_WIDTH}
            height={DEFAULT_PAGE_HEIGHT}
            template={pageTemplate}
            initialStrokes={initialStrokes}
            onStrokesChange={handleStrokesChange}
            onSelectionChange={setSelectedCount}
            disabled={editElementsMode}
          />
          <PageElementsLayer
            elements={elements}
            interactive={editElementsMode}
            onChange={handleElementsChange}
          />
        </div>
      </div>

      <StylusDiagnosticsPanel />
    </div>
  );
}

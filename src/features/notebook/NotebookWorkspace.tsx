import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Plus,
  Shapes,
  Sigma,
  Table2,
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
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import {
  DEFAULT_PAGE_HEIGHT,
  DEFAULT_PAGE_WIDTH,
  type ContentSourceRef,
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
import {
  createElementFromTransfer,
  NEXORA_TRANSFER_MIME,
  parseTransferPayload,
} from '../workspace/transfer';
import { exportNotebookToPdf } from './exportNotebookPdf';
import { PageElementsLayer } from './PageElementsLayer';

interface NotebookWorkspaceProps {
  notebookId?: string;
  initialPageId?: string;
  compact?: boolean;
  onOpenSource?: (ref: ContentSourceRef) => void;
  onPageChange?: (pageId: string, pageNumber: number) => void;
}

export function NotebookWorkspace({
  notebookId: propNotebookId,
  initialPageId: propPageId,
  compact = false,
  onOpenSource,
  onPageChange,
}: NotebookWorkspaceProps = {}) {
  const canvasRef = useRef<StylusCanvasHandle | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const [notebook, setNotebook] = useState<NotebookRecord | null>(null);
  const [pages, setPages] = useState<NotebookPageMeta[]>([]);
  const [localPageId, setLocalPageId] = useState<string | null>(propPageId ?? null);
  const [initialStrokes, setInitialStrokes] = useState<Stroke[]>([]);
  const [elements, setElements] = useState<PageElement[]>([]);
  const [editElementsMode, setEditElementsMode] = useState(false);
  const [showPageStrip, setShowPageStrip] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storeNotebookId = useNotebookStore((s) => s.activeNotebookId);
  const storePageId = useNotebookStore((s) => s.activePageId);
  const setActiveNotebook = useNotebookStore((s) => s.setActiveNotebook);
  const setStorePageId = useNotebookStore((s) => s.setActivePageId);

  const targetNotebookId = propNotebookId ?? storeNotebookId;
  const activePageId = propNotebookId
    ? (localPageId ?? propPageId ?? pages[0]?.id ?? storePageId)
    : storePageId;

  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const activeColor = useStylusStore((s) => s.color);
  const pendingTransfer = useWorkspaceStore((s) => s.pendingTransfer);
  const setPendingTransfer = useWorkspaceStore((s) => s.setPendingTransfer);
  const navigateToSource = useWorkspaceStore((s) => s.navigateToSource);
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  const { scheduleSave, flush } = useAutoSave(activePageId);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await ensureDefaultNotebook(pageTemplate);
        if (!active) return;

        let targetNotebook = result.notebook;
        let targetPages = result.pages;

        if (targetNotebookId && targetNotebookId !== targetNotebook.id) {
          const pagesForSelected = await listNotebookPages(targetNotebookId);
          if (pagesForSelected.length > 0) {
            targetNotebook = { ...targetNotebook, id: targetNotebookId };
            targetPages = pagesForSelected;
          }
        }

        if (!active) return;
        setNotebook(targetNotebook);
        setPages(targetPages);
        const validPage =
          targetPages.find((p) => p.id === (propPageId ?? activePageId)) ?? targetPages[0];
        if (validPage) {
          if (propNotebookId) {
            setLocalPageId(validPage.id);
          } else {
            setActiveNotebook(targetNotebook.id, validPage.id);
          }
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
  }, [targetNotebookId]);

  useEffect(() => {
    if (!activePageId) return;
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

  const currentPage = pages.find((p) => p.id === activePageId) ?? null;
  const effectiveTemplate = propNotebookId ? (currentPage?.template ?? 'ruled') : pageTemplate;

  useEffect(() => {
    if (propNotebookId || !currentPage || currentPage.template === pageTemplate) return;
    const updated: NotebookPageMeta = {
      ...currentPage,
      template: pageTemplate,
      updatedAt: Date.now(),
    };
    setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    void updatePageMeta(updated).catch(() => undefined);
  }, [propNotebookId, pageTemplate, currentPage]);

  const handleStrokesChange = useCallback(
    (strokes: Stroke[]) => {
      scheduleSave(strokes);
    },
    [scheduleSave]
  );

  const handleElementsChange = useCallback(
    (next: PageElement[]) => {
      setElements(next);
      void savePageElements(activePageId, next).catch(() => undefined);
    },
    [activePageId]
  );

  const handleOpenSource = useCallback(
    (ref: ContentSourceRef) => {
      if (onOpenSource) {
        onOpenSource(ref);
      } else {
        navigateToSource(ref);
        setActiveSection('workspace');
      }
    },
    [onOpenSource, navigateToSource, setActiveSection]
  );

  const handleSwitchPage = async (nextPageId: string) => {
    if (nextPageId === activePageId) return;
    await flush();
    const targetIdx = pages.findIndex((p) => p.id === nextPageId);
    const target = pages[targetIdx];
    if (propNotebookId) {
      setLocalPageId(nextPageId);
    } else {
      setStorePageId(nextPageId);
      if (target) setPageTemplate(target.template);
    }
    onPageChange?.(nextPageId, Math.max(1, targetIdx + 1));
  };

  const handleAddPage = async () => {
    if (!notebook) return;
    await flush();
    const { page } = await addNotebookPage(notebook.id, effectiveTemplate, activePageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    if (propNotebookId) setLocalPageId(page.id);
    else setStorePageId(page.id);
  };

  const handleDuplicatePage = async (pageId: string) => {
    if (!notebook) return;
    await flush();
    const { page } = await duplicateNotebookPage(notebook.id, pageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    if (propNotebookId) setLocalPageId(page.id);
    else setStorePageId(page.id);
  };

  const handleDeletePage = async (pageId: string) => {
    if (!notebook || pages.length <= 1) return;
    if (!window.confirm('Bu sayfa ve içindeki çizimler silinsin mi?')) return;
    await deleteNotebookPage(notebook.id, pageId);
    const updatedPages = await listNotebookPages(notebook.id);
    setPages(updatedPages);
    if (activePageId === pageId && updatedPages[0]) {
      if (propNotebookId) setLocalPageId(updatedPages[0].id);
      else {
        setStorePageId(updatedPages[0].id);
        setPageTemplate(updatedPages[0].template);
      }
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
      width: 280,
      height: 84,
      content: '',
      color: activeColor,
      fontSize: 16,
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

  const addTable = () => {
    const now = Date.now();
    const el: PageElement = {
      id: createId('el'),
      pageId: activePageId,
      type: 'table',
      x: 60,
      y: 140 + (elements.length % 4) * 32,
      width: 420,
      height: 120,
      rows: [
        ['Parametre', 'Değer', 'Birim'],
        ['Örn. Çap (D)', '', 'mm'],
        ['Devir (n)', '', 'dev/dk'],
      ],
      createdAt: now,
      updatedAt: now,
    };
    handleElementsChange([...elements, el]);
    setEditElementsMode(true);
  };

  const addFormula = () => {
    const now = Date.now();
    const el: PageElement = {
      id: createId('el'),
      pageId: activePageId,
      type: 'formula',
      x: 60,
      y: 160 + (elements.length % 4) * 32,
      width: 340,
      height: 98,
      expression: 'Vc = (π · D · n) / 1000',
      note: 'Kesme hızı hesabı',
      unit: 'm/dk',
      createdAt: now,
      updatedAt: now,
    };
    handleElementsChange([...elements, el]);
    setEditElementsMode(true);
  };

  const handlePasteTransfer = () => {
    if (!pendingTransfer) return;
    const newEl = createElementFromTransfer(
      pendingTransfer,
      activePageId,
      64,
      96 + (elements.length % 6) * 28,
      activeColor
    );
    handleElementsChange([...elements, newEl]);
    setPendingTransfer(null);
    setEditElementsMode(true);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const rect = e.currentTarget.getBoundingClientRect();
    const dropX = Math.max(20, e.clientX - rect.left);
    const dropY = Math.max(20, e.clientY - rect.top);

    const nexoraRaw = e.dataTransfer.getData(NEXORA_TRANSFER_MIME);
    if (nexoraRaw) {
      const payload = parseTransferPayload(nexoraRaw);
      if (payload) {
        const el = createElementFromTransfer(payload, activePageId, dropX, dropY, activeColor);
        handleElementsChange([...elements, el]);
        setEditElementsMode(true);
        return;
      }
    }

    const plainText = e.dataTransfer.getData('text/plain');
    if (plainText?.trim()) {
      const now = Date.now();
      handleElementsChange([
        ...elements,
        {
          id: createId('el'),
          pageId: activePageId,
          type: 'text',
          x: dropX,
          y: dropY,
          width: 300,
          height: 96,
          content: plainText.trim(),
          color: activeColor,
          fontSize: 15,
          createdAt: now,
          updatedAt: now,
        },
      ]);
      setEditElementsMode(true);
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const now = Date.now();
      handleElementsChange([
        ...elements,
        {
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
        },
      ]);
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
      <button type="button" className="nx-icon-btn" onClick={addTextBox} title="Metin kutusu ekle">
        <Type size={16} />
      </button>
      <button type="button" className="nx-icon-btn" onClick={addTable} title="Tablo ekle">
        <Table2 size={16} />
      </button>
      <button type="button" className="nx-icon-btn" onClick={addFormula} title="Formül / Ölçüm notu ekle">
        <Sigma size={16} />
      </button>
      <button
        type="button"
        className={`nx-icon-btn ${shapeMenuOpen ? 'is-active' : ''}`}
        onClick={() => setShapeMenuOpen((v) => !v)}
        title="Şekil / ok ekle"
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
        title={editElementsMode ? 'Kalem çizimine dön' : 'Öğe düzenle'}
      >
        <MousePointerClick size={16} />
      </button>
      <button
        type="button"
        className={`nx-icon-btn ${showPageStrip ? 'is-active' : ''}`}
        onClick={() => setShowPageStrip((v) => !v)}
        title="Sayfalar"
      >
        <Layers size={16} />
      </button>
      <button
        type="button"
        className="nx-icon-btn"
        onClick={handleExportPdf}
        disabled={exporting}
        title="PDF olarak dışa aktar"
      >
        <Download size={16} />
      </button>
      {pendingTransfer && (
        <button
          type="button"
          className="nx-btn nx-btn-primary"
          style={{ height: 30, fontSize: 11.5, padding: '0 9px' }}
          onClick={handlePasteTransfer}
        >
          <ClipboardPaste size={13} />
          <span>Yapıştır</span>
        </button>
      )}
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
        showTemplates={!propNotebookId}
        extraControls={extraControls}
      />

      {showPageStrip && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            overflowX: 'auto',
            borderBottom: '1px solid var(--nx-border)',
            background: 'var(--nx-bg-surface)',
          }}
        >
          {pages.map((p, idx) => (
            <div
              key={p.id}
              className="nx-card"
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
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleMovePage(idx, -1)} disabled={idx === 0}>
                <ArrowLeft size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleMovePage(idx, 1)} disabled={idx === pages.length - 1}>
                <ArrowRight size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleDuplicatePage(p.id)}>
                <Copy size={12} />
              </button>
              <button type="button" className="nx-icon-btn" style={{ width: 22, height: 22 }} onClick={() => void handleDeletePage(p.id)} disabled={pages.length <= 1}>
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
            <span>Sayfa</span>
          </button>
        </div>
      )}

      {error && (
        <div
          style={{
            margin: '0 12px 6px',
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--nx-danger-soft)',
            color: 'var(--nx-danger)',
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}

      {!compact && pages.length > 0 && (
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

      <div
        className="nx-stage"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        style={{
          outline: dragOver ? '2.5px dashed var(--nx-accent)' : 'none',
          outlineOffset: -6,
        }}
      >
        <div style={{ position: 'relative', width: DEFAULT_PAGE_WIDTH, height: DEFAULT_PAGE_HEIGHT }}>
          <StylusCanvas
            ref={canvasRef}
            pageId={activePageId}
            width={DEFAULT_PAGE_WIDTH}
            height={DEFAULT_PAGE_HEIGHT}
            template={effectiveTemplate}
            initialStrokes={initialStrokes}
            onStrokesChange={handleStrokesChange}
            onSelectionChange={setSelectedCount}
            disabled={editElementsMode}
          />
          <PageElementsLayer
            elements={elements}
            interactive={editElementsMode}
            onChange={handleElementsChange}
            onOpenSource={handleOpenSource}
          />
        </div>
      </div>

      {!compact && <StylusDiagnosticsPanel />}
    </div>
  );
}

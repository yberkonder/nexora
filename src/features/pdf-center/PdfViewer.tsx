import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  Languages,
  Plus,
  RotateCw,
  ScanText,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { tesseractOcrProvider } from '../../services/ocr/tesseractOcr';
import type { OcrWordBox } from '../../services/ocr/index';
import {
  loadPdfPageAnnotation,
  savePdfPageAnnotation,
} from '../../services/storage/pdfRepository';
import { translateText } from '../../services/translation/translationService';
import { useAppStore } from '../../stores/useAppStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { TranslationResult } from '../../types/dictionary';
import type { PdfNote, PdfPageAnnotation, PdfRecord } from '../../types/pdf';
import type { TransferPayload } from '../../types/workspace';
import { createId } from '../../utils/id';
import { AiStudyDrawer } from '../ai-assistant/AiStudyDrawer';
import { TranslateCard } from '../smart-translate/TranslateCard';
import { StylusDiagnosticsPanel } from '../stylus/components/StylusDiagnosticsPanel';
import { StylusToolbar } from '../stylus/components/StylusToolbar';
import { StylusCanvas, type StylusCanvasHandle } from '../stylus/engine/StylusCanvas';
import type { Stroke } from '../stylus/engine/types';
import { NEXORA_TRANSFER_MIME, serializeTransferPayload } from '../workspace/transfer';
import { exportAnnotatedPdf } from './exportAnnotatedPdf';
import { extractPageTextSpans, loadPdfDocument, type TextSpanItem } from './pdfLoader';

interface PdfViewerProps {
  record: PdfRecord;
  pdfBytes: ArrayBuffer;
  onBack: () => void;
  onUpdateRecord: (updated: PdfRecord) => void;
  onBackupAnnotationsToDrive?: () => void;
  initialPage?: number;
  compact?: boolean;
  hideBackButton?: boolean;
  onPageChange?: (pageNumber: number) => void;
  onTransferContent?: (payload: TransferPayload) => void;
}

export function PdfViewer({
  record,
  pdfBytes,
  onBack,
  onUpdateRecord,
  onBackupAnnotationsToDrive,
  initialPage,
  compact = false,
  hideBackButton = false,
  onPageChange,
  onTransferContent,
}: PdfViewerProps) {
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stylusRef = useRef<StylusCanvasHandle | null>(null);
  const ocrCacheRef = useRef<Map<number, OcrWordBox[]>>(new Map());

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageIdx, setPageIdx] = useState(Math.max(0, (initialPage ?? 1) - 1));
  const [scale, setScale] = useState(compact ? 1.0 : 1.25);
  const [pageSize, setPageSize] = useState({ width: 760, height: 1020 });
  const [textSpans, setTextSpans] = useState<TextSpanItem[]>([]);
  const [ocrWords, setOcrWords] = useState<OcrWordBox[]>([]);
  const [ocrLoading, setOcrLoading] = useState(false);

  const [annotation, setAnnotation] = useState<PdfPageAnnotation>({
    id: `${record.id}::p1`,
    pdfId: record.id,
    pageNumber: 1,
    strokes: [],
    highlights: [],
    notes: [],
    updatedAt: Date.now(),
  });
  const [selectedStrokesCount, setSelectedStrokesCount] = useState(0);
  const [smartTranslateActive, setSmartTranslateActive] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [translateLoading, setTranslateLoading] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translationResult, setTranslationResult] = useState<TranslationResult | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [transferToast, setTransferToast] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<number[]>([]);
  const [searching, setSearching] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const translateProxyUrl = useAppStore((s) => s.translateProxyUrl);
  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const setPendingTransfer = useWorkspaceStore((s) => s.setPendingTransfer);

  const virtualPages =
    record.virtualPages && record.virtualPages.length > 0
      ? record.virtualPages
      : Array.from({ length: Math.max(1, record.pageCount || 1) }, (_, i) => i + 1);

  const activeOrigPage = virtualPages[pageIdx] ?? 1;
  const activeRotation = record.rotations?.[pageIdx] ?? 0;
  const annPageNumber = pageIdx + 1;

  // Sync external initialPage updates (e.g., jumping from a source link or search result)
  useEffect(() => {
    if (initialPage && initialPage >= 1 && initialPage <= virtualPages.length) {
      setPageIdx(initialPage - 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPage, record.id]);

  useEffect(() => {
    onPageChange?.(annPageNumber);
  }, [annPageNumber, onPageChange]);

  useEffect(() => {
    let active = true;
    loadPdfDocument(pdfBytes)
      .then((doc) => {
        if (!active) return;
        setPdfDoc(doc);
        if (!record.pageCount || record.pageCount !== doc.numPages) {
          onUpdateRecord({
            ...record,
            pageCount: doc.numPages,
            virtualPages:
              record.virtualPages && record.virtualPages.length > 0
                ? record.virtualPages
                : Array.from({ length: doc.numPages }, (_, i) => i + 1),
          });
        }
      })
      .catch((err) => {
        if (active) setViewerError(err instanceof Error ? err.message : 'PDF açılamadı.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfBytes]);

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;

    const render = async () => {
      if (activeOrigPage === 0) {
        const canvas = pdfCanvasRef.current;
        if (canvas) {
          canvas.width = 760;
          canvas.height = 1020;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
        }
        setPageSize({ width: 760, height: 1020 });
        setTextSpans([]);
        setOcrWords([]);
        return;
      }

      const page = await pdfDoc.getPage(activeOrigPage);
      if (cancelled) return;
      const viewport = page.getViewport({ scale, rotation: activeRotation });
      const canvas = pdfCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewport.width * dpr);
      canvas.height = Math.round(viewport.height * dpr);
      canvas.style.width = `${Math.round(viewport.width)}px`;
      canvas.style.height = `${Math.round(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      if (cancelled) return;

      setPageSize({ width: Math.round(viewport.width), height: Math.round(viewport.height) });
      const spans = await extractPageTextSpans(pdfDoc, activeOrigPage, scale, activeRotation);
      if (!cancelled) {
        setTextSpans(spans.items);
        setOcrWords(ocrCacheRef.current.get(activeOrigPage) ?? []);
      }
    };

    render().catch((err) => {
      if (!cancelled) setViewerError(err instanceof Error ? err.message : 'Sayfa çizilemedi.');
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, activeOrigPage, scale, activeRotation]);

  useEffect(() => {
    let active = true;
    loadPdfPageAnnotation(record.id, annPageNumber).then((ann) => {
      if (active) setAnnotation(ann);
    });
    return () => {
      active = false;
    };
  }, [record.id, annPageNumber]);

  const persistAnnotation = useCallback((next: PdfPageAnnotation) => {
    setAnnotation(next);
    void savePdfPageAnnotation(next).catch(() => undefined);
  }, []);

  const handleStrokesChange = useCallback(
    (strokes: Stroke[]) => {
      persistAnnotation({ ...annotation, strokes });
    },
    [annotation, persistAnnotation]
  );

  const buildSourceRef = () => ({
    sourceType: 'pdf' as const,
    sourceId: record.id,
    sourceTitle: record.title,
    sourcePage: annPageNumber,
    driveFileId: record.driveFileId,
    copiedAt: Date.now(),
  });

  const emitTransfer = (payload: TransferPayload, message: string) => {
    setPendingTransfer(payload);
    onTransferContent?.(payload);
    setTransferToast(message);
    window.setTimeout(() => setTransferToast(null), 2400);
  };

  const handleSnapshotPageToTransfer = () => {
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    emitTransfer(
      {
        kind: 'image',
        dataUrl,
        sourceRef: buildSourceRef(),
      },
      'Sayfa görseli aktarıma hazırlandı — Defterde "Yapıştır" deyin.'
    );
  };

  const handleSendTextToTransfer = () => {
    if (!selectedText.trim()) return;
    emitTransfer(
      {
        kind: 'text',
        text: selectedText.trim(),
        sourceRef: buildSourceRef(),
      },
      'Seçili metin aktarıma hazırlandı — Defterde "Yapıştır" deyin.'
    );
  };

  const runTranslate = async (wordOrPhrase: string, context?: string) => {
    const clean = wordOrPhrase.trim();
    if (!clean) return;
    setTranslateError(null);
    setTranslationResult(null);
    setTranslateLoading(true);
    try {
      const res = await translateText({
        text: clean,
        context,
        sourceLang: 'de',
        targetLang: 'tr',
        translateProxyUrl,
        aiProxyUrl,
        aiModel,
      });
      setTranslationResult(res);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Çeviri hatası.');
    } finally {
      setTranslateLoading(false);
    }
  };

  const handleRunOcr = async () => {
    if (!pdfCanvasRef.current || activeOrigPage === 0) return;
    setOcrLoading(true);
    try {
      const words = await tesseractOcrProvider.recognizePage(pdfCanvasRef.current, 'deu+eng');
      ocrCacheRef.current.set(activeOrigPage, words);
      setOcrWords(words);
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'OCR başarısız oldu.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleAddNote = () => {
    const text = window.prompt('PDF notu:');
    if (!text?.trim()) return;
    const note: PdfNote = {
      id: createId('note'),
      x: 40,
      y: 40 + (annotation.notes.length % 6) * 52,
      text: text.trim(),
      color: '#FEF3C7',
      createdAt: Date.now(),
    };
    persistAnnotation({ ...annotation, notes: [...annotation.notes, note] });
  };

  const handleDeleteNote = (id: string) => {
    persistAnnotation({ ...annotation, notes: annotation.notes.filter((n) => n.id !== id) });
  };

  const handleRotate = () => {
    const nextRot = (activeRotation + 90) % 360;
    onUpdateRecord({
      ...record,
      rotations: { ...(record.rotations ?? {}), [pageIdx]: nextRot },
    });
  };

  const handleInsertBlankPage = () => {
    const next = [...virtualPages];
    next.splice(pageIdx + 1, 0, 0);
    onUpdateRecord({ ...record, virtualPages: next });
    setPageIdx(pageIdx + 1);
  };

  const handleDeleteVirtualPage = () => {
    if (virtualPages.length <= 1) return;
    if (!window.confirm('Bu sayfa NEXORA görünümünden kaldırılsın mı? (Orijinal PDF bozulmaz.)')) return;
    const next = virtualPages.filter((_, i) => i !== pageIdx);
    onUpdateRecord({ ...record, virtualPages: next });
    setPageIdx(Math.max(0, pageIdx - 1));
  };

  const handleSearch = async () => {
    if (!pdfDoc || !searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    const q = searchQuery.trim().toLowerCase();
    const hits: number[] = [];
    for (let i = 0; i < virtualPages.length; i += 1) {
      const orig = virtualPages[i];
      if (orig === 0) continue;
      const { fullText } = await extractPageTextSpans(pdfDoc, orig, 1, 0);
      if (fullText.toLowerCase().includes(q)) hits.push(i);
    }
    setSearchHits(hits);
    setSearching(false);
    if (hits.length > 0) setPageIdx(hits[0]);
  };

  const handleTextSelectionCapture = () => {
    const sel = window.getSelection()?.toString().trim() ?? '';
    setSelectedText(sel);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAnnotatedPdf(record, pdfBytes);
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'PDF dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="nx-notebook">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          flexWrap: 'wrap',
          padding: '6px 10px',
          background: 'var(--nx-bg-surface)',
          borderBottom: '1px solid var(--nx-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!hideBackButton && (
            <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 30, fontSize: 12 }} onClick={onBack}>
              ← Liste
            </button>
          )}
          <span style={{ fontWeight: 600, fontSize: 12.5, maxWidth: compact ? 130 : 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {record.title}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPageIdx((i) => Math.max(0, i - 1))} disabled={pageIdx === 0}>
            <ChevronLeft size={15} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 600, minWidth: 44, textAlign: 'center' }}>
            {pageIdx + 1}/{virtualPages.length}
          </span>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPageIdx((i) => Math.min(virtualPages.length - 1, i + 1))} disabled={pageIdx >= virtualPages.length - 1}>
            <ChevronRight size={15} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setScale((s) => Math.max(0.55, Number((s - 0.15).toFixed(2))))}>
            <ZoomOut size={14} />
          </button>
          <span style={{ fontSize: 11.5, minWidth: 36, textAlign: 'center' }}>{Math.round(scale * 100)}%</span>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}>
            <ZoomIn size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleRotate} title="Döndür">
            <RotateCw size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleInsertBlankPage} title="Boş sayfa ekle">
            <Plus size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleDeleteVirtualPage} disabled={virtualPages.length <= 1} title="Sayfayı gizle">
            <Trash2 size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleAddNote} title="Not ekle">
            <StickyNote size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleSnapshotPageToTransfer} title="Sayfayı görsel olarak deftere aktar">
            <Camera size={14} />
          </button>
          <button
            type="button"
            className={`nx-btn ${smartTranslateActive ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
            style={{ height: 28, fontSize: 11.5, padding: '0 8px' }}
            onClick={() => setSmartTranslateActive((v) => !v)}
          >
            <Languages size={13} />
            <span>Seç/Çevir</span>
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5, padding: '0 8px' }} onClick={() => void handleRunOcr()} disabled={ocrLoading}>
            <ScanText size={13} />
            <span>{ocrLoading ? 'OCR...' : 'OCR'}</span>
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5, padding: '0 8px' }} onClick={() => setAiOpen(true)}>
            <Sparkles size={13} />
            <span>AI</span>
          </button>
          {onBackupAnnotationsToDrive && (
            <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={onBackupAnnotationsToDrive} title="Drive'a yedekle">
              <CloudUpload size={14} />
            </button>
          )}
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => void handleExport()} disabled={exporting} title="Dışa aktar">
            <Download size={14} />
          </button>
        </div>

        {!compact && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
              placeholder="PDF içinde ara..."
              style={{
                height: 28,
                width: 135,
                padding: '0 8px',
                borderRadius: 7,
                border: '1px solid var(--nx-border-strong)',
                background: 'var(--nx-bg-surface)',
                fontSize: 12,
              }}
            />
            <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => void handleSearch()} disabled={searching}>
              <Search size={13} />
            </button>
            {searchHits.length > 0 && (
              <span style={{ fontSize: 11, color: 'var(--nx-accent-text)' }}>{searchHits.length} sayfa</span>
            )}
          </div>
        )}
      </div>

      <StylusToolbar
        showTemplates={false}
        onUndo={() => stylusRef.current?.undo()}
        onRedo={() => stylusRef.current?.redo()}
        onClearPage={() => stylusRef.current?.clearPage()}
        selectedCount={selectedStrokesCount}
        onDeleteSelected={() => stylusRef.current?.deleteSelected()}
      />

      {transferToast && (
        <div className="nx-cap-note" style={{ margin: '0 12px 6px' }}>
          {transferToast}
        </div>
      )}

      {viewerError && (
        <div style={{ margin: '0 12px 6px', padding: '8px 12px', borderRadius: 10, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 12.5 }}>
          {viewerError}
        </div>
      )}

      {selectedText && (
        <div
          className="nx-card"
          draggable
          onDragStart={(e) => {
            const payload: TransferPayload = {
              kind: 'text',
              text: selectedText,
              sourceRef: buildSourceRef(),
            };
            e.dataTransfer.setData(NEXORA_TRANSFER_MIME, serializeTransferPayload(payload));
            e.dataTransfer.setData('text/plain', selectedText);
          }}
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 55,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 10px',
            boxShadow: 'var(--nx-shadow-md)',
            cursor: 'grab',
          }}
        >
          <span style={{ fontSize: 12, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            “{selectedText}”
          </span>
          <button type="button" className="nx-btn nx-btn-primary" style={{ height: 28, fontSize: 11.5 }} onClick={handleSendTextToTransfer}>
            <Send size={12} />
            <span>Aktar</span>
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5 }} onClick={() => void runTranslate(selectedText)}>
            Çevir
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5 }} onClick={() => setAiOpen(true)}>
            AI
          </button>
        </div>
      )}

      <div className="nx-stage" onMouseUp={handleTextSelectionCapture} onTouchEnd={handleTextSelectionCapture}>
        <div className="nx-page-frame" style={{ width: pageSize.width, height: pageSize.height, position: 'relative' }}>
          <canvas ref={pdfCanvasRef} style={{ display: 'block', width: pageSize.width, height: pageSize.height }} />

          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: smartTranslateActive ? 'auto' : 'none',
              zIndex: smartTranslateActive ? 6 : 2,
              userSelect: 'text',
              WebkitUserSelect: 'text',
            }}
          >
            {textSpans.map((span, idx) => (
              <span
                key={`${idx}-${span.x.toFixed(0)}`}
                onClick={(e) => {
                  if (!smartTranslateActive) return;
                  e.stopPropagation();
                  setSelectedText(span.str);
                }}
                style={{
                  position: 'absolute',
                  left: span.x,
                  top: span.y,
                  fontSize: span.fontSize,
                  lineHeight: 1,
                  color: 'transparent',
                  cursor: smartTranslateActive ? 'pointer' : 'text',
                  whiteSpace: 'pre',
                  background: smartTranslateActive ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                  borderRadius: 2,
                }}
              >
                {span.str}
              </span>
            ))}

            {textSpans.length === 0 &&
              ocrWords.map((w, idx) => (
                <button
                  key={`ocr-${idx}`}
                  type="button"
                  onClick={() => setSelectedText(w.text)}
                  style={{
                    position: 'absolute',
                    left: w.x / Math.min(window.devicePixelRatio || 1, 2),
                    top: w.y / Math.min(window.devicePixelRatio || 1, 2),
                    width: w.width / Math.min(window.devicePixelRatio || 1, 2),
                    height: w.height / Math.min(window.devicePixelRatio || 1, 2),
                    background: smartTranslateActive ? 'rgba(14, 165, 233, 0.14)' : 'transparent',
                    borderRadius: 2,
                  }}
                />
              ))}
          </div>

          <StylusCanvas
            ref={stylusRef}
            pageId={`${record.id}-p${annPageNumber}`}
            width={pageSize.width}
            height={pageSize.height}
            template="blank"
            transparentPaper
            disabled={smartTranslateActive}
            initialStrokes={annotation.strokes}
            onStrokesChange={handleStrokesChange}
            onSelectionChange={setSelectedStrokesCount}
          />

          {annotation.notes.map((note) => (
            <div
              key={note.id}
              style={{
                position: 'absolute',
                left: note.x,
                top: note.y,
                width: 190,
                padding: '8px 10px',
                borderRadius: 8,
                background: note.color,
                color: '#0F1B2D',
                border: '1px solid #F59E0B',
                boxShadow: 'var(--nx-shadow-sm)',
                fontSize: 12,
                zIndex: 8,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <span>{note.text}</span>
              <button type="button" onClick={() => handleDeleteNote(note.id)} style={{ color: '#B45309' }}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <TranslateCard
        result={translationResult}
        loading={translateLoading}
        error={translateError}
        onClose={() => {
          setTranslationResult(null);
          setTranslateError(null);
        }}
      />

      <AiStudyDrawer open={aiOpen} initialText={selectedText} onClose={() => setAiOpen(false)} />
      {!compact && <StylusDiagnosticsPanel />}
    </div>
  );
}

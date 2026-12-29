import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Copy,
  Download,
  FilePenLine,
  ImageDown,
  Languages,
  PenTool,
  Plus,
  RotateCw,
  ScanText,
  Search,
  Send,
  Shapes,
  Signature,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { googleDriveProvider } from '../../services/cloud-storage';
import { tesseractOcrProvider } from '../../services/ocr/tesseractOcr';
import type { OcrWordBox } from '../../services/ocr/index';
import {
  listPdfs,
  loadPdfPageAnnotation,
  savePdfPageAnnotation,
} from '../../services/storage/pdfRepository';
import { translateText } from '../../services/translation/translationService';
import { useAppStore } from '../../stores/useAppStore';
import { useStylusStore } from '../../stores/useStylusStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { TranslationResult } from '../../types/dictionary';
import type { ShapeKind } from '../../types/notebook';
import type {
  PdfNote,
  PdfPageAnnotation,
  PdfRecord,
  PdfShape,
  PdfSignaturePlacement,
  PdfTextEdit,
} from '../../types/pdf';
import type { TransferPayload } from '../../types/workspace';
import { createId } from '../../utils/id';
import { AiStudyDrawer } from '../ai-assistant/AiStudyDrawer';
import { TranslateCard } from '../smart-translate/TranslateCard';
import { StylusDiagnosticsPanel } from '../stylus/components/StylusDiagnosticsPanel';
import { StylusToolbar } from '../stylus/components/StylusToolbar';
import { StylusCanvas, type StylusCanvasHandle } from '../stylus/engine/StylusCanvas';
import type { Stroke } from '../stylus/engine/types';
import { NEXORA_TRANSFER_MIME, serializeTransferPayload } from '../workspace/transfer';
import { EditingToolbar, type DrawerTab, type StudioToolMode } from './components/EditingToolbar';
import { PdfEngineeringLayer } from './components/PdfEngineeringLayer';
import { PdfModificationDrawer } from './components/PdfModificationDrawer';
import { PdfHistoryEngine } from './engine/historyEngine';
import { createImageObject } from './engine/imageEditingEngine';
import {
  calibrateScale,
  measureAngleDegrees,
  measureDiameterRadius,
  measureDistance,
  measurePolygonAreaPerimeter,
} from './engine/measurementEngine';
import { buildEditedPdfBytes, exportAnnotatedPdf } from './exportAnnotatedPdf';
import { extractPageTextSpans, loadPdfDocument, type TextSpanItem } from './pdfLoader';
import { sampleCanvasBackgroundColor } from './pdfOperations';
import { PdfStudioToolsModal } from './PdfStudioToolsModal';
import { PdfTextEditLayer } from './PdfTextEditLayer';
import { SignatureModal } from './SignatureModal';

type LegacyStudioModeRemoved = never;
void (undefined as unknown as LegacyStudioModeRemoved);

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

  const [studioMode, setStudioMode] = useState<StudioToolMode>('draw');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('find-replace');
  const [measureAction, setMeasureAction] = useState<'none' | 'calibrate' | 'distance' | 'diameter' | 'radius' | 'angle' | 'area'>('none');
  const [calibrationInput, setCalibrationInput] = useState<{ value: number; unit: 'mm' | 'cm' | 'm' | 'in' }>({ value: 50, unit: 'mm' });
  const [measurePoints, setMeasurePoints] = useState<Array<{ x: number; y: number }>>([]);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const historyRef = useRef<PdfHistoryEngine>(new PdfHistoryEngine(60));
  const [, forceHistoryTick] = useState(0);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [localPdfs, setLocalPdfs] = useState<PdfRecord[]>([]);

  const [annotation, setAnnotation] = useState<PdfPageAnnotation>({
    id: `${record.id}::p1`,
    pdfId: record.id,
    pageNumber: 1,
    strokes: [],
    highlights: [],
    notes: [],
    textEdits: [],
    shapes: [],
    signatures: [],
    updatedAt: Date.now(),
  });
  const [selectedStrokesCount, setSelectedStrokesCount] = useState(0);
  const [selectedText, setSelectedText] = useState('');
  const [translateLoading, setTranslateLoading] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translationResult, setTranslationResult] = useState<TranslationResult | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<number[]>([]);
  const [searching, setSearching] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const translateProxyUrl = useAppStore((s) => s.translateProxyUrl);
  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);
  const activeColor = useStylusStore((s) => s.color);
  const setPendingTransfer = useWorkspaceStore((s) => s.setPendingTransfer);

  const virtualPages =
    record.virtualPages && record.virtualPages.length > 0
      ? record.virtualPages
      : Array.from({ length: Math.max(1, record.pageCount || 1) }, (_, i) => i + 1);

  const activeOrigPage = virtualPages[pageIdx] ?? 1;
  const activeRotation = record.rotations?.[pageIdx] ?? 0;
  const annPageNumber = pageIdx + 1;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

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
      if (active) {
        setAnnotation(ann);
        historyRef.current.init(ann, `Sayfa ${annPageNumber} Yüklendi`);
        forceHistoryTick((t) => t + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [record.id, annPageNumber]);

  const persistAnnotation = useCallback(
    (next: PdfPageAnnotation, historyLabel?: string) => {
      const withDims: PdfPageAnnotation = {
        ...next,
        coordWidth: pageSize.width,
        coordHeight: pageSize.height,
      };
      setAnnotation(withDims);
      if (historyLabel) {
        historyRef.current.push(withDims, historyLabel);
        forceHistoryTick((t) => t + 1);
      }
      void savePdfPageAnnotation(withDims).catch(() => undefined);
    },
    [pageSize.width, pageSize.height]
  );

  const handleStrokesChange = useCallback(
    (strokes: Stroke[]) => {
      persistAnnotation({ ...annotation, strokes });
    },
    [annotation, persistAnnotation]
  );

  const handleCreateTextEditFromNative = (span: TextSpanItem) => {
    const canvas = pdfCanvasRef.current;
    const bgColor = canvas
      ? sampleCanvasBackgroundColor(canvas, span.x, span.y, span.width, span.height)
      : '#FFFFFF';
    const edit: PdfTextEdit = {
      id: createId('tedit'),
      mode: 'native-text-edit',
      origX: span.x,
      origY: span.y,
      origWidth: span.width,
      origHeight: span.height,
      x: span.x,
      y: span.y,
      width: Math.max(90, span.width + 18),
      height: Math.max(24, span.height + 8),
      originalText: span.str,
      newText: span.str,
      fontFamily: 'sans',
      fontSize: Math.max(10, Math.round(span.fontSize)),
      color: '#0F1B2D',
      align: 'left',
      bgColor,
      updatedAt: Date.now(),
    };
    persistAnnotation({ ...annotation, textEdits: [...(annotation.textEdits ?? []), edit] });
  };

  const handleCreateTextEditFromOcr = (w: OcrWordBox) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const x = w.x / dpr;
    const y = w.y / dpr;
    const width = w.width / dpr;
    const height = w.height / dpr;
    const canvas = pdfCanvasRef.current;
    const bgColor = canvas
      ? sampleCanvasBackgroundColor(canvas, x, y, width, height)
      : '#FFFFFF';
    const edit: PdfTextEdit = {
      id: createId('tedit'),
      mode: 'ocr-text-edit',
      origX: x,
      origY: y,
      origWidth: width,
      origHeight: height,
      x,
      y,
      width: Math.max(84, width + 16),
      height: Math.max(24, height + 8),
      originalText: w.text,
      newText: w.text,
      fontFamily: 'sans',
      fontSize: Math.max(10, Math.round(height * 0.85)),
      color: '#0F1B2D',
      align: 'left',
      bgColor,
      updatedAt: Date.now(),
    };
    persistAnnotation({ ...annotation, textEdits: [...(annotation.textEdits ?? []), edit] });
  };

  const handleAddOverlayText = () => {
    const edit: PdfTextEdit = {
      id: createId('tedit'),
      mode: 'overlay-text',
      origX: 60,
      origY: 80,
      origWidth: 0,
      origHeight: 0,
      x: 60,
      y: 80 + ((annotation.textEdits?.length ?? 0) % 5) * 32,
      width: 240,
      height: 52,
      originalText: '',
      newText: 'Yeni metin',
      fontFamily: 'sans',
      fontSize: 16,
      color: activeColor,
      align: 'left',
      bgColor: 'transparent',
      updatedAt: Date.now(),
    };
    persistAnnotation({ ...annotation, textEdits: [...(annotation.textEdits ?? []), edit] });
    setStudioMode('text-edit');
  };

  const handleAddShape = (shapeKind: ShapeKind) => {
    const shape: PdfShape = {
      id: createId('shp'),
      shapeKind,
      x: 110,
      y: 120 + ((annotation.shapes?.length ?? 0) % 5) * 28,
      width: shapeKind === 'line' || shapeKind === 'arrow' ? 160 : 130,
      height: shapeKind === 'arrow' ? 36 : 90,
      color: activeColor,
      strokeWidth: 3,
    };
    persistAnnotation({ ...annotation, shapes: [...(annotation.shapes ?? []), shape] });
    setStudioMode('text-edit');
    setShapeMenuOpen(false);
  };

  const handleAddSignature = (dataUrl: string) => {
    const sig: PdfSignaturePlacement = {
      id: createId('sig'),
      x: 120,
      y: Math.max(120, pageSize.height - 200),
      width: 200,
      height: 78,
      dataUrl,
    };
    persistAnnotation({ ...annotation, signatures: [...(annotation.signatures ?? []), sig] });
    setStudioMode('text-edit');
  };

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
    showToast(message);
  };

  const handleSnapshotPageToTransfer = () => {
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    emitTransfer(
      { kind: 'image', dataUrl: canvas.toDataURL('image/jpeg', 0.8), sourceRef: buildSourceRef() },
      'Sayfa görseli aktarıma hazır — Defterde "Yapıştır" deyin.'
    );
  };

  const handleDownloadPagePng = () => {
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${record.title.replace(/\.pdf$/i, '')}-s${annPageNumber}.png`;
    a.click();
  };

  const handleSendTextToTransfer = () => {
    if (!selectedText.trim()) return;
    emitTransfer(
      { kind: 'text', text: selectedText.trim(), sourceRef: buildSourceRef() },
      'Metin aktarıma hazır — Defterde "Yapıştır" deyin.'
    );
  };

  const runTranslate = async (wordOrPhrase: string) => {
    const clean = wordOrPhrase.trim();
    if (!clean) return;
    setTranslateError(null);
    setTranslationResult(null);
    setTranslateLoading(true);
    try {
      setTranslationResult(
        await translateText({
          text: clean,
          sourceLang: 'de',
          targetLang: 'tr',
          translateProxyUrl,
          aiProxyUrl,
          aiModel,
        })
      );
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
      showToast(`OCR tamamlandı (${words.length} kelime tespit edildi).`);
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

  const handleRotate = () => {
    onUpdateRecord({
      ...record,
      rotations: { ...(record.rotations ?? {}), [pageIdx]: (activeRotation + 90) % 360 },
    });
  };

  const handleDuplicatePage = () => {
    const next = [...virtualPages];
    next.splice(pageIdx + 1, 0, activeOrigPage);
    onUpdateRecord({ ...record, virtualPages: next });
    setPageIdx(pageIdx + 1);
    showToast('Sayfa kopyalandı (orijinal PDF korunur).');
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

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAnnotatedPdf(record, pdfBytes);
      showToast('Düzenlenmiş PDF yeni dosya olarak indirildi.');
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'PDF dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportToDrive = async () => {
    setExporting(true);
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      const editedBytes = await buildEditedPdfBytes(record, pdfBytes);
      const baseName = record.title.replace(/\.pdf$/i, '');
      const uploaded = await googleDriveProvider.uploadNewPdfFile(`${baseName}-edited.pdf`, editedBytes);
      showToast(`Google Drive'a yeni dosya olarak kaydedildi: ${uploaded.name}`);
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'Drive dışa aktarma başarısız.');
    } finally {
      setExporting(false);
    }
  };

  const openTools = async () => {
    const all = await listPdfs();
    setLocalPdfs(all.filter((p) => p.source === 'local' && p.localBlob));
    setToolsModalOpen(true);
  };

  const hasNativeText = textSpans.length > 0;
  const activeTextMethodLabel = hasNativeText
    ? 'PDF Metin Katmanı Aktif'
    : ocrWords.length > 0
      ? `OCR Metni Aktif (${ocrWords.length} kelime)`
      : 'Tarama PDF — OCR Çalıştırın veya Yeni Metin Ekleyin';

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
          <span style={{ fontWeight: 600, fontSize: 12.5, maxWidth: compact ? 110 : 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {record.title}
          </span>
        </div>

        {/* Mode Switcher: Draw / Text Edit / Select & Translate */}
        <div className="nx-segmented">
          <button type="button" className={studioMode === 'draw' ? 'is-active' : ''} onClick={() => setStudioMode('draw')}>
            <PenTool size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Çizim
          </button>
          <button type="button" className={studioMode === 'text-edit' ? 'is-active' : ''} onClick={() => setStudioMode('text-edit')}>
            <FilePenLine size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Metin Düzenle
          </button>
          <button type="button" className={studioMode === 'select' ? 'is-active' : ''} onClick={() => setStudioMode('select')}>
            <Languages size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Seç/Çevir
          </button>
        </div>

        {/* Page & Studio Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap', position: 'relative' }}>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPageIdx((i) => Math.max(0, i - 1))} disabled={pageIdx === 0}>
            <ChevronLeft size={15} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 600, minWidth: 40, textAlign: 'center' }}>
            {pageIdx + 1}/{virtualPages.length}
          </span>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setPageIdx((i) => Math.min(virtualPages.length - 1, i + 1))} disabled={pageIdx >= virtualPages.length - 1}>
            <ChevronRight size={15} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setScale((s) => Math.max(0.55, Number((s - 0.15).toFixed(2))))}>
            <ZoomOut size={14} />
          </button>
          <span style={{ fontSize: 11.5, minWidth: 34, textAlign: 'center' }}>{Math.round(scale * 100)}%</span>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}>
            <ZoomIn size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleAddOverlayText} title="Yeni metin kutusu ekle">
            <Type size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setShapeMenuOpen((v) => !v)} title="Şekil ekle">
            <Shapes size={14} />
          </button>
          {shapeMenuOpen && (
            <div className="nx-card" style={{ position: 'absolute', top: 34, right: 80, padding: 6, display: 'flex', gap: 4, zIndex: 50, boxShadow: 'var(--nx-shadow-md)' }}>
              <button type="button" className="nx-tool-btn" onClick={() => handleAddShape('rect')}>Kare</button>
              <button type="button" className="nx-tool-btn" onClick={() => handleAddShape('ellipse')}>Daire</button>
              <button type="button" className="nx-tool-btn" onClick={() => handleAddShape('line')}>Çizgi</button>
              <button type="button" className="nx-tool-btn" onClick={() => handleAddShape('arrow')}>Ok</button>
            </div>
          )}
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setSignatureModalOpen(true)} title="İmza ekle">
            <Signature size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleAddNote} title="Yapışkan not ekle">
            <StickyNote size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleRotate} title="Döndür">
            <RotateCw size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleDuplicatePage} title="Sayfayı çoğalt">
            <Copy size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleInsertBlankPage} title="Boş sayfa ekle">
            <Plus size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleDeleteVirtualPage} disabled={virtualPages.length <= 1} title="Sayfayı kaldır">
            <Trash2 size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleSnapshotPageToTransfer} title="Sayfayı deftere görsel olarak aktar">
            <Camera size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={handleDownloadPagePng} title="Sayfayı PNG olarak indir">
            <ImageDown size={14} />
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5, padding: '0 8px' }} onClick={() => void handleRunOcr()} disabled={ocrLoading}>
            <ScanText size={13} />
            <span>{ocrLoading ? 'OCR...' : 'OCR'}</span>
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => void openTools()} title="PDF Studio Araçları (Birleştir/Böl/Sıkıştır/Form/Kırp)">
            <Wrench size={14} />
          </button>
          <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setAiOpen(true)} title="AI Belge Asistanı">
            <Sparkles size={14} />
          </button>
          {googleClientId && googlePickerApiKey && (
            <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => void handleExportToDrive()} disabled={exporting} title="Düzenlenmiş PDF'yi Google Drive'a yeni dosya olarak kaydet">
              <CloudUpload size={14} />
            </button>
          )}
          {onBackupAnnotationsToDrive && (
            <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11, padding: '0 7px' }} onClick={onBackupAnnotationsToDrive}>
              Not Yedekle
            </button>
          )}
          <button type="button" className="nx-btn nx-btn-primary" style={{ height: 28, fontSize: 11.5, padding: '0 9px' }} onClick={() => void handleExport()} disabled={exporting}>
            <Download size={13} />
            <span>Dışa Aktar</span>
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
              style={{ height: 28, width: 130, padding: '0 8px', borderRadius: 7, border: '1px solid var(--nx-border-strong)', background: 'var(--nx-bg-surface)', fontSize: 12 }}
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

      <EditingToolbar
        mode={studioMode}
        onSelectMode={(m) => {
          setStudioMode(m);
          setMeasurePoints([]);
        }}
        onOpenDrawer={(t) => {
          setDrawerTab(t);
          setDrawerOpen(true);
        }}
        onAddImage={() => imgInputRef.current?.click()}
        onAddShape={() => setShapeMenuOpen((v) => !v)}
        canUndo={historyRef.current.canUndo()}
        canRedo={historyRef.current.canRedo()}
        onUndo={() => {
          const prev = historyRef.current.undo();
          if (prev) {
            setAnnotation(prev);
            void savePdfPageAnnotation(prev).catch(() => undefined);
            forceHistoryTick((t) => t + 1);
          }
        }}
        onRedo={() => {
          const next = historyRef.current.redo();
          if (next) {
            setAnnotation(next);
            void savePdfPageAnnotation(next).catch(() => undefined);
            forceHistoryTick((t) => t + 1);
          }
        }}
      />
      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result !== 'string') return;
            const imgObj = createImageObject(reader.result);
            persistAnnotation({ ...annotation, images: [...(annotation.images ?? []), imgObj] }, 'Görsel Eklendi');
            setStudioMode('text-edit');
          };
          reader.readAsDataURL(file);
          e.target.value = '';
        }}
      />

      {studioMode === 'draw' && (
        <StylusToolbar
          showTemplates={false}
          onUndo={() => stylusRef.current?.undo()}
          onRedo={() => stylusRef.current?.redo()}
          onClearPage={() => stylusRef.current?.clearPage()}
          selectedCount={selectedStrokesCount}
          onDeleteSelected={() => stylusRef.current?.deleteSelected()}
        />
      )}

      {studioMode === 'text-edit' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '6px 12px',
            background: 'var(--nx-accent-soft)',
            color: 'var(--nx-accent-text)',
            fontSize: 12,
            borderBottom: '1px solid var(--nx-border)',
            flexWrap: 'wrap',
          }}
        >
          <strong>{activeTextMethodLabel}</strong>
          <span>• Düzenlemek için herhangi bir metne tıklayın; orijinal PDF korunur.</span>
        </div>
      )}

      {toast && (
        <div className="nx-cap-note" style={{ margin: '0 12px 6px' }}>
          {toast}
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
            const payload: TransferPayload = { kind: 'text', text: selectedText, sourceRef: buildSourceRef() };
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
          <span style={{ fontSize: 12, maxWidth: 165, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            “{selectedText}”
          </span>
          <button type="button" className="nx-btn nx-btn-primary" style={{ height: 28, fontSize: 11.5 }} onClick={handleSendTextToTransfer}>
            <Send size={12} />
            <span>Notlara Ekle</span>
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5 }} onClick={() => void runTranslate(selectedText)}>
            Çevir
          </button>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 28, fontSize: 11.5 }} onClick={() => setAiOpen(true)}>
            AI
          </button>
        </div>
      )}

      <div
        className="nx-stage"
        onMouseUp={() => setSelectedText(window.getSelection()?.toString().trim() ?? '')}
        onTouchEnd={() => setSelectedText(window.getSelection()?.toString().trim() ?? '')}
      >
        <div className="nx-page-frame" style={{ width: pageSize.width, height: pageSize.height, position: 'relative' }}>
          <canvas ref={pdfCanvasRef} style={{ display: 'block', width: pageSize.width, height: pageSize.height }} />

          {/* Interactive PDF Text Layer & OCR Hitboxes */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: studioMode === 'draw' ? 'none' : 'auto',
              zIndex: studioMode === 'draw' ? 2 : 4,
              userSelect: studioMode === 'select' ? 'text' : 'none',
            }}
          >
            {textSpans.map((span, idx) => (
              <span
                key={`${idx}-${span.x.toFixed(0)}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (studioMode === 'text-edit') {
                    handleCreateTextEditFromNative(span);
                  } else if (studioMode === 'select') {
                    setSelectedText(span.str);
                  }
                }}
                style={{
                  position: 'absolute',
                  left: span.x,
                  top: span.y,
                  fontSize: span.fontSize,
                  lineHeight: 1,
                  color: 'transparent',
                  cursor: studioMode === 'text-edit' ? 'text' : 'pointer',
                  whiteSpace: 'pre',
                  background:
                    studioMode === 'text-edit'
                      ? 'rgba(37, 99, 235, 0.08)'
                      : studioMode === 'select'
                        ? 'rgba(14, 165, 233, 0.06)'
                        : 'transparent',
                  border: studioMode === 'text-edit' ? '1px dashed rgba(37, 99, 235, 0.25)' : 'none',
                  borderRadius: 2,
                }}
              >
                {span.str}
              </span>
            ))}

            {!hasNativeText &&
              ocrWords.map((w, idx) => {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                return (
                  <button
                    key={`ocr-${idx}`}
                    type="button"
                    onClick={() => {
                      if (studioMode === 'text-edit') handleCreateTextEditFromOcr(w);
                      else if (studioMode === 'select') setSelectedText(w.text);
                    }}
                    style={{
                      position: 'absolute',
                      left: w.x / dpr,
                      top: w.y / dpr,
                      width: w.width / dpr,
                      height: w.height / dpr,
                      background:
                        studioMode === 'text-edit'
                          ? 'rgba(217, 119, 6, 0.14)'
                          : studioMode === 'select'
                            ? 'rgba(14, 165, 233, 0.12)'
                            : 'transparent',
                      border: studioMode === 'text-edit' ? '1px dashed rgba(217, 119, 6, 0.4)' : 'none',
                      borderRadius: 2,
                    }}
                    title={`OCR: ${w.text}`}
                  />
                );
              })}
          </div>

          {/* Interactive Measure / Redact click capture */}
          {(studioMode === 'measure' || studioMode === 'redact') && (
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };

                if (studioMode === 'redact') {
                  if (measurePoints.length === 0) {
                    setMeasurePoints([pt]);
                    showToast('Redaksiyon kutusunun karşı köşesine tıklayın.');
                  } else {
                    const a = measurePoints[0];
                    const redRect = {
                      id: createId('red'),
                      x: Math.min(a.x, pt.x),
                      y: Math.min(a.y, pt.y),
                      width: Math.max(12, Math.abs(pt.x - a.x)),
                      height: Math.max(12, Math.abs(pt.y - a.y)),
                    };
                    persistAnnotation({ ...annotation, redactions: [...(annotation.redactions ?? []), redRect] }, 'Redaksiyon Alanı');
                    setMeasurePoints([]);
                    showToast('Redaksiyon alanı eklendi — Güvenlik sekmesinden kalıcı uygulayın.');
                  }
                  return;
                }

                if (measureAction === 'none') return;
                const nextPts = [...measurePoints, pt];
                try {
                  if (measureAction === 'calibrate' && nextPts.length === 2) {
                    const cal = calibrateScale(nextPts[0], nextPts[1], calibrationInput.value, calibrationInput.unit);
                    persistAnnotation({ ...annotation, calibration: cal }, 'Ölçek Kalibrasyonu');
                    setMeasurePoints([]);
                    setMeasureAction('distance');
                    showToast(`Kalibre edildi: 1 ${cal.unit} = ${cal.pixelsPerUnit.toFixed(2)} px`);
                  } else if (measureAction === 'distance' && nextPts.length === 2) {
                    const m = measureDistance(nextPts[0], nextPts[1], annotation.calibration);
                    persistAnnotation({ ...annotation, measurements: [...(annotation.measurements ?? []), m] }, `Ölçüm: ${m.label}`);
                    setMeasurePoints([]);
                  } else if ((measureAction === 'diameter' || measureAction === 'radius') && nextPts.length === 2) {
                    const m = measureDiameterRadius(nextPts[0], nextPts[1], measureAction, annotation.calibration);
                    persistAnnotation({ ...annotation, measurements: [...(annotation.measurements ?? []), m] }, `Ölçüm: ${m.label}`);
                    setMeasurePoints([]);
                  } else if (measureAction === 'angle' && nextPts.length === 3) {
                    const m = measureAngleDegrees(nextPts[0], nextPts[1], nextPts[2]);
                    persistAnnotation({ ...annotation, measurements: [...(annotation.measurements ?? []), m] }, `Açı: ${m.label}`);
                    setMeasurePoints([]);
                  } else if (measureAction === 'area' && nextPts.length === 4) {
                    const m = measurePolygonAreaPerimeter(nextPts, annotation.calibration, 'area');
                    persistAnnotation({ ...annotation, measurements: [...(annotation.measurements ?? []), m] }, `Alan: ${m.label}`);
                    setMeasurePoints([]);
                  } else {
                    setMeasurePoints(nextPts);
                  }
                } catch (err) {
                  setMeasurePoints([]);
                  showToast(err instanceof Error ? err.message : 'Ölçüm hatası.');
                }
              }}
              style={{ position: 'absolute', inset: 0, zIndex: 10, cursor: 'crosshair' }}
            />
          )}

          {/* Text Edits (Native/OCR/Overlay), Shapes, Signatures, Highlights */}
          <PdfTextEditLayer
            textEdits={annotation.textEdits ?? []}
            shapes={annotation.shapes ?? []}
            signatures={annotation.signatures ?? []}
            highlights={annotation.highlights}
            interactive={studioMode === 'text-edit'}
            onChangeTextEdits={(next) => persistAnnotation({ ...annotation, textEdits: next }, 'Metin Düzenleme')}
            onChangeShapes={(next) => persistAnnotation({ ...annotation, shapes: next }, 'Şekil Düzenleme')}
            onChangeSignatures={(next) => persistAnnotation({ ...annotation, signatures: next }, 'İmza Düzenleme')}
          />

          {/* Images, Measurements, Technical Symbols & Redactions */}
          <PdfEngineeringLayer
            images={annotation.images ?? []}
            measurements={annotation.measurements ?? []}
            symbols={annotation.symbols ?? []}
            redactions={annotation.redactions ?? []}
            layers={annotation.layers}
            interactive={studioMode === 'text-edit' || studioMode === 'measure' || studioMode === 'redact'}
            measurePendingPoints={measurePoints}
            onChangeImages={(next) => persistAnnotation({ ...annotation, images: next }, 'Görsel Düzenleme')}
            onChangeSymbols={(next) => persistAnnotation({ ...annotation, symbols: next }, 'Sembol Düzenleme')}
            onChangeMeasurements={(next) => persistAnnotation({ ...annotation, measurements: next }, 'Ölçüm Silindi')}
            onChangeRedactions={(next) => persistAnnotation({ ...annotation, redactions: next }, 'Redaksiyon Silindi')}
          />

          {/* Transparent Apple Pencil Layer */}
          <StylusCanvas
            ref={stylusRef}
            pageId={`${record.id}-p${annPageNumber}`}
            width={pageSize.width}
            height={pageSize.height}
            template="blank"
            transparentPaper
            disabled={studioMode !== 'draw'}
            initialStrokes={annotation.strokes}
            onStrokesChange={handleStrokesChange}
            onSelectionChange={setSelectedStrokesCount}
          />

          {/* Sticky PDF Notes */}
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
              <button type="button" onClick={() => persistAnnotation({ ...annotation, notes: annotation.notes.filter((n) => n.id !== note.id) })} style={{ color: '#B45309' }}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <SignatureModal
        open={signatureModalOpen}
        onClose={() => setSignatureModalOpen(false)}
        onApply={handleAddSignature}
      />

      <PdfStudioToolsModal
        open={toolsModalOpen}
        onClose={() => setToolsModalOpen(false)}
        localPdfs={localPdfs}
        activeRecord={record}
        activeBytes={pdfBytes}
        activeCrop={annotation.crop}
        onSaveCrop={(crop) => persistAnnotation({ ...annotation, crop })}
        onSaveFormValues={(formValues) => onUpdateRecord({ ...record, formValues })}
        onCreatedPdf={() => showToast('Yeni PDF kütüphaneye kaydedildi.')}
      />

      <TranslateCard
        result={translationResult}
        loading={translateLoading}
        error={translateError}
        onClose={() => {
          setTranslationResult(null);
          setTranslateError(null);
        }}
      />

      <PdfModificationDrawer
        open={drawerOpen}
        tab={drawerTab}
        onChangeTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        record={record}
        pdfBytes={pdfBytes}
        pdfDoc={pdfDoc}
        pdfCanvas={pdfCanvasRef.current}
        pageNumber={annPageNumber}
        textSpans={textSpans}
        ocrWords={ocrWords}
        annotation={annotation}
        history={historyRef.current}
        measureAction={measureAction}
        onChangeMeasureAction={(a) => {
          setMeasureAction(a);
          setMeasurePoints([]);
          if (a !== 'none') setStudioMode('measure');
        }}
        calibrationInput={calibrationInput}
        onChangeCalibrationInput={setCalibrationInput}
        onApplyAnnotation={(next, label) => persistAnnotation(next, label)}
        onJumpHistory={(idx) => {
          const restored = historyRef.current.jumpTo(idx);
          if (restored) {
            setAnnotation(restored);
            void savePdfPageAnnotation(restored).catch(() => undefined);
            forceHistoryTick((t) => t + 1);
          }
        }}
      />

      <AiStudyDrawer open={aiOpen} initialText={selectedText} onClose={() => setAiOpen(false)} />
      {!compact && <StylusDiagnosticsPanel />}
    </div>
  );
}

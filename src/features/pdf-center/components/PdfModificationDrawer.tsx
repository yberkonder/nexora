import { useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Eye, EyeOff, Lock, Unlock, X } from 'lucide-react';
import type { OcrWordBox } from '../../../services/ocr/index';
import type {
  MeasurementUnit,
  PdfLayer,
  PdfPageAnnotation,
  PdfRecord,
  PdfTechnicalSymbol,
} from '../../../types/pdf';
import { createId } from '../../../utils/id';
import { buildXlsxFromRows } from '../../export-center/officeExport';
import {
  detectAutoCropMargins,
  detectBlankPageFromCanvas,
  extractPdfLinks,
  extractTablesFromSpans,
  inspectPdfFonts,
} from '../engine/cleanupEngine';
import {
  buildTextEditsFromMatches,
  findMatchesInPage,
  type FindMatch,
} from '../engine/findReplaceEngine';
import type { PdfHistoryEngine } from '../engine/historyEngine';
import {
  addCustomLayer,
  createDefaultLayers,
  moveLayer,
  removeLayer,
  toggleLayerLock,
  toggleLayerVisibility,
} from '../engine/layerEngine';
import {
  buildTechnicalInspectionReport,
  TECHNICAL_SYMBOL_LIBRARY,
} from '../engine/measurementEngine';
import {
  optimizePdfBuffer,
  validatePdfStructure,
  type OptimizePreset,
} from '../engine/optimizationEngine';
import {
  createNUpPdf,
  PAGE_SIZE_PRESETS,
  resizePdfPages,
  splitSinglePageInTwo,
  type PageSizeKey,
} from '../engine/pageManagementEngine';
import {
  applyPermanentRedactionToPdf,
  detectSensitiveData,
  scrubPdfMetadata,
  verifyRedactionClean,
} from '../engine/securityEngine';
import { extractPageTextSpans, type TextSpanItem } from '../pdfLoader';
import { triggerBytesDownload } from '../pdfOperations';
import type { DrawerTab } from './EditingToolbar';

interface PdfModificationDrawerProps {
  open: boolean;
  tab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  onClose: () => void;
  record: PdfRecord;
  pdfBytes: ArrayBuffer;
  pdfDoc: PDFDocumentProxy | null;
  pdfCanvas: HTMLCanvasElement | null;
  pageNumber: number;
  textSpans: TextSpanItem[];
  ocrWords: OcrWordBox[];
  annotation: PdfPageAnnotation;
  history: PdfHistoryEngine;
  measureAction: 'none' | 'calibrate' | 'distance' | 'diameter' | 'radius' | 'angle' | 'area';
  onChangeMeasureAction: (a: 'none' | 'calibrate' | 'distance' | 'diameter' | 'radius' | 'angle' | 'area') => void;
  calibrationInput: { value: number; unit: MeasurementUnit };
  onChangeCalibrationInput: (v: { value: number; unit: MeasurementUnit }) => void;
  onApplyAnnotation: (next: PdfPageAnnotation, historyLabel: string) => void;
  onJumpHistory: (index: number) => void;
}

export function PdfModificationDrawer({
  open,
  tab,
  onChangeTab,
  onClose,
  record,
  pdfBytes,
  pdfDoc,
  pdfCanvas,
  pageNumber,
  textSpans,
  ocrWords,
  annotation,
  history,
  measureAction,
  onChangeMeasureAction,
  calibrationInput,
  onChangeCalibrationInput,
  onApplyAnnotation,
  onJumpHistory,
}: PdfModificationDrawerProps) {
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [matches, setMatches] = useState<FindMatch[]>([]);

  const [sizeKey, setSizeKey] = useState<PageSizeKey>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [newLayerName, setNewLayerName] = useState('');
  const [symbolNote, setSymbolNote] = useState('');
  const [cpLabel, setCpLabel] = useState('');
  const [optPreset, setOptPreset] = useState<OptimizePreset>('balanced');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const layers: PdfLayer[] = annotation.layers?.length ? annotation.layers : createDefaultLayers();
  const baseName = record.title.replace(/\.pdf$/i, '');

  const runSafe = async (fn: () => Promise<void>) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fn();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      className="nx-card"
      style={{
        position: 'fixed',
        right: 12,
        top: 60,
        bottom: 12,
        width: 'min(365px, calc(100vw - 24px))',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 62,
        boxShadow: 'var(--nx-shadow-md)',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderBottom: '1px solid var(--nx-border)' }}>
        <strong style={{ fontSize: 13 }}>PDF Modification Engine</strong>
        <button type="button" className="nx-icon-btn" style={{ width: 26, height: 26 }} onClick={onClose}>
          <X size={15} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', padding: '6px 8px', borderBottom: '1px solid var(--nx-border)', background: 'var(--nx-bg-subtle)' }}>
        {([
          ['find-replace', 'Bul/Değiştir'],
          ['pages', 'Sayfa'],
          ['layers', 'Katman'],
          ['engineering', 'Mühendislik'],
          ['security', 'Güvenlik'],
          ['cleanup', 'Temizle'],
          ['history', 'Geçmiş'],
        ] as Array<[DrawerTab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`nx-btn ${tab === id ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
            style={{ height: 25, fontSize: 11, padding: '0 7px' }}
            onClick={() => onChangeTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5 }}>
        {statusMsg && <div className="nx-cap-note" style={{ marginTop: 0 }}>{statusMsg}</div>}

        {/* FAZ 3: Find & Replace */}
        {tab === 'find-replace' && (
          <>
            <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Aranacak kelime / ifade" className="nx-mode-pill" style={{ height: 32, fontWeight: 400 }} />
            <input value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Yeni metin" className="nx-mode-pill" style={{ height: 32, fontWeight: 400 }} />
            <div style={{ display: 'flex', gap: 12 }}>
              <label><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Büyük/küçük harf</label>
              <label><input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Tam kelime</label>
            </div>
            <button
              type="button"
              className="nx-btn nx-btn-secondary"
              onClick={() => {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const found = findMatchesInPage(pageNumber, textSpans, ocrWords, { find: findText, replace: replaceText, caseSensitive, wholeWord }, dpr);
                setMatches(found);
                setStatusMsg(`${found.length} eşleşme bulundu (${found.filter((m) => m.source === 'native').length} native, ${found.filter((m) => m.source === 'ocr').length} OCR).`);
              }}
            >
              Önizleme Bul
            </button>
            {matches.length > 0 && (
              <>
                <div style={{ maxHeight: 160, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {matches.map((m) => (
                    <div key={m.id} className="nx-diag-stat">
                      <span className="nx-badge nx-badge-accent" style={{ height: 18, fontSize: 9.5, marginRight: 5 }}>
                        {m.source === 'native' ? 'Metin Katmanı' : 'OCR'}
                      </span>
                      <span style={{ textDecoration: 'line-through', opacity: 0.65 }}>{m.originalText}</span> → <strong>{m.replacedPreview}</strong>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="nx-btn nx-btn-primary"
                  onClick={() => {
                    const created = buildTextEditsFromMatches(matches, '#FFFFFF');
                    onApplyAnnotation(
                      { ...annotation, textEdits: [...(annotation.textEdits ?? []), ...created] },
                      `Bul/Değiştir (${created.length})`
                    );
                    setMatches([]);
                    setStatusMsg(`${created.length} eşleşme değiştirildi.`);
                  }}
                >
                  Tümünü Değiştir ({matches.length})
                </button>
              </>
            )}
          </>
        )}

        {/* FAZ 4: Advanced Page Manager */}
        {tab === 'pages' && (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <select value={sizeKey} onChange={(e) => setSizeKey(e.target.value as PageSizeKey)} className="nx-mode-pill" style={{ flex: 1, height: 32 }}>
                {(Object.keys(PAGE_SIZE_PRESETS) as PageSizeKey[]).map((k) => (
                  <option key={k} value={k}>{PAGE_SIZE_PRESETS[k].label}</option>
                ))}
              </select>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')} className="nx-mode-pill" style={{ height: 32 }}>
                <option value="portrait">Dikey</option>
                <option value="landscape">Yatay</option>
              </select>
            </div>
            <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void runSafe(async () => {
              const p = PAGE_SIZE_PRESETS[sizeKey];
              const bytes = await resizePdfPages(pdfBytes, p.width, p.height, { orientation, marginPt: 18, scaleToFit: true });
              triggerBytesDownload(bytes, `${baseName}-${sizeKey}.pdf`);
              setStatusMsg(`${sizeKey} boyutunda yeni PDF indirildi.`);
            })}>
              Boyutlandır & İndir
            </button>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="nx-btn nx-btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void runSafe(async () => {
                triggerBytesDownload(await createNUpPdf(pdfBytes, 2, sizeKey), `${baseName}-2up.pdf`);
                setStatusMsg('2-up (tek sayfada 2 sayfa) PDF indirildi.');
              })}>2-up</button>
              <button type="button" className="nx-btn nx-btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void runSafe(async () => {
                triggerBytesDownload(await createNUpPdf(pdfBytes, 4, sizeKey), `${baseName}-4up.pdf`);
                setStatusMsg('4-up (tek sayfada 4 sayfa) PDF indirildi.');
              })}>4-up</button>
            </div>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runSafe(async () => {
              triggerBytesDownload(await splitSinglePageInTwo(pdfBytes, pageNumber, 'horizontal'), `${baseName}-s${pageNumber}-split.pdf`);
              setStatusMsg(`Sayfa ${pageNumber} ikiye bölünerek indirildi.`);
            })}>
              Sayfa {pageNumber}’i Üst/Alt İkiye Böl
            </button>
          </>
        )}

        {/* FAZ 5: Layer Manager */}
        {tab === 'layers' && (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={newLayerName} onChange={(e) => setNewLayerName(e.target.value)} placeholder="Yeni katman adı..." className="nx-mode-pill" style={{ flex: 1, height: 32, fontWeight: 400 }} />
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                style={{ height: 32 }}
                onClick={() => {
                  if (!newLayerName.trim()) return;
                  onApplyAnnotation({ ...annotation, layers: addCustomLayer(layers, newLayerName) }, `Katman Eklendi: ${newLayerName}`);
                  setNewLayerName('');
                }}
              >
                Ekle
              </button>
            </div>
            {layers.map((l) => (
              <div key={l.id} className="nx-cap-row" style={{ gap: 4 }}>
                <span style={{ fontWeight: l.visible ? 600 : 400, opacity: l.visible ? 1 : 0.5 }}>{l.name}</span>
                <div style={{ display: 'flex', gap: 2 }}>
                  <button type="button" className="nx-icon-btn" style={{ width: 24, height: 24 }} onClick={() => onApplyAnnotation({ ...annotation, layers: moveLayer(layers, l.id, -1) }, 'Katman Sırası')}>↑</button>
                  <button type="button" className="nx-icon-btn" style={{ width: 24, height: 24 }} onClick={() => onApplyAnnotation({ ...annotation, layers: moveLayer(layers, l.id, 1) }, 'Katman Sırası')}>↓</button>
                  <button type="button" className="nx-icon-btn" style={{ width: 24, height: 24 }} onClick={() => onApplyAnnotation({ ...annotation, layers: toggleLayerVisibility(layers, l.id) }, 'Katman Görünürlük')}>
                    {l.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button type="button" className="nx-icon-btn" style={{ width: 24, height: 24 }} onClick={() => onApplyAnnotation({ ...annotation, layers: toggleLayerLock(layers, l.id) }, 'Katman Kilit')}>
                    {l.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                  {l.kind === 'custom' && (
                    <button type="button" className="nx-icon-btn" style={{ width: 24, height: 24, color: 'var(--nx-danger)' }} onClick={() => onApplyAnnotation({ ...annotation, layers: removeLayer(layers, l.id) }, 'Katman Silindi')}>×</button>
                  )}
                </div>
              </div>
            ))}
            <div className="nx-settings-hint">
              Not: `pdf-lib` yerleşik yeni OCG sözlüğü yazmadığından dışa aktarmada görünür katmanlar birleştirilir.
            </div>
          </>
        )}

        {/* FAZ 6: Engineering PDF Tools */}
        {tab === 'engineering' && (
          <>
            <div className="nx-settings-hint">
              {annotation.calibration
                ? `Kalibre: 1 ${annotation.calibration.unit} = ${annotation.calibration.pixelsPerUnit.toFixed(2)} px`
                : 'Ölçek kalibrasyonu yok — gerçek mesafe ölçmek için önce 2 nokta kalibre edin.'}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="number" min={0.1} step={0.1} value={calibrationInput.value} onChange={(e) => onChangeCalibrationInput({ ...calibrationInput, value: Number(e.target.value) || 10 })} className="nx-mode-pill" style={{ width: 90, height: 32 }} />
              <select value={calibrationInput.unit} onChange={(e) => onChangeCalibrationInput({ ...calibrationInput, unit: e.target.value as MeasurementUnit })} className="nx-mode-pill" style={{ height: 32 }}>
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="m">m</option>
                <option value="in">inch</option>
              </select>
              <button type="button" className={`nx-btn ${measureAction === 'calibrate' ? 'nx-btn-primary' : 'nx-btn-secondary'}`} style={{ height: 32, flex: 1 }} onClick={() => onChangeMeasureAction('calibrate')}>
                2 Nokta Kalibre
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
              {([
                ['distance', 'Mesafe'],
                ['diameter', 'Çap Ø'],
                ['radius', 'Yarıçap R'],
                ['angle', 'Açı °'],
                ['area', 'Alan'],
                ['none', 'İptal'],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" className={`nx-btn ${measureAction === id ? 'nx-btn-primary' : 'nx-btn-secondary'}`} style={{ height: 28, fontSize: 11.5 }} onClick={() => onChangeMeasureAction(id)}>
                  {label}
                </button>
              ))}
            </div>

            <div style={{ fontWeight: 600, marginTop: 4 }}>Teknik Sembol Kütüphanesi (GD&T / Datum)</div>
            <input value={symbolNote} onChange={(e) => setSymbolNote(e.target.value)} placeholder="Sembol notu (ör. 0.05 A)" className="nx-mode-pill" style={{ height: 30, fontWeight: 400 }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              {TECHNICAL_SYMBOL_LIBRARY.map((def) => (
                <button
                  key={def.key}
                  type="button"
                  className="nx-btn nx-btn-secondary"
                  style={{ height: 32, fontSize: 13 }}
                  title={def.label}
                  onClick={() => {
                    const sym: PdfTechnicalSymbol = {
                      id: createId('sym'),
                      symbolKey: def.key,
                      glyph: def.glyph,
                      label: def.label,
                      note: symbolNote.trim(),
                      x: 120 + ((annotation.symbols?.length ?? 0) % 4) * 32,
                      y: 120 + ((annotation.symbols?.length ?? 0) % 4) * 28,
                      size: 16,
                      color: '#0F1B2D',
                      layerId: 'layer-measurements',
                    };
                    onApplyAnnotation({ ...annotation, symbols: [...(annotation.symbols ?? []), sym] }, `Sembol: ${def.label}`);
                  }}
                >
                  {def.glyph}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="nx-btn nx-btn-primary"
              onClick={() => {
                const md = buildTechnicalInspectionReport(
                  record.title,
                  pageNumber,
                  annotation.calibration,
                  annotation.measurements ?? [],
                  annotation.symbols ?? []
                );
                triggerBytesDownload(new TextEncoder().encode(md), `${baseName}-rapor-s${pageNumber}.md`, 'text/markdown;charset=utf-8');
                setStatusMsg('Teknik inceleme raporu indirildi.');
              }}
            >
              İnceleme Raporu İndir (.md)
            </button>
          </>
        )}

        {/* FAZ 7: Security & Optimization */}
        {tab === 'security' && (
          <>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy || !pdfDoc} onClick={() => void runSafe(async () => {
              if (!pdfDoc) return;
              const pagesText: Array<{ pageNumber: number; text: string }> = [];
              for (let p = 1; p <= Math.min(pdfDoc.numPages, 15); p += 1) {
                const { fullText } = await extractPageTextSpans(pdfDoc, p, 1, 0);
                pagesText.push({ pageNumber: p, text: fullText });
              }
              const findings = detectSensitiveData(pagesText);
              setStatusMsg(findings.length === 0 ? 'Hassas bilgi deseni tespit edilmedi.' : `${findings.length} olası hassas veri: ${findings.slice(0, 5).map((f) => `${f.label} (s.${f.pageNumber})`).join(', ')}`);
            })}>
              Hassas Bilgi Tara (TC/IBAN/E-posta)
            </button>

            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runSafe(async () => {
              triggerBytesDownload(await scrubPdfMetadata(pdfBytes), `${baseName}-temiz-metadata.pdf`);
              setStatusMsg('Tüm metadata temizlenip yeni PDF indirildi.');
            })}>
              Metadata Temizle & İndir
            </button>

            <button type="button" className="nx-btn nx-btn-danger" disabled={busy || !(annotation.redactions?.length)} onClick={() => void runSafe(async () => {
              const map = new Map([[pageNumber, { rects: annotation.redactions ?? [], coordWidth: annotation.coordWidth ?? 760, coordHeight: annotation.coordHeight ?? 1020 }]]);
              const { bytes } = await applyPermanentRedactionToPdf(pdfBytes, map);
              const forbidden = (annotation.redactions ?? []).map((r) => r.matchedText ?? '').filter(Boolean);
              const check = await verifyRedactionClean(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, pageNumber, forbidden);
              triggerBytesDownload(bytes, `${baseName}-redacted.pdf`);
              setStatusMsg(
                check.clean
                  ? `Kalıcı redaksiyon uygulandı ve doğrulandı (Sayfa ${pageNumber} piksellere yakıldı; metin katmanı silindi).`
                  : `Uyarı: Bazı terimler hala okunabiliyor: ${check.leakedTerms.join(', ')}`
              );
            })}>
              Kalıcı Redaksiyon Uygula ({annotation.redactions?.length ?? 0} alan)
            </button>

            <div style={{ fontWeight: 600, marginTop: 6 }}>Optimizasyon & Yapı Kontrolü</div>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runSafe(async () => {
              const rep = await validatePdfStructure(pdfBytes);
              setStatusMsg(rep.message);
            })}>
              PDF Yapısını Doğrula
            </button>
            <div style={{ display: 'flex', gap: 6 }}>
              <select value={optPreset} onChange={(e) => setOptPreset(e.target.value as OptimizePreset)} className="nx-mode-pill" style={{ flex: 1, height: 32 }}>
                <option value="high">Yüksek (Vektör koru)</option>
                <option value="balanced">Dengeli (JPEG %78)</option>
                <option value="compact">Küçük (JPEG %56)</option>
              </select>
              <button type="button" className="nx-btn nx-btn-primary" style={{ height: 32 }} disabled={busy} onClick={() => void runSafe(async () => {
                const res = await optimizePdfBuffer(pdfBytes, optPreset);
                triggerBytesDownload(res.bytes, `${baseName}-opt.pdf`);
                setStatusMsg(`Optimize edildi: ${(res.originalSize / 1024).toFixed(1)} KB → ${(res.optimizedSize / 1024).toFixed(1)} KB (%${res.savedPercent}).`);
              })}>
                Optimize Et
              </button>
            </div>
          </>
        )}

        {/* FAZ 8: Automatic Cleanup */}
        {tab === 'cleanup' && (
          <>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={!pdfCanvas} onClick={() => {
              if (!pdfCanvas) return;
              const res = detectBlankPageFromCanvas(pdfCanvas);
              setStatusMsg(res.isBlank ? `Sayfa ${pageNumber} boş görünüyor (beyaz oranı %${(res.whiteRatio * 100).toFixed(1)}).` : `Sayfa ${pageNumber} dolu (beyaz oranı %${(res.whiteRatio * 100).toFixed(1)}).`);
            }}>
              Boş Sayfa Kontrolü
            </button>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={!pdfCanvas} onClick={() => {
              if (!pdfCanvas) return;
              const crop = detectAutoCropMargins(pdfCanvas);
              onApplyAnnotation({ ...annotation, crop }, 'Auto Crop');
              setStatusMsg(`Önerilen kırpma uygulandı: Üst %${crop.top}, Alt %${crop.bottom}, Sol %${crop.left}, Sağ %${crop.right}.`);
            }}>
              Otomatik Kırp (Auto Crop)
            </button>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy || !pdfDoc} onClick={() => void runSafe(async () => {
              if (!pdfDoc) return;
              const fonts = await inspectPdfFonts(pdfDoc, pageNumber);
              setStatusMsg(fonts.length ? `Fontlar: ${fonts.join(', ')}` : 'Bu sayfada font bilgisi bulunamadı.');
            })}>
              Font Analizi
            </button>
            <button type="button" className="nx-btn nx-btn-secondary" disabled={busy || !pdfDoc} onClick={() => void runSafe(async () => {
              if (!pdfDoc) return;
              const links = await extractPdfLinks(pdfDoc, pageNumber);
              setStatusMsg(links.length ? `Bağlantılar (${links.length}): ${links.map((l) => l.url).join(' | ')}` : 'Bu sayfada harici bağlantı yok.');
            })}>
              Bağlantıları Listele
            </button>
            <button type="button" className="nx-btn nx-btn-primary" disabled={busy || textSpans.length === 0} onClick={() => void runSafe(async () => {
              const rows = extractTablesFromSpans(textSpans);
              const xlsx = await buildXlsxFromRows(`Sayfa_${pageNumber}`, rows);
              triggerBytesDownload(xlsx, `${baseName}-tablo-s${pageNumber}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
              setStatusMsg(`${rows.length} satır XLSX olarak dışa aktarıldı.`);
            })}>
              Tabloyu XLSX Çıkar ({textSpans.length} span)
            </button>
          </>
        )}

        {/* FAZ 9: History & Checkpoints */}
        {tab === 'history' && (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={cpLabel} onChange={(e) => setCpLabel(e.target.value)} placeholder="Kayıt noktası adı..." className="nx-mode-pill" style={{ flex: 1, height: 32, fontWeight: 400 }} />
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                style={{ height: 32 }}
                onClick={() => {
                  history.createCheckpoint(annotation, cpLabel);
                  setCpLabel('');
                  setStatusMsg('Kayıt noktası oluşturuldu.');
                }}
              >
                Kaydet
              </button>
            </div>
            <div style={{ fontWeight: 600 }}>İşlem Geçmişi</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {history.listEntries().map((entry, idx) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`nx-btn ${entry.isCurrent ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
                  style={{ height: 28, justifyContent: 'space-between', fontSize: 11.5 }}
                  onClick={() => onJumpHistory(idx)}
                >
                  <span>{idx + 1}. {entry.label}</span>
                  <span style={{ opacity: 0.7 }}>{new Date(entry.timestamp).toLocaleTimeString('tr-TR')}</span>
                </button>
              ))}
            </div>
            {history.listCheckpoints().length > 0 && (
              <>
                <div style={{ fontWeight: 600, marginTop: 6 }}>Kayıt Noktaları</div>
                {history.listCheckpoints().map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    className="nx-btn nx-btn-secondary"
                    style={{ height: 28, justifyContent: 'space-between', fontSize: 11.5 }}
                    onClick={() => {
                      const restored = history.restoreCheckpoint(cp.id);
                      if (restored) onApplyAnnotation(restored, `Geri Yüklendi: ${cp.label}`);
                    }}
                  >
                    <span>{cp.label}</span>
                    <span>Yükle</span>
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

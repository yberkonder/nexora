import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Download, FileOutput, Lock, Upload } from 'lucide-react';
import {
  listNotebookPages,
  listNotebooks,
  loadPageElements,
} from '../../services/storage/notebookRepository';
import { listPdfs } from '../../services/storage/pdfRepository';
import { loadPageStrokes } from '../../services/storage/strokeRepository';
import { listWorkspacePresets } from '../../services/storage/workspaceRepository';
import type { NotebookRecord, PageElement } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';
import type { WorkspacePreset } from '../../types/workspace';
import { exportNotebookToPdf } from '../notebook/exportNotebookPdf';
import { buildEditedPdfBytes } from '../pdf-center/exportAnnotatedPdf';
import { extractPageTextSpans, loadPdfDocument } from '../pdf-center/pdfLoader';
import {
  compressPdfBuffer,
  imagesToPdfBuffer,
  mergePdfBuffers,
  parsePageRanges,
  splitPdfBuffer,
  triggerBytesDownload,
} from '../pdf-center/pdfOperations';
import { renderPageTemplate, renderStrokeList } from '../stylus/engine/renderer';
import {
  buildDocxFromSections,
  buildNotebookMarkdown,
  buildXlsxFromRows,
  encryptBytesAesGcm,
} from './officeExport';
import {
  exportFullWorkspaceZip,
  exportWorkspacePresetZip,
  validateAndRestoreZipBackup,
} from './zipBackupService';

export function ExportCenterView() {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<'pdf' | 'notebook' | 'convert' | 'workspace' | 'backup'>('pdf');

  const [pdfs, setPdfs] = useState<PdfRecord[]>([]);
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [presets, setPresets] = useState<WorkspacePreset[]>([]);

  const [selectedPdfId, setSelectedPdfId] = useState('');
  const [selectedNbId, setSelectedNbId] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [pageRange, setPageRange] = useState('1-1');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [p, n, w] = await Promise.all([listPdfs(), listNotebooks(), listWorkspacePresets()]);
    setPdfs(p);
    setNotebooks(n);
    setPresets(w);
    if (!selectedPdfId && p[0]) setSelectedPdfId(p[0].id);
    if (!selectedNbId && n[0]) setSelectedNbId(n[0].id);
    if (!selectedPresetId && w[0]) setSelectedPresetId(w[0].id);
  }, [selectedPdfId, selectedNbId, selectedPresetId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activePdf = pdfs.find((p) => p.id === selectedPdfId) ?? null;
  const activeNb = notebooks.find((n) => n.id === selectedNbId) ?? null;
  const activePreset = presets.find((w) => w.id === selectedPresetId) ?? null;

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Dışa aktarma başarısız.');
    } finally {
      setBusy(false);
    }
  };

  /* ---------- PDF Exports ---------- */
  const exportPdfVariant = async (kind: 'edited' | 'original' | 'range' | 'compressed' | 'encrypted') => {
    if (!activePdf?.localBlob) {
      throw new Error('Bu işlem için yerel içerikli bir PDF seçin (Drive PDF önce açılmalıdır).');
    }
    const base = activePdf.title.replace(/\.pdf$/i, '');

    if (kind === 'original') {
      triggerBytesDownload(new Uint8Array(activePdf.localBlob), `${base}-original.pdf`);
      setMessage('Orijinal PDF (açıklamasız) indirildi.');
      return;
    }

    if (kind === 'edited') {
      const out = await buildEditedPdfBytes(activePdf, activePdf.localBlob);
      triggerBytesDownload(out, `${base}-edited.pdf`);
      setMessage('Düzenlenmiş / açıklamalı PDF indirildi.');
      return;
    }

    if (kind === 'range') {
      const pages = parsePageRanges(pageRange, Math.max(1, activePdf.pageCount || 1));
      const out = await splitPdfBuffer(activePdf.localBlob, pages);
      triggerBytesDownload(out, `${base}-secili.pdf`);
      setMessage(`Seçili sayfalar (${pages.join(', ')}) indirildi.`);
      return;
    }

    if (kind === 'compressed') {
      const res = await compressPdfBuffer(activePdf.localBlob);
      triggerBytesDownload(res.bytes, `${base}-compressed.pdf`);
      setMessage(`Sıkıştırılmış PDF indirildi (${(res.originalSize / 1024).toFixed(1)} KB → ${(res.compressedSize / 1024).toFixed(1)} KB).`);
      return;
    }

    const edited = await buildEditedPdfBytes(activePdf, activePdf.localBlob);
    const encrypted = await encryptBytesAesGcm(edited, password);
    triggerBytesDownload(encrypted, `${base}.nexora-enc.json`, 'application/json');
    setMessage('AES-256-GCM şifreli paket indirildi. (Tarayıcıda saf pdf-lib yerel PDF trailer şifrelemesi desteklemediğinden gerçek Web Crypto şifrelemesi uygulanmıştır.)');
  };

  /* ---------- Notebook Exports ---------- */
  const exportNotebookVariant = async (kind: 'pdf' | 'png' | 'jpg' | 'md' | 'docx') => {
    if (!activeNb) throw new Error('Lütfen bir defter seçin.');
    const pages = await listNotebookPages(activeNb.id);
    const base = activeNb.title.replace(/[^\w\s-]/g, '').trim() || 'notebook';

    if (kind === 'pdf') {
      await exportNotebookToPdf(activeNb, pages);
      setMessage(`"${activeNb.title}" PDF olarak indirildi.`);
      return;
    }

    if (kind === 'png' || kind === 'jpg') {
      const page = pages[0];
      if (!page) throw new Error('Defterde sayfa bulunamadı.');
      const strokes = await loadPageStrokes(page.id);
      const canvas = document.createElement('canvas');
      canvas.width = page.width;
      canvas.height = page.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas oluşturulamadı.');
      renderPageTemplate(ctx, page.width, page.height, page.template, 'light');
      renderStrokeList(ctx, page.width, page.height, strokes, 'light');
      const mime = kind === 'png' ? 'image/png' : 'image/jpeg';
      const a = document.createElement('a');
      a.href = canvas.toDataURL(mime, 0.92);
      a.download = `${base}-s1.${kind}`;
      a.click();
      setMessage(`"${activeNb.title}" ilk sayfa ${kind.toUpperCase()} olarak indirildi.`);
      return;
    }

    const elementsByPage = new Map<string, PageElement[]>();
    const strokeCountByPage = new Map<string, number>();
    for (const p of pages) {
      elementsByPage.set(p.id, await loadPageElements(p.id));
      strokeCountByPage.set(p.id, (await loadPageStrokes(p.id)).length);
    }

    const { markdown, warnings } = buildNotebookMarkdown(activeNb, pages, elementsByPage, strokeCountByPage);

    if (kind === 'md') {
      triggerBytesDownload(new TextEncoder().encode(markdown), `${base}.md`, 'text/markdown;charset=utf-8');
      setMessage(`Markdown indirildi.${warnings.length ? ` Uyarı: ${warnings.join(' ')}` : ''}`);
      return;
    }

    const sections = pages.map((p, idx) => ({
      heading: `${idx + 1}. ${p.title}`,
      paragraphs: (elementsByPage.get(p.id) ?? []).map((el) =>
        el.type === 'text'
          ? el.content
          : el.type === 'formula'
            ? `${el.expression} ${el.unit ?? ''} — ${el.note}`
            : el.type === 'table'
              ? el.rows.map((r) => r.join(' | ')).join('\n')
              : '[Görsel/Şekil öğesi]'
      ),
    }));
    const docx = await buildDocxFromSections(activeNb.title, sections);
    triggerBytesDownload(
      docx,
      `${base}.docx`,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    setMessage(`DOCX indirildi.${warnings.length ? ` Uyarı: ${warnings.join(' ')}` : ''}`);
  };

  /* ---------- PDF Conversions ---------- */
  const convertPdf = async (kind: 'docx' | 'xlsx') => {
    if (!activePdf?.localBlob) throw new Error('Yerel PDF seçin.');
    const doc = await loadPdfDocument(activePdf.localBlob);
    const base = activePdf.title.replace(/\.pdf$/i, '');

    if (kind === 'docx') {
      const sections: Array<{ heading: string; paragraphs: string[] }> = [];
      for (let p = 1; p <= doc.numPages; p += 1) {
        const { fullText } = await extractPageTextSpans(doc, p, 1, 0);
        sections.push({ heading: `Sayfa ${p}`, paragraphs: [fullText || '(Metin katmanı yok)'] });
      }
      const docx = await buildDocxFromSections(base, sections);
      triggerBytesDownload(docx, `${base}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      setMessage('PDF metin katmanı DOCX olarak dönüştürüldü. Uyarı: Karmaşık grafik/sütun düzeni birebir korunamayabilir.');
      return;
    }

    const rows: string[][] = [['Sayfa', 'Metin İçeriği']];
    for (let p = 1; p <= doc.numPages; p += 1) {
      const { fullText } = await extractPageTextSpans(doc, p, 1, 0);
      rows.push([String(p), fullText]);
    }
    const xlsx = await buildXlsxFromRows('PDF_Metin', rows);
    triggerBytesDownload(xlsx, `${base}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    setMessage('PDF sayfaları XLSX tablosuna aktarıldı. Uyarı: Taranmış tablolar için önce OCR gerekir.');
  };

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 960 }}>
        <section className="nx-card nx-settings-section">
          <h1 className="nx-placeholder-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileOutput size={19} color="var(--nx-accent)" />
            <span>Export Center — Dışa Aktarma Merkezi</span>
          </h1>
          <div className="nx-segmented" style={{ flexWrap: 'wrap' }}>
            <button type="button" className={tab === 'pdf' ? 'is-active' : ''} onClick={() => setTab('pdf')}>PDF Dışa Aktar</button>
            <button type="button" className={tab === 'notebook' ? 'is-active' : ''} onClick={() => setTab('notebook')}>Notebook</button>
            <button type="button" className={tab === 'convert' ? 'is-active' : ''} onClick={() => setTab('convert')}>Dönüştürme</button>
            <button type="button" className={tab === 'workspace' ? 'is-active' : ''} onClick={() => setTab('workspace')}>Çalışma Alanı</button>
            <button type="button" className={tab === 'backup' ? 'is-active' : ''} onClick={() => setTab('backup')}>ZIP Yedekleme</button>
          </div>
          {message && <div className="nx-cap-note" style={{ marginTop: 0 }}>{message}</div>}
        </section>

        {tab === 'pdf' && (
          <section className="nx-card nx-settings-section">
            <select value={selectedPdfId} onChange={(e) => setSelectedPdfId(e.target.value)} className="nx-mode-pill" style={{ height: 36 }}>
              <option value="">PDF seç...</option>
              {pdfs.map((p) => (
                <option key={p.id} value={p.id}>{p.title} ({p.source})</option>
              ))}
            </select>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void runAction(() => exportPdfVariant('edited'))}>
                <Download size={14} /> Düzenlenmiş / Açıklamalı PDF
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportPdfVariant('original'))}>
                Orijinal PDF (Açıklamasız)
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportPdfVariant('compressed'))}>
                Sıkıştırılmış PDF
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="Sayfa aralığı (ör. 1-2, 4)" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportPdfVariant('range'))}>
                Seçili Sayfaları İndir
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Şifre (min. 4 karakter)" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportPdfVariant('encrypted'))}>
                <Lock size={14} /> Şifreli Paket İndir (AES-256-GCM)
              </button>
            </div>

            <div className="nx-settings-hint">Çoklu PDF Birleştirerek Dışa Aktar:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {pdfs.filter((p) => p.localBlob).map((p) => {
                const checked = mergeIds.includes(p.id);
                return (
                  <label key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                    <input type="checkbox" checked={checked} onChange={() => setMergeIds((prev) => checked ? prev.filter((id) => id !== p.id) : [...prev, p.id])} />
                    {p.title}
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              className="nx-btn nx-btn-secondary"
              style={{ alignSelf: 'flex-start' }}
              disabled={busy || mergeIds.length < 2}
              onClick={() =>
                void runAction(async () => {
                  const buffers = mergeIds.map((id) => pdfs.find((p) => p.id === id)?.localBlob).filter((b): b is ArrayBuffer => Boolean(b));
                  const merged = await mergePdfBuffers(buffers);
                  triggerBytesDownload(merged, `nexora-merged-${new Date().toISOString().slice(0, 10)}.pdf`);
                  setMessage(`${buffers.length} PDF birleştirilip indirildi.`);
                })
              }
            >
              Seçili PDF’leri Birleştir & İndir
            </button>
          </section>
        )}

        {tab === 'notebook' && (
          <section className="nx-card nx-settings-section">
            <select value={selectedNbId} onChange={(e) => setSelectedNbId(e.target.value)} className="nx-mode-pill" style={{ height: 36 }}>
              {notebooks.map((n) => (
                <option key={n.id} value={n.id}>{n.title}</option>
              ))}
            </select>
            <div className="nx-settings-hint">
              PDF/PNG/JPG formatları el yazısını tam korur. DOCX ve Markdown yalnızca yazılı metin, tablo ve formül içeriğini taşır (el yazısı çizimleri için uyarı gösterilir).
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void runAction(() => exportNotebookVariant('pdf'))}>PDF</button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportNotebookVariant('png'))}>PNG</button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportNotebookVariant('jpg'))}>JPG</button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportNotebookVariant('docx'))}>DOCX</button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => exportNotebookVariant('md'))}>Markdown</button>
            </div>
          </section>
        )}

        {tab === 'convert' && (
          <section className="nx-card nx-settings-section">
            <select value={selectedPdfId} onChange={(e) => setSelectedPdfId(e.target.value)} className="nx-mode-pill" style={{ height: 36 }}>
              <option value="">PDF seç...</option>
              {pdfs.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
            <div className="nx-settings-hint">
              Uyarı: PDF → DOCX / XLSX dönüşümleri metin katmanı üzerinden yapılır; karmaşık grafikler veya taranmış sayfalar birebir korunamayabilir.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void runAction(() => convertPdf('docx'))}>PDF → DOCX</button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => void runAction(() => convertPdf('xlsx'))}>PDF → XLSX</button>
              <label className="nx-btn nx-btn-secondary" style={{ cursor: 'pointer' }}>
                Görseller → Tek PDF
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    if (!files.length) return;
                    void runAction(async () => {
                      const items = await Promise.all(files.map(async (f) => ({ bytes: await f.arrayBuffer(), mimeType: f.type })));
                      const pdfBytes = await imagesToPdfBuffer(items);
                      triggerBytesDownload(pdfBytes, `nexora-gorseller-${new Date().toISOString().slice(0, 10)}.pdf`);
                      setMessage(`${files.length} görsel PDF olarak indirildi.`);
                    });
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </section>
        )}

        {tab === 'workspace' && (
          <section className="nx-card nx-settings-section">
            {presets.length === 0 ? (
              <div className="nx-settings-hint">
                Henüz kayıtlı çalışma alanı ön ayarı yok. Workspace ekranından “Alanı Kaydet” ile oluşturabilirsiniz.
              </div>
            ) : (
              <>
                <select value={selectedPresetId} onChange={(e) => setSelectedPresetId(e.target.value)} className="nx-mode-pill" style={{ height: 36 }}>
                  {presets.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.category})</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="nx-btn nx-btn-primary"
                  style={{ alignSelf: 'flex-start' }}
                  disabled={busy || !activePreset}
                  onClick={() =>
                    void runAction(async () => {
                      if (!activePreset) return;
                      const zip = await exportWorkspacePresetZip(activePreset);
                      triggerBytesDownload(zip, `nexora-workspace-${activePreset.name.replace(/[^\w-]/g, '_')}.zip`, 'application/zip');
                      setMessage(`"${activePreset.name}" çalışma alanı paketi (PDF + Notlar + Bağlantılar) indirildi.`);
                    })
                  }
                >
                  <Archive size={15} /> Çalışma Alanı ZIP Paketi İndir
                </button>
              </>
            )}
          </section>
        )}

        {tab === 'backup' && (
          <section className="nx-card nx-settings-section">
            <div className="nx-settings-hint">
              Tüm klasörler, defterler, el yazısı çizgileri, tablo/formül öğeleri, PDF açıklamaları, çalışma alanları, bağlantılar, etiketler, sözlük ve ayarlar doğrulanabilir tek bir ZIP arşivinde yedeklenir.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const { bytes, manifest } = await exportFullWorkspaceZip();
                    triggerBytesDownload(bytes, `nexora-backup-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip');
                    setMessage(`ZIP yedeği indirildi (${manifest.counts.notebooks} defter, ${manifest.counts.strokes} çizgi, ${manifest.counts.annotations} PDF sayfa notu).`);
                  })
                }
              >
                <Archive size={15} /> Tam ZIP Yedeği Oluştur
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" disabled={busy} onClick={() => restoreInputRef.current?.click()}>
                <Upload size={15} /> ZIP Yedeğinden Geri Yükle
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".zip,application/zip"
                style={{ display: 'none' }}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void runAction(async () => {
                    const res = await validateAndRestoreZipBackup(await file.arrayBuffer());
                    setMessage(res.summary);
                    await refresh();
                  });
                  e.target.value = '';
                }}
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

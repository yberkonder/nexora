import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { savePdfRecord } from '../../services/storage/pdfRepository';
import type { PdfCropBox, PdfRecord } from '../../types/pdf';
import { createId } from '../../utils/id';
import {
  compressPdfBuffer,
  extractPdfFormFields,
  imagesToPdfBuffer,
  mergePdfBuffers,
  parsePageRanges,
  splitPdfBuffer,
  type PdfFormFieldInfo,
} from './pdfOperations';

interface PdfStudioToolsModalProps {
  open: boolean;
  onClose: () => void;
  localPdfs: PdfRecord[];
  activeRecord?: PdfRecord;
  activeBytes?: ArrayBuffer;
  activeCrop?: PdfCropBox;
  onSaveCrop?: (crop: PdfCropBox) => void;
  onSaveFormValues?: (values: Record<string, string | boolean>) => void;
  onCreatedPdf?: () => void;
}

export function PdfStudioToolsModal({
  open,
  onClose,
  localPdfs,
  activeRecord,
  activeBytes,
  activeCrop,
  onSaveCrop,
  onSaveFormValues,
  onCreatedPdf,
}: PdfStudioToolsModalProps) {
  const [tab, setTab] = useState<'merge' | 'split' | 'img2pdf' | 'compress' | 'forms' | 'crop'>(
    activeRecord ? 'forms' : 'merge'
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [splitSpec, setSplitSpec] = useState('1-1');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [formFields, setFormFields] = useState<PdfFormFieldInfo[]>([]);
  const [formDraft, setFormDraft] = useState<Record<string, string | boolean>>({});
  const [cropDraft, setCropDraft] = useState<PdfCropBox>(
    activeCrop ?? { top: 0, right: 0, bottom: 0, left: 0 }
  );

  useEffect(() => {
    if (!open || !activeBytes || tab !== 'forms') return;
    extractPdfFormFields(activeBytes)
      .then((fields) => {
        setFormFields(fields);
        const init: Record<string, string | boolean> = {};
        for (const f of fields) {
          init[f.name] = activeRecord?.formValues?.[f.name] ?? f.value;
        }
        setFormDraft(init);
      })
      .catch(() => setFormFields([]));
  }, [open, activeBytes, tab, activeRecord]);

  if (!open) return null;

  const createLibraryPdf = async (title: string, bytes: Uint8Array) => {
    const now = Date.now();
    await savePdfRecord({
      id: createId('pdf'),
      title,
      source: 'local',
      size: bytes.byteLength,
      pageCount: 0,
      modifiedTime: new Date(now).toISOString(),
      localBlob: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      createdAt: now,
      updatedAt: now,
    });
    onCreatedPdf?.();
  };

  const handleMerge = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const buffers = selectedIds
        .map((id) => localPdfs.find((p) => p.id === id)?.localBlob)
        .filter((b): b is ArrayBuffer => Boolean(b));
      if (buffers.length < 2) throw new Error('Birleştirmek için en az 2 yerel PDF seçin.');
      const merged = await mergePdfBuffers(buffers);
      await createLibraryPdf(`Birlesik_${new Date().toISOString().slice(0, 10)}.pdf`, merged);
      setMessage('Yeni birleştirilmiş PDF kütüphaneye eklendi (orijinaller korundu).');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Birleştirme başarısız.');
    } finally {
      setBusy(false);
    }
  };

  const handleSplit = async () => {
    if (!activeBytes || !activeRecord) return;
    setBusy(true);
    setMessage(null);
    try {
      const total = Math.max(1, activeRecord.pageCount || 1);
      const pages = parsePageRanges(splitSpec, total);
      const out = await splitPdfBuffer(activeBytes, pages);
      const baseName = activeRecord.title.replace(/\.pdf$/i, '');
      await createLibraryPdf(`${baseName}_bolunmus.pdf`, out);
      setMessage(`Sayfalar (${pages.join(', ')}) ayrı bir PDF olarak kaydedildi.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Bölme başarısız.');
    } finally {
      setBusy(false);
    }
  };

  const handleImagesToPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const loaded = await Promise.all(
        files.map(async (f) => ({ bytes: await f.arrayBuffer(), mimeType: f.type }))
      );
      const out = await imagesToPdfBuffer(loaded);
      await createLibraryPdf(`Gorseller_${new Date().toISOString().slice(0, 10)}.pdf`, out);
      setMessage(`${files.length} görsel yeni bir PDF dosyasına dönüştürüldü.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Dönüştürme başarısız.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleCompress = async () => {
    if (!activeBytes || !activeRecord) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await compressPdfBuffer(activeBytes);
      const baseName = activeRecord.title.replace(/\.pdf$/i, '');
      await createLibraryPdf(`${baseName}_sikistirilmis.pdf`, res.bytes);
      const origKb = (res.originalSize / 1024).toFixed(1);
      const nextKb = (res.compressedSize / 1024).toFixed(1);
      setMessage(`Sıkıştırılmış kopya kaydedildi: ${origKb} KB → ${nextKb} KB.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Sıkıştırma başarısız.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 20, 35, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="nx-card"
        style={{
          width: 'min(620px, 100%)',
          maxHeight: '85vh',
          overflowY: 'auto',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="nx-settings-title">PDF Studio Araçları</h2>
          <button type="button" className="nx-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="nx-segmented" style={{ flexWrap: 'wrap' }}>
          <button type="button" className={tab === 'merge' ? 'is-active' : ''} onClick={() => setTab('merge')}>Birleştir</button>
          <button type="button" className={tab === 'img2pdf' ? 'is-active' : ''} onClick={() => setTab('img2pdf')}>Görsel→PDF</button>
          {activeRecord && (
            <>
              <button type="button" className={tab === 'split' ? 'is-active' : ''} onClick={() => setTab('split')}>Böl</button>
              <button type="button" className={tab === 'compress' ? 'is-active' : ''} onClick={() => setTab('compress')}>Sıkıştır</button>
              <button type="button" className={tab === 'forms' ? 'is-active' : ''} onClick={() => setTab('forms')}>Form Doldur</button>
              <button type="button" className={tab === 'crop' ? 'is-active' : ''} onClick={() => setTab('crop')}>Kırp</button>
            </>
          )}
        </div>

        {tab === 'merge' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nx-settings-hint">Birleştirmek istediğiniz yerel PDF’leri sırayla işaretleyin (orijinaller korunur):</div>
            {localPdfs.map((pdf) => {
              const checked = selectedIds.includes(pdf.id);
              return (
                <label key={pdf.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        checked ? prev.filter((id) => id !== pdf.id) : [...prev, pdf.id]
                      )
                    }
                  />
                  <span>{pdf.title}</span>
                </label>
              );
            })}
            <button type="button" className="nx-btn nx-btn-primary" disabled={busy || selectedIds.length < 2} onClick={() => void handleMerge()}>
              Seçilenleri Yeni PDF Olarak Birleştir
            </button>
          </div>
        )}

        {tab === 'img2pdf' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nx-settings-hint">PNG veya JPG görselleri tek bir A4 PDF dosyasına dönüştürür:</div>
            <input type="file" accept="image/png,image/jpeg" multiple onChange={handleImagesToPdf} />
          </div>
        )}

        {tab === 'split' && activeRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nx-settings-hint">
              Ayrılacak sayfa aralığını girin (Toplam {activeRecord.pageCount || 1} sayfa, örn. <code>1-2, 4</code>):
            </div>
            <input type="text" value={splitSpec} onChange={(e) => setSplitSpec(e.target.value)} className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
            <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void handleSplit()}>
              Yeni PDF Olarak Ayır
            </button>
          </div>
        )}

        {tab === 'compress' && activeRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nx-settings-hint">
              Object stream paketleme ile orijinali bozmadan yeni sıkıştırılmış kopya üretir.
            </div>
            <button type="button" className="nx-btn nx-btn-primary" disabled={busy} onClick={() => void handleCompress()}>
              Sıkıştırılmış Kopya Oluştur
            </button>
          </div>
        )}

        {tab === 'forms' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {formFields.length === 0 ? (
              <div className="nx-settings-hint">
                Bu PDF’de doldurulabilir etkileşimli AcroForm alanı tespit edilmedi. Metin eklemek için “Metin Düzenle → Yeni Metin” aracını kullanabilirsiniz.
              </div>
            ) : (
              <>
                {formFields.map((f) => (
                  <label key={f.name} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                    <span style={{ fontWeight: 600 }}>{f.name}</span>
                    {f.kind === 'checkbox' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(formDraft[f.name])}
                        onChange={(e) => setFormDraft({ ...formDraft, [f.name]: e.target.checked })}
                      />
                    ) : f.kind === 'dropdown' ? (
                      <select
                        value={String(formDraft[f.name] ?? '')}
                        onChange={(e) => setFormDraft({ ...formDraft, [f.name]: e.target.value })}
                        className="nx-mode-pill"
                      >
                        {(f.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={String(formDraft[f.name] ?? '')}
                        onChange={(e) => setFormDraft({ ...formDraft, [f.name]: e.target.value })}
                        className="nx-mode-pill"
                        style={{ height: 34, fontWeight: 400 }}
                      />
                    )}
                  </label>
                ))}
                <button
                  type="button"
                  className="nx-btn nx-btn-primary"
                  onClick={() => {
                    onSaveFormValues?.(formDraft);
                    setMessage('Form değerleri kaydedildi. Dışa Aktar ile yeni PDF’ye yazılır.');
                  }}
                >
                  Form Değerlerini Kaydet
                </button>
              </>
            )}
          </div>
        )}

        {tab === 'crop' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="nx-settings-hint">Dışa aktarmada bu sayfaya uygulanacak kırpma payları (%):</div>
            {(['top', 'right', 'bottom', 'left'] as const).map((edge) => (
              <label key={edge} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <span style={{ width: 64, textTransform: 'capitalize' }}>{edge}: %{cropDraft[edge]}</span>
                <input
                  type="range"
                  min={0}
                  max={35}
                  value={cropDraft[edge]}
                  onChange={(e) => setCropDraft({ ...cropDraft, [edge]: Number(e.target.value) })}
                  style={{ flex: 1 }}
                />
              </label>
            ))}
            <button
              type="button"
              className="nx-btn nx-btn-primary"
              onClick={() => {
                onSaveCrop?.(cropDraft);
                setMessage('Sayfa kırpma ayarları kaydedildi.');
              }}
            >
              Kırpma Ayarını Kaydet
            </button>
          </div>
        )}

        {message && <div className="nx-cap-note" style={{ marginTop: 0 }}>{message}</div>}
      </div>
    </div>
  );
}

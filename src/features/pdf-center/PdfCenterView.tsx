import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  FilePlus2,
  FileText,
  RefreshCw,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  googleDriveProvider,
  hasRemoteFileUpdated,
} from '../../services/cloud-storage';
import {
  deletePdfRecord,
  listPdfs,
  loadAllPdfAnnotations,
  savePdfRecord,
} from '../../services/storage/pdfRepository';
import { useAppStore } from '../../stores/useAppStore';
import type { PdfRecord } from '../../types/pdf';
import { createId } from '../../utils/id';
import { PdfStudioToolsModal } from './PdfStudioToolsModal';
import { PdfViewer } from './PdfViewer';

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PdfCenterView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfs, setPdfs] = useState<PdfRecord[]>([]);
  const [activePdf, setActivePdf] = useState<PdfRecord | null>(null);
  const [activeBytes, setActiveBytes] = useState<ArrayBuffer | null>(null);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatedIds, setUpdatedIds] = useState<Set<string>>(new Set());
  const [toolsOpen, setToolsOpen] = useState(false);

  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  useEffect(() => {
    googleDriveProvider.configure(googleClientId, googlePickerApiKey);
  }, [googleClientId, googlePickerApiKey]);

  const refresh = useCallback(async () => {
    const items = await listPdfs();
    setPdfs(items);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleImportLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const buffer = await file.arrayBuffer();
      const now = Date.now();
      const record: PdfRecord = {
        id: createId('pdf'),
        title: file.name,
        source: 'local',
        size: file.size,
        pageCount: 0,
        modifiedTime: new Date(file.lastModified).toISOString(),
        localBlob: buffer,
        createdAt: now,
        updatedAt: now,
      };
      await savePdfRecord(record);
      await refresh();
      setActivePdf(record);
      setActiveBytes(buffer);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF içe aktarılamadı.');
    } finally {
      e.target.value = '';
    }
  };

  const handlePickFromDrive = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      const files = await googleDriveProvider.pickPdfFiles();
      if (files.length === 0) return;

      const existing = await listPdfs();
      for (const f of files) {
        const match = existing.find((p) => p.driveFileId === f.id);
        if (match) {
          await savePdfRecord({
            ...match,
            title: f.name,
            size: f.size,
            modifiedTime: f.modifiedTime,
            lastSyncedAt: Date.now(),
          });
        } else {
          const now = Date.now();
          await savePdfRecord({
            id: createId('pdf'),
            title: f.name,
            source: 'google-drive',
            driveFileId: f.id,
            size: f.size,
            pageCount: 0,
            modifiedTime: f.modifiedTime,
            lastSyncedAt: now,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      await refresh();
      setStatusMsg(`${files.length} PDF Google Drive’dan listeye eklendi.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive bağlantısı kurulamadı.');
    }
  };

  const handleOpenPdf = async (record: PdfRecord) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (record.source === 'local') {
      if (!record.localBlob) {
        setErrorMsg('Bu yerel PDF dosyasının içeriği bulunamadı.');
        return;
      }
      setActivePdf(record);
      setActiveBytes(record.localBlob);
      return;
    }

    if (!record.driveFileId) {
      setErrorMsg('Google Drive dosya kimliği eksik.');
      return;
    }

    setLoadingMsg(`"${record.title}" Google Drive’dan indiriliyor...`);
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      const meta = await googleDriveProvider.getFileMetadata(record.driveFileId);
      if (hasRemoteFileUpdated(record.modifiedTime, meta.modifiedTime)) {
        setStatusMsg(`"${record.title}" Drive üzerinde güncellenmiş; en güncel sürüm açıldı.`);
        await savePdfRecord({ ...record, modifiedTime: meta.modifiedTime, size: meta.size, lastSyncedAt: Date.now() });
      }
      const bytes = await googleDriveProvider.downloadFile(record.driveFileId, (loaded, total) => {
        if (total > 0) {
          const pct = Math.round((loaded / total) * 100);
          setLoadingMsg(`"${record.title}" indiriliyor (%${pct})...`);
        }
      });
      setActivePdf({ ...record, modifiedTime: meta.modifiedTime, size: meta.size });
      setActiveBytes(bytes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive PDF açılamadı.');
    } finally {
      setLoadingMsg(null);
    }
  };

  const handleCheckUpdates = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const drivePdfs = pdfs.filter((p) => p.source === 'google-drive' && p.driveFileId);
    if (drivePdfs.length === 0) return;
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      const changed = new Set<string>();
      for (const p of drivePdfs) {
        const meta = await googleDriveProvider.getFileMetadata(p.driveFileId!);
        if (hasRemoteFileUpdated(p.modifiedTime, meta.modifiedTime)) {
          changed.add(p.id);
        }
      }
      setUpdatedIds(changed);
      setStatusMsg(
        changed.size > 0
          ? `${changed.size} Drive dosyasında güncelleme tespit edildi.`
          : 'Tüm Google Drive dosyaları güncel.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Güncelleme kontrolü başarısız oldu.');
    }
  };

  const handleBackupAnnotations = async (record: PdfRecord) => {
    if (!record.driveFileId) return;
    try {
      const annotations = await loadAllPdfAnnotations(record.id);
      await googleDriveProvider.backupAnnotations(
        record.driveFileId,
        JSON.stringify({ app: 'NEXORA', pdfId: record.id, driveFileId: record.driveFileId, annotations })
      );
      setStatusMsg(`"${record.title}" açıklamaları Google Drive’a yedeklendi.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Drive yedeklemesi başarısız oldu.');
    }
  };

  const handleDelete = async (record: PdfRecord) => {
    const note =
      record.source === 'google-drive'
        ? 'Bu işlem yalnızca NEXORA listesindeki bağlantıyı ve yerel notları siler; orijinal PDF Google Drive üzerinde korunur.'
        : 'Bu yerel PDF ve üzerindeki tüm notlar silinecektir.';
    if (!window.confirm(`"${record.title}" kaldırılsın mı?\n\n${note}`)) return;
    await deletePdfRecord(record.id);
    await refresh();
  };

  if (activePdf && activeBytes) {
    return (
      <PdfViewer
        record={activePdf}
        pdfBytes={activeBytes}
        onBack={() => {
          setActivePdf(null);
          setActiveBytes(null);
          void refresh();
        }}
        onUpdateRecord={(updated) => {
          setActivePdf(updated);
          void savePdfRecord(updated);
        }}
        onBackupAnnotationsToDrive={
          activePdf.source === 'google-drive' && activePdf.driveFileId
            ? () => void handleBackupAnnotations(activePdf)
            : undefined
        }
      />
    );
  }

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 960 }}>
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18 }}>
                PDF Center — Okuma, İşaretleme & Google Drive
              </h1>
              <div className="nx-settings-hint">
                Orijinal PDF korunur; tüm çizim ve notlarınız NEXORA yerel veritabanında bağımsız saklanır.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                onClick={() => void handlePickFromDrive()}
              >
                <Cloud size={15} />
                <span>Google Drive’dan Seç</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <FilePlus2 size={15} />
                <span>Yerel PDF Ekle</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                onClick={() => setToolsOpen(true)}
              >
                <Wrench size={15} />
                <span>PDF Araçları</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                onClick={() => void handleCheckUpdates()}
              >
                <RefreshCw size={15} />
                <span>Drive Kontrol</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                style={{ display: 'none' }}
                onChange={handleImportLocal}
              />
            </div>
          </div>

          {!googleDriveProvider.isConfigured() && (
            <div className="nx-cap-note" style={{ marginTop: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span>
                Google Drive bağlantısı için <strong>Settings → Google Drive</strong> bölümünden OAuth Client ID ve Picker API Key tanımlayın (dar kapsamlı <code>drive.file</code>).
              </span>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                style={{ height: 28, fontSize: 12 }}
                onClick={() => setActiveSection('settings')}
              >
                Ayarlara Git
              </button>
            </div>
          )}

          {loadingMsg && <div style={{ fontSize: 13, color: 'var(--nx-accent-text)' }}>{loadingMsg}</div>}
          {statusMsg && <div className="nx-cap-note" style={{ marginTop: 0 }}>{statusMsg}</div>}
          {errorMsg && (
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 13 }}>
              {errorMsg}
            </div>
          )}
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pdfs.map((pdf) => (
            <div
              key={pdf.id}
              className="nx-card"
              style={{
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                onClick={() => void handleOpenPdf(pdf)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', flex: 1, minWidth: 220 }}
              >
                <div className="nx-placeholder-icon" style={{ width: 40, height: 40 }}>
                  {pdf.source === 'google-drive' ? <Cloud size={18} /> : <FileText size={18} />}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{pdf.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--nx-text-muted)', display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    <span>{pdf.source === 'google-drive' ? 'Google Drive' : 'Yerel Depolama'}</span>
                    <span>• {formatBytes(pdf.size)}</span>
                    <span>• {new Date(pdf.modifiedTime).toLocaleDateString('tr-TR')}</span>
                    {updatedIds.has(pdf.id) && (
                      <span className="nx-badge nx-badge-unverified" style={{ height: 18 }}>
                        Drive’da Güncellendi
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="nx-btn nx-btn-primary"
                  style={{ height: 32, fontSize: 12 }}
                  onClick={() => void handleOpenPdf(pdf)}
                >
                  Aç
                </button>
                <button
                  type="button"
                  className="nx-icon-btn"
                  style={{ width: 32, height: 32, color: 'var(--nx-danger)' }}
                  onClick={() => void handleDelete(pdf)}
                  title="Kaldır"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}

          {pdfs.length === 0 && (
            <div className="nx-card" style={{ padding: 30, textAlign: 'center', color: 'var(--nx-text-muted)' }}>
              <CloudOff size={24} style={{ marginBottom: 8, opacity: 0.6 }} />
              <div>Henüz eklenmiş PDF yok. Google Drive’dan seçebilir veya yerel bir PDF yükleyebilirsiniz.</div>
            </div>
          )}
        </div>
      </div>

      <PdfStudioToolsModal
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        localPdfs={pdfs.filter((p) => p.source === 'local' && p.localBlob)}
        onCreatedPdf={() => void refresh()}
      />
    </div>
  );
}

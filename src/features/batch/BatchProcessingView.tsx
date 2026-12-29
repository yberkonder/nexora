import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Cloud,
  Download,
  FilePlus2,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { googleDriveProvider } from '../../services/cloud-storage';
import { tesseractOcrProvider } from '../../services/ocr/tesseractOcr';
import { listPdfs, savePdfRecord } from '../../services/storage/pdfRepository';
import { indexOcrPageText } from '../../services/storage/searchIndexRepository';
import { useAppStore } from '../../stores/useAppStore';
import type { PdfRecord } from '../../types/pdf';
import { createId } from '../../utils/id';
import { loadPdfDocument } from '../pdf-center/pdfLoader';
import {
  imagesToPdfBuffer,
  mergePdfBuffers,
  triggerBytesDownload,
} from '../pdf-center/pdfOperations';
import {
  applyBatchPdfTransform,
  buildResultsZip,
  convertPdfToImagesZip,
  formatBatchFileName,
} from './batchEngine';
import {
  BATCH_OPERATION_META,
  type BatchFileItem,
  type BatchOperation,
  type BatchOptions,
} from './types';

function formatBytes(size: number): string {
  if (!size) return '—';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function BatchProcessingView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);

  const [queue, setQueue] = useState<BatchFileItem[]>([]);
  const [libraryPdfs, setLibraryPdfs] = useState<PdfRecord[]>([]);
  const [operation, setOperation] = useState<BatchOperation>('compress');
  const [options, setOptions] = useState<BatchOptions>({
    renamePattern: '{name}_nexora_{n}',
    rotateDegrees: 90,
    pagesSpec: '1-1',
    watermarkText: 'NEXORA TASLAK',
    headerText: '',
    footerText: 'NEXORA — Think. Write. Understand.',
    metaTitle: '',
    metaAuthor: '',
    metaSubject: '',
    saveToLibrary: false,
  });

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [overallProgress, setOverallProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [mergedResult, setMergedResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);

  const refreshLibrary = useCallback(async () => {
    setLibraryPdfs(await listPdfs());
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const addLocalFiles = async (files: File[]) => {
    const added: BatchFileItem[] = [];
    for (const file of files) {
      const bytes = await file.arrayBuffer();
      added.push({
        id: createId('bat'),
        name: file.name,
        mimeType: file.type || 'application/pdf',
        size: file.size,
        source: 'local',
        bytes,
        status: 'pending',
        progress: 0,
      });
    }
    setQueue((prev) => [...prev, ...added]);
  };

  const handleAddFromLibrary = (pdf: PdfRecord) => {
    setQueue((prev) => [
      ...prev,
      {
        id: createId('bat'),
        name: pdf.title,
        mimeType: 'application/pdf',
        size: pdf.size,
        pageCount: pdf.pageCount,
        source: pdf.source === 'google-drive' ? 'google-drive' : 'library',
        bytes: pdf.localBlob,
        driveFileId: pdf.driveFileId,
        status: 'pending',
        progress: 0,
      },
    ]);
  };

  const handleAddFromDrive = async () => {
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      const picked = await googleDriveProvider.pickPdfFiles();
      if (picked.length === 0) return;
      setQueue((prev) => [
        ...prev,
        ...picked.map((f) => ({
          id: createId('bat'),
          name: f.name,
          mimeType: f.mimeType,
          size: f.size,
          source: 'google-drive' as const,
          driveFileId: f.id,
          status: 'pending' as const,
          progress: 0,
        })),
      ]);
      setStatusMsg(`${picked.length} dosya Google Drive’dan kuyruğa eklendi.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Google Drive seçimi başarısız.');
    }
  };

  const ensureItemBytes = async (item: BatchFileItem): Promise<ArrayBuffer> => {
    if (item.bytes) return item.bytes;
    if (item.driveFileId) {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      return googleDriveProvider.downloadFile(item.driveFileId);
    }
    throw new Error('Dosya içeriğine ulaşılamadı.');
  };

  const waitIfPaused = async () => {
    while (pausedRef.current && !cancelledRef.current) {
      await new Promise((r) => setTimeout(r, 200));
    }
  };

  const saveCopyToLibrary = async (name: string, bytes: Uint8Array) => {
    const now = Date.now();
    await savePdfRecord({
      id: createId('pdf'),
      title: name,
      source: 'local',
      size: bytes.byteLength,
      pageCount: 0,
      modifiedTime: new Date(now).toISOString(),
      localBlob: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      createdAt: now,
      updatedAt: now,
    });
  };

  const handleStart = async () => {
    if (queue.length === 0) return;
    setRunning(true);
    setPaused(false);
    setMergedResult(null);
    setStatusMsg(null);
    pausedRef.current = false;
    cancelledRef.current = false;

    const working: BatchFileItem[] = queue.map((item) => ({
      ...item,
      status: 'pending',
      progress: 0,
      error: undefined,
    }));
    setQueue(working);

    try {
      // Combined multi-file operations
      if (operation === 'merge') {
        const buffers: ArrayBuffer[] = [];
        for (let i = 0; i < working.length; i += 1) {
          if (cancelledRef.current) break;
          await waitIfPaused();
          working[i] = { ...working[i], status: 'processing', progress: 30 };
          setQueue([...working]);
          buffers.push(await ensureItemBytes(working[i]));
          working[i] = { ...working[i], status: 'done', progress: 100 };
          setQueue([...working]);
          setOverallProgress(Math.round(((i + 1) / working.length) * 90));
        }
        if (!cancelledRef.current && buffers.length > 0) {
          const merged = await mergePdfBuffers(buffers);
          const outName = formatBatchFileName('birlesik.pdf', options.renamePattern, 1, '.pdf');
          setMergedResult({ name: outName, bytes: merged });
          if (options.saveToLibrary) await saveCopyToLibrary(outName, merged);
          setOverallProgress(100);
          setStatusMsg(`${buffers.length} PDF başarıyla tek dosyada birleştirildi (orijinaller korundu).`);
        }
        return;
      }

      if (operation === 'images-to-pdf') {
        const files: Array<{ bytes: ArrayBuffer; mimeType: string }> = [];
        for (let i = 0; i < working.length; i += 1) {
          if (cancelledRef.current) break;
          await waitIfPaused();
          const b = await ensureItemBytes(working[i]);
          files.push({ bytes: b, mimeType: working[i].mimeType });
          working[i] = { ...working[i], status: 'done', progress: 100 };
          setQueue([...working]);
          setOverallProgress(Math.round(((i + 1) / working.length) * 90));
        }
        if (!cancelledRef.current && files.length > 0) {
          const pdfBytes = await imagesToPdfBuffer(files);
          const outName = formatBatchFileName('gorseller.pdf', options.renamePattern, 1, '.pdf');
          setMergedResult({ name: outName, bytes: pdfBytes });
          if (options.saveToLibrary) await saveCopyToLibrary(outName, pdfBytes);
          setOverallProgress(100);
          setStatusMsg(`${files.length} görsel tek PDF olarak oluşturuldu.`);
        }
        return;
      }

      // Per-file fault-isolated operations
      let okCount = 0;
      let failCount = 0;

      for (let i = 0; i < working.length; i += 1) {
        if (cancelledRef.current) {
          setStatusMsg('Toplu işlem kullanıcı tarafından iptal edildi.');
          break;
        }
        await waitIfPaused();

        working[i] = { ...working[i], status: 'processing', progress: 20 };
        setQueue([...working]);

        try {
          const bytes = await ensureItemBytes(working[i]);
          let outBytes: Uint8Array;
          let outName = formatBatchFileName(working[i].name, options.renamePattern, i + 1);
          let outMime = 'application/pdf';
          let pageCount = working[i].pageCount;

          if (operation === 'rename') {
            outBytes = new Uint8Array(bytes);
          } else if (operation === 'pdf-to-images') {
            outBytes = await convertPdfToImagesZip(bytes, working[i].name);
            outName = formatBatchFileName(working[i].name, options.renamePattern, i + 1, '.zip');
            outMime = 'application/zip';
          } else if (operation === 'ocr') {
            const doc = await loadPdfDocument(bytes);
            const recId = createId('pdf');
            const now = Date.now();
            const pdfRec: PdfRecord = {
              id: recId,
              title: working[i].name,
              source: working[i].source === 'google-drive' ? 'google-drive' : 'local',
              driveFileId: working[i].driveFileId,
              size: working[i].size,
              pageCount: doc.numPages,
              modifiedTime: new Date(now).toISOString(),
              createdAt: now,
              updatedAt: now,
            };
            const textLines: string[] = [];
            for (let p = 1; p <= Math.min(doc.numPages, 10); p += 1) {
              const page = await doc.getPage(p);
              const vp = page.getViewport({ scale: 1.5 });
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(vp.width);
              canvas.height = Math.round(vp.height);
              const ctx = canvas.getContext('2d');
              if (!ctx) continue;
              await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
              const words = await tesseractOcrProvider.recognizePage(canvas, 'deu+eng');
              const line = words.map((w) => w.text).join(' ');
              await indexOcrPageText(pdfRec, p, line);
              textLines.push(`--- Sayfa ${p} ---\n${line}`);
            }
            outBytes = new TextEncoder().encode(textLines.join('\n\n'));
            outName = formatBatchFileName(working[i].name, options.renamePattern, i + 1, '.txt');
            outMime = 'text/plain;charset=utf-8';
            pageCount = doc.numPages;
          } else {
            const res = await applyBatchPdfTransform(bytes, operation, options);
            outBytes = res.bytes;
            pageCount = res.pageCount;
          }

          if (options.saveToLibrary && outMime === 'application/pdf') {
            await saveCopyToLibrary(outName, outBytes);
          }

          working[i] = {
            ...working[i],
            status: 'done',
            progress: 100,
            pageCount,
            resultName: outName,
            resultBytes: outBytes,
            resultMimeType: outMime,
          };
          okCount += 1;
        } catch (err) {
          working[i] = {
            ...working[i],
            status: 'failed',
            progress: 100,
            error: err instanceof Error ? err.message : 'İşlem hatası',
          };
          failCount += 1;
        }

        setQueue([...working]);
        setOverallProgress(Math.round(((i + 1) / working.length) * 100));
      }

      if (!cancelledRef.current) {
        setStatusMsg(`Tamamlandı: ${okCount} başarılı, ${failCount} hatalı.`);
      }
      if (options.saveToLibrary) await refreshLibrary();
    } finally {
      setRunning(false);
      setPaused(false);
    }
  };

  const handleDownloadAllZip = async () => {
    try {
      const zipBytes = await buildResultsZip(queue);
      triggerBytesDownload(
        zipBytes,
        `nexora-batch-${new Date().toISOString().slice(0, 10)}.zip`,
        'application/zip'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'ZIP oluşturulamadı.');
    }
  };

  const doneCount = queue.filter((q) => q.status === 'done' && q.resultBytes).length;

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 980 }}>
        <section
          className="nx-card nx-settings-section"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const files = Array.from(e.dataTransfer.files);
            if (files.length > 0) void addLocalFiles(files);
          }}
        >
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18 }}>
                Batch Processing — Toplu İşlem Merkezi
              </h1>
              <div className="nx-settings-hint">
                Orijinal dosyalar değiştirilmez. Bir dosyadaki hata diğerlerinin işlemini durdurmaz.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-primary" onClick={() => fileInputRef.current?.click()}>
                <Upload size={15} />
                <span>Dosya Seç</span>
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => void handleAddFromDrive()}>
                <Cloud size={15} />
                <span>Drive’dan Ekle</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length > 0) void addLocalFiles(files);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {libraryPdfs.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--nx-text-muted)' }}>Kütüphaneden ekle:</span>
              {libraryPdfs.map((pdf) => (
                <button
                  key={pdf.id}
                  type="button"
                  className="nx-btn nx-btn-secondary"
                  style={{ height: 28, fontSize: 11.5 }}
                  onClick={() => handleAddFromLibrary(pdf)}
                >
                  <FilePlus2 size={13} />
                  <span>{pdf.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Operation & Options */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ fontWeight: 600 }}>Toplu İşlem</span>
              <select
                value={operation}
                onChange={(e) => setOperation(e.target.value as BatchOperation)}
                className="nx-mode-pill"
                style={{ height: 36 }}
              >
                {BATCH_OPERATION_META.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.group}: {op.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ fontWeight: 600 }}>Dosya Adı Kalıbı ({`{name}`}, {`{n}`}, {`{date}`})</span>
              <input
                type="text"
                value={options.renamePattern}
                onChange={(e) => setOptions({ ...options, renamePattern: e.target.value })}
                className="nx-mode-pill"
                style={{ height: 36, fontWeight: 400 }}
              />
            </label>

            {operation === 'rotate' && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 600 }}>Döndürme Açısı</span>
                <select
                  value={options.rotateDegrees}
                  onChange={(e) => setOptions({ ...options, rotateDegrees: Number(e.target.value) as 90 | 180 | 270 })}
                  className="nx-mode-pill"
                  style={{ height: 36 }}
                >
                  <option value={90}>90° Sağ</option>
                  <option value={180}>180°</option>
                  <option value={270}>270° Sol</option>
                </select>
              </label>
            )}

            {(operation === 'split' || operation === 'delete-pages') && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 600 }}>Sayfa Aralığı (ör. 1-2, 4)</span>
                <input
                  type="text"
                  value={options.pagesSpec}
                  onChange={(e) => setOptions({ ...options, pagesSpec: e.target.value })}
                  className="nx-mode-pill"
                  style={{ height: 36, fontWeight: 400 }}
                />
              </label>
            )}

            {operation === 'watermark' && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 600 }}>Filigran Metni</span>
                <input
                  type="text"
                  value={options.watermarkText}
                  onChange={(e) => setOptions({ ...options, watermarkText: e.target.value })}
                  className="nx-mode-pill"
                  style={{ height: 36, fontWeight: 400 }}
                />
              </label>
            )}

            {operation === 'header-footer' && (
              <>
                <input
                  type="text"
                  placeholder="Üstbilgi metni"
                  value={options.headerText}
                  onChange={(e) => setOptions({ ...options, headerText: e.target.value })}
                  className="nx-mode-pill"
                  style={{ height: 36, fontWeight: 400, alignSelf: 'end' }}
                />
                <input
                  type="text"
                  placeholder="Altbilgi metni"
                  value={options.footerText}
                  onChange={(e) => setOptions({ ...options, footerText: e.target.value })}
                  className="nx-mode-pill"
                  style={{ height: 36, fontWeight: 400, alignSelf: 'end' }}
                />
              </>
            )}

            {operation === 'metadata' && (
              <>
                <input type="text" placeholder="Başlık (Title)" value={options.metaTitle} onChange={(e) => setOptions({ ...options, metaTitle: e.target.value })} className="nx-mode-pill" style={{ height: 36, fontWeight: 400, alignSelf: 'end' }} />
                <input type="text" placeholder="Yazar (Author)" value={options.metaAuthor} onChange={(e) => setOptions({ ...options, metaAuthor: e.target.value })} className="nx-mode-pill" style={{ height: 36, fontWeight: 400, alignSelf: 'end' }} />
                <input type="text" placeholder="Konu (Subject)" value={options.metaSubject} onChange={(e) => setOptions({ ...options, metaSubject: e.target.value })} className="nx-mode-pill" style={{ height: 36, fontWeight: 400, alignSelf: 'end' }} />
              </>
            )}
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={options.saveToLibrary}
              onChange={(e) => setOptions({ ...options, saveToLibrary: e.target.checked })}
            />
            <span>Oluşturulan PDF sonuçlarını NEXORA PDF kütüphanesine de kopyala</span>
          </label>

          {/* Controls */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="nx-btn nx-btn-primary" disabled={running || queue.length === 0} onClick={() => void handleStart()}>
              <Play size={15} />
              <span>Kuyruğu Başlat ({queue.length})</span>
            </button>
            {running && (
              <>
                <button
                  type="button"
                  className="nx-btn nx-btn-secondary"
                  onClick={() => {
                    pausedRef.current = !pausedRef.current;
                    setPaused(pausedRef.current);
                  }}
                >
                  {paused ? <Play size={14} /> : <Pause size={14} />}
                  <span>{paused ? 'Devam Et' : 'Duraklat'}</span>
                </button>
                <button
                  type="button"
                  className="nx-btn nx-btn-danger"
                  onClick={() => {
                    cancelledRef.current = true;
                  }}
                >
                  <Square size={14} />
                  <span>İptal Et</span>
                </button>
              </>
            )}
            {doneCount > 0 && (
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => void handleDownloadAllZip()}>
                <Archive size={15} />
                <span>Tümünü ZIP İndir ({doneCount})</span>
              </button>
            )}
            {mergedResult && (
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                onClick={() => triggerBytesDownload(mergedResult.bytes, mergedResult.name)}
              >
                <Download size={15} />
                <span>{mergedResult.name} İndir</span>
              </button>
            )}
            {queue.length > 0 && !running && (
              <button type="button" className="nx-btn nx-btn-danger" onClick={() => { setQueue([]); setMergedResult(null); setOverallProgress(0); }}>
                <Trash2 size={14} />
                <span>Kuyruğu Temizle</span>
              </button>
            )}
          </div>

          {(running || overallProgress > 0) && (
            <div style={{ width: '100%', height: 8, background: 'var(--nx-bg-subtle)', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ width: `${overallProgress}%`, height: '100%', background: 'var(--nx-accent)', transition: 'width 180ms ease' }} />
            </div>
          )}
          {statusMsg && <div className="nx-cap-note" style={{ marginTop: 0 }}>{statusMsg}</div>}
        </section>

        {/* Queue Table */}
        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">İşlem Kuyruğu ({queue.length} dosya)</h2>
          {queue.length === 0 ? (
            <div className="nx-settings-hint">PDF veya görselleri buraya sürükleyip bırakın ya da “Dosya Seç” ile ekleyin.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {queue.map((item) => (
                <div key={item.id} className="nx-cap-row" style={{ gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--nx-text-muted)' }}>
                      {formatBytes(item.size)} · {item.pageCount ? `${item.pageCount} sayfa · ` : ''}{item.source}
                      {item.error && <span style={{ color: 'var(--nx-danger)' }}> · Hata: {item.error}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className={`nx-badge ${
                        item.status === 'done'
                          ? 'nx-badge-supported'
                          : item.status === 'failed'
                            ? 'nx-badge-unverified'
                            : item.status === 'processing'
                              ? 'nx-badge-accent'
                              : 'nx-badge-unsupported'
                      }`}
                    >
                      {item.status === 'done'
                        ? 'Tamamlandı'
                        : item.status === 'failed'
                          ? 'Hata'
                          : item.status === 'processing'
                            ? 'İşleniyor...'
                            : 'Bekliyor'}
                    </span>
                    {item.resultBytes && item.resultName && (
                      <button
                        type="button"
                        className="nx-icon-btn"
                        style={{ width: 28, height: 28 }}
                        onClick={() => triggerBytesDownload(item.resultBytes!, item.resultName!, item.resultMimeType)}
                        title="Sonucu indir"
                      >
                        <Download size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="nx-icon-btn"
                      style={{ width: 28, height: 28, color: 'var(--nx-danger)' }}
                      disabled={running}
                      onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

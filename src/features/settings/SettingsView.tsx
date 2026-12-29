import React, { useRef, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import {
  clearAllLocalStrokes,
  exportWorkspaceBackup,
  importWorkspaceBackup,
  triggerBackupDownload,
} from '../../services/storage/backupService';
import { useAppStore } from '../../stores/useAppStore';
import { useStylusStore } from '../../stores/useStylusStore';

export function SettingsView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const isOnline = useAppStore((s) => s.isOnline);
  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);

  const inputMode = useStylusStore((s) => s.inputMode);
  const setInputMode = useStylusStore((s) => s.setInputMode);
  const palmRejection = useStylusStore((s) => s.palmRejection);
  const setPalmRejection = useStylusStore((s) => s.setPalmRejection);
  const showDiagnostics = useStylusStore((s) => s.showDiagnostics);
  const setShowDiagnostics = useStylusStore((s) => s.setShowDiagnostics);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone));

  const handleExport = async () => {
    try {
      const payload = await exportWorkspaceBackup();
      triggerBackupDownload(payload);
      setStatusMessage(`Yedek oluşturuldu (${payload.strokes.length} çizgi).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Yedek dışa aktarılamadı.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importWorkspaceBackup(text);
      setStatusMessage(`Yedek geri yüklendi (${result.strokeCount} çizgi). Değişiklikleri görmek için Notes ekranına geçin.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Yedek dosyası okunamadı.');
    } finally {
      e.target.value = '';
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('IndexedDB üzerindeki tüm yerel çizim verileri kalıcı olarak silinecek. Emin misiniz?')) {
      return;
    }
    try {
      await clearAllLocalStrokes();
      setStatusMessage('Tüm yerel çizim verileri temizlendi.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Veriler temizlenemedi.');
    }
  };

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container">
        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Görünüm ve Tema</h2>
          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Uygulama Teması</div>
              <div className="nx-settings-hint">Açık veya koyu lacivert çalışma modu</div>
            </div>
            <div className="nx-segmented" role="group" aria-label="Tema seçimi">
              <button
                type="button"
                className={theme === 'light' ? 'is-active' : ''}
                onClick={() => setTheme('light')}
              >
                Açık
              </button>
              <button
                type="button"
                className={theme === 'dark' ? 'is-active' : ''}
                onClick={() => setTheme('dark')}
              >
                Koyu
              </button>
            </div>
          </div>

          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Varsayılan Sayfa Şablonu</div>
              <div className="nx-settings-hint">Not çalışma alanının kağıt düzeni</div>
            </div>
            <select
              className="nx-mode-pill"
              value={pageTemplate}
              onChange={(e) => setPageTemplate(e.target.value as typeof pageTemplate)}
              aria-label="Varsayılan sayfa şablonu"
            >
              <option value="blank">Boş</option>
              <option value="ruled">Çizgili</option>
              <option value="grid">Kareli</option>
              <option value="dotted">Noktalı</option>
            </select>
          </div>
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Apple Pencil & Giriş Ayarları</h2>
          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Çizim Giriş Modu</div>
              <div className="nx-settings-hint">
                “Sadece Kalem” modunda parmakla sayfa kaydırılır, Apple Pencil ile çizilir.
              </div>
            </div>
            <div className="nx-segmented" role="group" aria-label="Giriş modu">
              <button
                type="button"
                className={inputMode === 'pencil-only' ? 'is-active' : ''}
                onClick={() => setInputMode('pencil-only')}
              >
                Sadece Kalem
              </button>
              <button
                type="button"
                className={inputMode === 'pen-and-touch' ? 'is-active' : ''}
                onClick={() => setInputMode('pen-and-touch')}
              >
                Kalem + Parmak
              </button>
            </div>
          </div>

          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Avuç İçi Koruması</div>
              <div className="nx-settings-hint">Kalem aktifken ikincil dokunuşları yok say</div>
            </div>
            <button
              type="button"
              className={`nx-btn ${palmRejection ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
              onClick={() => setPalmRejection(!palmRejection)}
            >
              {palmRejection ? 'Açık' : 'Kapalı'}
            </button>
          </div>

          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Stylus Tanılama Paneli</div>
              <div className="nx-settings-hint">iPad Air 4 Safari testinde canlı basınç/eğim verisi</div>
            </div>
            <button
              type="button"
              className={`nx-btn ${showDiagnostics ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
              onClick={() => setShowDiagnostics(!showDiagnostics)}
            >
              {showDiagnostics ? 'Gösteriliyor' : 'Gizli'}
            </button>
          </div>
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Yerel Veri Yedekleme (IndexedDB)</h2>
          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">JSON Yedekleme ve Geri Yükleme</div>
              <div className="nx-settings-hint">
                Tüm çizimlerinizi ve ayarlarınızı dosya olarak dışa aktarın veya geri yükleyin.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={handleExport}>
                <Download size={15} />
                <span>Dışa Aktar</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
                <span>Geri Yükle</span>
              </button>
              <button type="button" className="nx-btn nx-btn-danger" onClick={handleClearAll}>
                <Trash2 size={15} />
                <span>Verileri Temizle</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
            </div>
          </div>

          {statusMessage && (
            <div className="nx-cap-note" role="status" style={{ marginTop: 2 }}>
              {statusMessage}
            </div>
          )}
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Cihaz ve Uygulama Durumu</h2>
          <div className="nx-cap-list">
            <div className="nx-cap-row">
              <span>Uygulama Modu</span>
              <span className={`nx-badge ${isStandalone ? 'nx-badge-supported' : 'nx-badge-accent'}`}>
                {isStandalone ? 'PWA (Ana Ekran)' : 'Tarayıcı'}
              </span>
            </div>
            <div className="nx-cap-row">
              <span>Bağlantı Durumu</span>
              <span className={`nx-badge ${isOnline ? 'nx-badge-supported' : 'nx-badge-unverified'}`}>
                {isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}
              </span>
            </div>
            <div className="nx-cap-row">
              <span>Sürüm</span>
              <span className="nx-badge nx-badge-unsupported">v0.1.0 (Phase 1–2)</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

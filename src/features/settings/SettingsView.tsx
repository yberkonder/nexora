import React, { useRef, useState } from 'react';
import { Cloud, Download, Sparkles, Trash2, Upload } from 'lucide-react';
import { OpenAiCompatibleProxyProvider } from '../../services/ai/aiService';
import { googleDriveProvider } from '../../services/cloud-storage';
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
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<string | null>(null);

  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const isOnline = useAppStore((s) => s.isOnline);
  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const googleClientId = useAppStore((s) => s.googleClientId);
  const googlePickerApiKey = useAppStore((s) => s.googlePickerApiKey);
  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const translateProxyUrl = useAppStore((s) => s.translateProxyUrl);
  const setIntegrationSettings = useAppStore((s) => s.setIntegrationSettings);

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

  const handleDriveConnect = async () => {
    try {
      googleDriveProvider.configure(googleClientId, googlePickerApiKey);
      await googleDriveProvider.connect();
      setDriveStatus('Google Drive bağlantısı başarıyla kuruldu (drive.file).');
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Google Drive bağlantısı başarısız.');
    }
  };

  const handleDriveDisconnect = () => {
    googleDriveProvider.disconnect();
    setDriveStatus('Google Drive oturumu kapatıldı.');
  };

  const handleTestAi = async () => {
    try {
      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      const reply = await provider.complete('Sadece "Bağlantı başarılı" yaz.');
      setAiStatus(`Yanıt alındı: ${reply.slice(0, 80)}`);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : 'AI bağlantısı başarısız.');
    }
  };

  const handleExport = async () => {
    try {
      const payload = await exportWorkspaceBackup();
      triggerBackupDownload(payload);
      setStatusMessage(
        `Yedek oluşturuldu (${payload.notebooks.length} defter, ${payload.strokes.length} çizgi, ${payload.dictionary.length} kelime).`
      );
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
      setStatusMessage(
        `Yedek geri yüklendi (${result.notebookCount} defter, ${result.strokeCount} çizgi, ${result.dictionaryCount} kelime).`
      );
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
              <button type="button" className={theme === 'light' ? 'is-active' : ''} onClick={() => setTheme('light')}>
                Açık
              </button>
              <button type="button" className={theme === 'dark' ? 'is-active' : ''} onClick={() => setTheme('dark')}>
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
              <option value="cornell">Cornell</option>
              <option value="weekly-planner">Haftalık Plan</option>
              <option value="daily-planner">Günlük Plan</option>
              <option value="meeting-notes">Toplantı Notu</option>
              <option value="freeform">Serbest</option>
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
              <button type="button" className={inputMode === 'pencil-only' ? 'is-active' : ''} onClick={() => setInputMode('pencil-only')}>
                Sadece Kalem
              </button>
              <button type="button" className={inputMode === 'pen-and-touch' ? 'is-active' : ''} onClick={() => setInputMode('pen-and-touch')}>
                Kalem + Parmak
              </button>
            </div>
          </div>

          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Avuç İçi Koruması</div>
              <div className="nx-settings-hint">Kalem aktifken ikincil dokunuşları yok say</div>
            </div>
            <button type="button" className={`nx-btn ${palmRejection ? 'nx-btn-primary' : 'nx-btn-secondary'}`} onClick={() => setPalmRejection(!palmRejection)}>
              {palmRejection ? 'Açık' : 'Kapalı'}
            </button>
          </div>

          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Stylus Tanılama Paneli</div>
              <div className="nx-settings-hint">iPad Air 4 Safari testinde canlı basınç/eğim verisi</div>
            </div>
            <button type="button" className={`nx-btn ${showDiagnostics ? 'nx-btn-primary' : 'nx-btn-secondary'}`} onClick={() => setShowDiagnostics(!showDiagnostics)}>
              {showDiagnostics ? 'Gösteriliyor' : 'Gizli'}
            </button>
          </div>
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Cloud size={16} color="var(--nx-accent)" />
            <span>Google Drive Entegrasyonu (Phase 4B)</span>
          </h2>
          <div className="nx-settings-hint">
            Yalnızca dar kapsamlı <code>drive.file</code> yetkisi kullanılır. Değerler yalnızca cihazınızdaki IndexedDB içinde saklanır.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            <input
              type="text"
              value={googleClientId}
              onChange={(e) => setIntegrationSettings({ googleClientId: e.target.value })}
              placeholder="Google OAuth 2.0 Client ID"
              className="nx-mode-pill"
              style={{ height: 36, fontWeight: 400 }}
            />
            <input
              type="text"
              value={googlePickerApiKey}
              onChange={(e) => setIntegrationSettings({ googlePickerApiKey: e.target.value })}
              placeholder="Google Picker API Key (domain kısıtlı)"
              className="nx-mode-pill"
              style={{ height: 36, fontWeight: 400 }}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="nx-btn nx-btn-primary" onClick={() => void handleDriveConnect()}>
              Google Drive’a Bağlan
            </button>
            <button type="button" className="nx-btn nx-btn-secondary" onClick={handleDriveDisconnect}>
              Bağlantıyı Kes
            </button>
          </div>
          {driveStatus && <div className="nx-cap-note" style={{ marginTop: 0 }}>{driveStatus}</div>}
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={16} color="var(--nx-accent)" />
            <span>AI & Çeviri Proxy Ayarları</span>
          </h2>
          <div className="nx-settings-hint">
            API anahtarları kaynak koda gömülmez. Güvenli backend proxy veya yerel OpenAI uyumlu router adresinizi girin (ör. <code>http://127.0.0.1:31415/v1</code>).
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            <input
              type="url"
              value={aiProxyUrl}
              onChange={(e) => setIntegrationSettings({ aiProxyUrl: e.target.value })}
              placeholder="AI Proxy Base URL"
              className="nx-mode-pill"
              style={{ height: 36, fontWeight: 400 }}
            />
            <input
              type="text"
              value={aiModel}
              onChange={(e) => setIntegrationSettings({ aiModel: e.target.value })}
              placeholder="Model (isteğe bağlı)"
              className="nx-mode-pill"
              style={{ height: 36, fontWeight: 400 }}
            />
            <input
              type="url"
              value={translateProxyUrl}
              onChange={(e) => setIntegrationSettings({ translateProxyUrl: e.target.value })}
              placeholder="Özel Çeviri Proxy URL (isteğe bağlı)"
              className="nx-mode-pill"
              style={{ height: 36, fontWeight: 400 }}
            />
          </div>
          <button type="button" className="nx-btn nx-btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => void handleTestAi()}>
            AI Proxy Bağlantısını Test Et
          </button>
          {aiStatus && <div className="nx-cap-note" style={{ marginTop: 0 }}>{aiStatus}</div>}
        </section>

        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Yerel Veri Yedekleme (IndexedDB)</h2>
          <div className="nx-settings-row">
            <div>
              <div className="nx-settings-label">Tam Çalışma Alanı Yedekleme</div>
              <div className="nx-settings-hint">
                Defterler, çizimler, PDF notları, sözlük ve ayarlar JSON olarak yedeklenir.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={handleExport}>
                <Download size={15} />
                <span>Dışa Aktar</span>
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload size={15} />
                <span>Geri Yükle</span>
              </button>
              <button type="button" className="nx-btn nx-btn-danger" onClick={handleClearAll}>
                <Trash2 size={15} />
                <span>Çizimleri Temizle</span>
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={handleImportFile} />
            </div>
          </div>
          {statusMessage && <div className="nx-cap-note" role="status" style={{ marginTop: 2 }}>{statusMessage}</div>}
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
              <span className="nx-badge nx-badge-supported">v1.0 (Phase 1–8)</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

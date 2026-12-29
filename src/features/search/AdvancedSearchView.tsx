import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  NotebookPen,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { OpenAiCompatibleProxyProvider } from '../../services/ai/aiService';
import type { SearchIndexSection } from '../../services/storage/db';
import { listFolders } from '../../services/storage/notebookRepository';
import {
  getSearchIndexStats,
  querySearchIndex,
  rebuildFullSearchIndex,
  type AdvancedSearchHit,
} from '../../services/storage/searchIndexRepository';
import { useAppStore } from '../../stores/useAppStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { NotebookFolder } from '../../types/notebook';

const SECTION_LABELS: Record<SearchIndexSection, string> = {
  title: 'Başlık',
  'pdf-text': 'PDF Metin',
  ocr: 'OCR Metin',
  'notebook-text': 'Defter İçerik',
  annotation: 'Açıklama/Not',
  metadata: 'Metadata',
};

function renderHighlighted(snippet: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return snippet;
  const idx = snippet.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return snippet;
  return (
    <>
      {snippet.slice(0, idx)}
      <mark style={{ background: '#FDE68A', color: '#0F1B2D', borderRadius: 3, padding: '0 2px' }}>
        {snippet.slice(idx, idx + q.length)}
      </mark>
      {snippet.slice(idx + q.length)}
    </>
  );
}

export function AdvancedSearchView() {
  const [text, setText] = useState('');
  const [docType, setDocType] = useState<'all' | 'pdf' | 'notebook'>('all');
  const [source, setSource] = useState<'all' | 'local' | 'google-drive'>('all');
  const [section, setSection] = useState<'all' | SearchIndexSection>('all');
  const [folderId, setFolderId] = useState('');
  const [tag, setTag] = useState('');
  const [fileNameContains, setFileNameContains] = useState('');
  const [createdAfter, setCreatedAfter] = useState('');
  const [updatedAfter, setUpdatedAfter] = useState('');

  const [folders, setFolders] = useState<NotebookFolder[]>([]);
  const [hits, setHits] = useState<AdvancedSearchHit[]>([]);
  const [stats, setStats] = useState({ entryCount: 0, docCount: 0 });
  const [indexing, setIndexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState<string | null>(null);

  const [aiQuery, setAiQuery] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const isOnline = useAppStore((s) => s.isOnline);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const openDocumentInPane = useWorkspaceStore((s) => s.openDocumentInPane);

  const refreshStats = useCallback(async () => {
    const [s, f] = await Promise.all([getSearchIndexStats(), listFolders()]);
    setStats(s);
    setFolders(f);
  }, []);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const runSearch = useCallback(async () => {
    const results = await querySearchIndex({
      text,
      docType,
      source,
      section,
      folderId: folderId || undefined,
      tag: tag || undefined,
      fileNameContains: fileNameContains || undefined,
      createdAfter: createdAfter || undefined,
      updatedAfter: updatedAfter || undefined,
    });
    setHits(results);
  }, [text, docType, source, section, folderId, tag, fileNameContains, createdAfter, updatedAfter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void runSearch();
    }, 150);
    return () => window.clearTimeout(t);
  }, [runSearch]);

  const handleRebuildIndex = async () => {
    setIndexing(true);
    try {
      const res = await rebuildFullSearchIndex((done, total, label) => {
        setIndexProgress(`${done}/${total} — ${label}`);
      });
      setIndexProgress(`İndeks güncellendi: ${res.docsIndexed} doküman, ${res.entriesCount} kayıt.`);
      await refreshStats();
      await runSearch();
    } finally {
      setIndexing(false);
    }
  };

  const handleSemanticSearch = async () => {
    const q = (aiQuery || text).trim();
    if (!q) return;
    setAiError(null);
    setAiAnswer('');
    setAiLoading(true);
    try {
      // Send only indexed local excerpts (user explicitly clicked Semantic Search)
      const candidates = await querySearchIndex({
        text: '',
        docType,
        source,
        section,
        folderId: folderId || undefined,
        tag: tag || undefined,
      });
      if (candidates.length === 0) {
        throw new Error('İndekste aranabilecek içerik yok. Önce "İndeksi Güncelle" düğmesine basın.');
      }
      const context = candidates
        .slice(0, 24)
        .map((c) => `[${c.title} | s.${c.pageNumber} | ${SECTION_LABELS[c.section]}]\n${c.text.slice(0, 350)}`)
        .join('\n\n');

      const prompt = [
        `Anlamsal Arama Sorusu: "${q}"`,
        'Aşağıdaki indekslenmiş doküman parçalarından ilgili olanları bul (birebir kelime geçmese de kavramsal olarak ilgiliyse dahil et).',
        'Zorunlu Kural: Her sonucu [Kaynak: <Dosya>, s.<Sayfa>] formatıyla listele. Parçalarda bulunmayan bilgileri uydurma.',
        '',
        context,
      ].join('\n');

      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      setAiAnswer(await provider.complete(prompt));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Anlamsal arama başarısız.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 980 }}>
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Search size={19} color="var(--nx-accent)" />
                <span>Advanced Search — Gelişmiş Arama Motoru</span>
              </h1>
              <div className="nx-settings-hint">
                Kalıcı yerel indeks: <strong>{stats.docCount}</strong> doküman · <strong>{stats.entryCount}</strong> kayıt (offline çalışır).
              </div>
            </div>
            <button type="button" className="nx-btn nx-btn-primary" disabled={indexing} onClick={() => void handleRebuildIndex()}>
              <RefreshCw size={15} />
              <span>{indexing ? 'İndeksleniyor...' : 'İndeksi Güncelle'}</span>
            </button>
          </div>

          {indexProgress && <div className="nx-cap-note" style={{ marginTop: 0 }}>{indexProgress}</div>}

          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Tüm PDF, OCR, defter, tablo, formül, açıklama ve etiketlerde ara..."
            style={{
              width: '100%',
              height: 42,
              padding: '0 14px',
              borderRadius: 12,
              border: '1.5px solid var(--nx-border-strong)',
              background: 'var(--nx-bg-surface)',
              fontSize: 14,
            }}
          />

          {/* Filters Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <select value={docType} onChange={(e) => setDocType(e.target.value as typeof docType)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="all">Tür: Tümü</option>
              <option value="pdf">PDF</option>
              <option value="notebook">Defter</option>
            </select>
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="all">Kaynak: Tümü</option>
              <option value="local">Yerel</option>
              <option value="google-drive">Google Drive</option>
            </select>
            <select value={section} onChange={(e) => setSection(e.target.value as typeof section)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="all">Bölüm: Tümü</option>
              <option value="title">Başlık</option>
              <option value="pdf-text">PDF Metin</option>
              <option value="ocr">OCR Metin</option>
              <option value="notebook-text">Defter İçerik</option>
              <option value="annotation">Açıklama/Not</option>
            </select>
            <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="">Klasör: Tümü</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <input type="text" value={fileNameContains} onChange={(e) => setFileNameContains(e.target.value)} placeholder="Dosya adı filtresi" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
            <input type="text" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Etiket filtresi" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
            <input type="date" value={createdAfter} onChange={(e) => setCreatedAfter(e.target.value)} title="Oluşturulma tarihi (sonrası)" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
            <input type="date" value={updatedAfter} onChange={(e) => setUpdatedAfter(e.target.value)} title="Düzenlenme tarihi (sonrası)" className="nx-mode-pill" style={{ height: 34, fontWeight: 400 }} />
          </div>
        </section>

        {/* Optional AI Semantic Search */}
        <section className="nx-card nx-settings-section">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h2 className="nx-settings-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="var(--nx-accent)" />
              <span>AI Destekli Anlamsal Arama (İsteğe Bağlı)</span>
            </h2>
            <span className="nx-badge nx-badge-unsupported">
              {isOnline && aiProxyUrl ? 'Hazır' : 'Proxy/İnternet Gerekli'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder="Kavramsal arama (ör. rulman toleransları ve geçme önerileri)"
              className="nx-mode-pill"
              style={{ flex: 1, minWidth: 240, height: 36, fontWeight: 400 }}
            />
            <button type="button" className="nx-btn nx-btn-secondary" disabled={aiLoading} onClick={() => void handleSemanticSearch()}>
              <Sparkles size={14} />
              <span>{aiLoading ? 'Aranıyor...' : 'Anlamsal Ara'}</span>
            </button>
          </div>
          {aiError && <div style={{ fontSize: 12.5, color: 'var(--nx-danger)' }}>{aiError}</div>}
          {aiAnswer && (
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--nx-bg-subtle)', fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
              {aiAnswer}
            </div>
          )}
        </section>

        {/* Search Hits */}
        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title">Sonuçlar ({hits.length})</h2>
          {hits.length === 0 ? (
            <div className="nx-settings-hint">
              {stats.entryCount === 0
                ? 'İndeks henüz boş. İlk olarak yukarıdaki “İndeksi Güncelle” düğmesine basın.'
                : 'Aramanızla eşleşen kayıt bulunamadı.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  className="nx-card"
                  onClick={() => {
                    openDocumentInPane(0, {
                      docType: hit.docType,
                      docId: hit.docId,
                      title: hit.title,
                      pageNumber: hit.pageNumber,
                      pageId: hit.pageId,
                    });
                    setActiveSection('workspace');
                  }}
                  style={{
                    padding: '12px 14px',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 14 }}>
                      {hit.docType === 'pdf' ? <FileText size={15} color="var(--nx-navy-900)" /> : <NotebookPen size={15} color="var(--nx-accent)" />}
                      {hit.title}
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <span className="nx-badge nx-badge-accent">{SECTION_LABELS[hit.section]}</span>
                      <span className="nx-badge nx-badge-unsupported">s.{hit.pageNumber}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--nx-text-secondary)', lineHeight: 1.45 }}>
                    {renderHighlighted(hit.snippet, text)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

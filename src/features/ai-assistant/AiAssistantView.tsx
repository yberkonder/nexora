import { useEffect, useState } from 'react';
import { BookmarkPlus, Check, FileText, Settings, Sparkles } from 'lucide-react';
import {
  AI_STUDY_ACTIONS,
  buildStudyPrompt,
  OpenAiCompatibleProxyProvider,
  parseExtractedVocab,
  type AiStudyAction,
} from '../../services/ai/aiService';
import {
  buildGroundedDocumentPrompt,
  DOCUMENT_AI_ACTIONS,
  extractNotebookChunks,
  extractPdfChunks,
  type DocumentAiAction,
  type DocumentContextChunk,
} from '../../services/ai/documentAssistant';
import { upsertDictionaryEntry } from '../../services/storage/dictionaryRepository';
import { listNotebooks } from '../../services/storage/notebookRepository';
import { listPdfs } from '../../services/storage/pdfRepository';
import { useAppStore } from '../../stores/useAppStore';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';

export function AiAssistantView() {
  const [mode, setMode] = useState<'document' | 'text'>('document');
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [pdfs, setPdfs] = useState<PdfRecord[]>([]);
  const [selectedDocKeys, setSelectedDocKeys] = useState<string[]>([]);
  const [docAction, setDocAction] = useState<DocumentAiAction>('doc-summary');
  const [docQuestion, setDocQuestion] = useState('');

  const [text, setText] = useState('');
  const [selectedAction, setSelectedAction] = useState<AiStudyAction>('explain');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);

  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const isOnline = useAppStore((s) => s.isOnline);
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  useEffect(() => {
    Promise.all([listNotebooks(), listPdfs()]).then(([nbs, pdfList]) => {
      setNotebooks(nbs);
      setPdfs(pdfList);
    });
  }, []);

  const toggleDoc = (key: string) => {
    setSelectedDocKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleRunDocumentAi = async (action: DocumentAiAction) => {
    setDocAction(action);
    setError(null);
    if (selectedDocKeys.length === 0) {
      setError('Analiz veya karşılaştırma için en az bir PDF veya defter seçin.');
      return;
    }
    setLoading(true);
    try {
      const chunks: DocumentContextChunk[] = [];
      for (const key of selectedDocKeys) {
        const [type, id] = key.split(':');
        if (type === 'notebook') {
          const nb = notebooks.find((n) => n.id === id);
          if (nb) chunks.push(...(await extractNotebookChunks(nb.id, nb.title)));
        } else if (type === 'pdf') {
          const pdf = pdfs.find((p) => p.id === id);
          if (pdf?.localBlob) {
            chunks.push(...(await extractPdfChunks(pdf, pdf.localBlob, 15)));
          }
        }
      }
      if (chunks.length === 0) {
        throw new Error('Seçili belgelerde okunabilir metin içeriği bulunamadı (tarama PDF ise önce OCR çalıştırın).');
      }
      const prompt = buildGroundedDocumentPrompt(action, chunks, docQuestion);
      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      setOutput(await provider.complete(prompt));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Belge analizi başarısız oldu.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunText = async (action: AiStudyAction) => {
    setSelectedAction(action);
    setError(null);
    setSavedCount(0);
    if (!text.trim()) {
      setError('Lütfen çalışmak istediğiniz metni girin.');
      return;
    }
    setLoading(true);
    try {
      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      setOutput(await provider.complete(buildStudyPrompt(action, text)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI isteği başarısız oldu.');
    } finally {
      setLoading(false);
    }
  };

  const extracted = mode === 'text' && selectedAction === 'extract-vocab' ? parseExtractedVocab(output) : [];

  const handleSaveExtracted = async () => {
    for (const w of extracted) {
      await upsertDictionaryEntry({
        term: w.term,
        article: w.article,
        translation: w.translation,
        language: 'de',
        partOfSpeech: w.partOfSpeech ?? 'Kelime',
        cefrLevel: w.cefrLevel ?? 'B1',
        exampleSentence: '',
        exampleTranslation: '',
        category: 'AI Çıkarma',
        isFavorite: false,
      });
    }
    setSavedCount(extracted.length);
  };

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 920 }}>
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={19} color="var(--nx-accent)" />
                <span>AI Document Assistant</span>
              </h1>
              <div className="nx-settings-hint">
                Kaynak gösterimli (`[Kaynak: Belge, s.N]`) belge analizi ve çoklu PDF karşılaştırma.
              </div>
            </div>
            <button type="button" className="nx-btn nx-btn-secondary" onClick={() => setActiveSection('settings')}>
              <Settings size={15} />
              <span>AI Proxy Ayarı</span>
            </button>
          </div>

          <div className="nx-segmented">
            <button type="button" className={mode === 'document' ? 'is-active' : ''} onClick={() => setMode('document')}>
              Belge Analizi & Karşılaştırma
            </button>
            <button type="button" className={mode === 'text' ? 'is-active' : ''} onClick={() => setMode('text')}>
              Serbest Metin Çalışması
            </button>
          </div>

          {(!aiProxyUrl || !isOnline) && (
            <div className="nx-cap-note" style={{ marginTop: 0 }}>
              {!isOnline
                ? 'Çevrimdışı durumdasınız. AI Asistan internet bağlantısı gerektirir.'
                : 'Henüz AI Proxy URL tanımlanmadı. Settings ekranından güvenli backend proxy veya yerel router adresinizi tanımlayın.'}
            </div>
          )}

          {mode === 'document' && (
            <>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>Analiz edilecek belgeleri seçin ({selectedDocKeys.length} seçili):</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {notebooks.map((nb) => {
                  const key = `notebook:${nb.id}`;
                  const active = selectedDocKeys.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`nx-btn ${active ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
                      style={{ height: 30, fontSize: 12 }}
                      onClick={() => toggleDoc(key)}
                    >
                      Defter: {nb.title}
                    </button>
                  );
                })}
                {pdfs.map((pdf) => {
                  const key = `pdf:${pdf.id}`;
                  const active = selectedDocKeys.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`nx-btn ${active ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
                      style={{ height: 30, fontSize: 12 }}
                      onClick={() => toggleDoc(key)}
                    >
                      <FileText size={13} />
                      <span>{pdf.title}</span>
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="İsteğe bağlı özel soru (ör. Bu iki teknik dokümanda tolerans değerleri nasıl farklılaşıyor?)"
                className="nx-mode-pill"
                style={{ height: 38, width: '100%', fontWeight: 400 }}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8 }}>
                {DOCUMENT_AI_ACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="nx-card"
                    disabled={loading}
                    onClick={() => void handleRunDocumentAi(item.id)}
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      borderColor: docAction === item.id ? 'var(--nx-accent)' : undefined,
                      background: docAction === item.id ? 'var(--nx-accent-soft)' : undefined,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--nx-text-muted)', marginTop: 2 }}>{item.description}</div>
                  </button>
                ))}
              </div>
            </>
          )}

          {mode === 'text' && (
            <>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={5}
                placeholder="Notlarınızı veya teknik paragrafınızı buraya yazın..."
                style={{
                  width: '100%',
                  padding: 12,
                  borderRadius: 12,
                  border: '1px solid var(--nx-border-strong)',
                  background: 'var(--nx-bg-surface)',
                  fontSize: 14,
                  resize: 'vertical',
                }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                {AI_STUDY_ACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="nx-card"
                    disabled={loading}
                    onClick={() => void handleRunText(item.id)}
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      borderColor: selectedAction === item.id ? 'var(--nx-accent)' : undefined,
                      background: selectedAction === item.id ? 'var(--nx-accent-soft)' : undefined,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--nx-text-muted)', marginTop: 2 }}>{item.description}</div>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        {error && (
          <section className="nx-card" style={{ padding: 14, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 13 }}>
            {error}
          </section>
        )}

        {(loading || output) && (
          <section className="nx-card nx-settings-section">
            <h2 className="nx-settings-title">{loading ? 'Analiz ediliyor...' : 'Yanıt'}</h2>
            {!loading && <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: 14 }}>{output}</div>}
            {!loading && extracted.length > 0 && (
              <button type="button" className="nx-btn nx-btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => void handleSaveExtracted()}>
                {savedCount > 0 ? <Check size={15} /> : <BookmarkPlus size={15} />}
                <span>{savedCount > 0 ? `${savedCount} kelime kaydedildi` : `${extracted.length} kelimeyi Sözlüğe Aktar`}</span>
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { BookmarkPlus, Check, Settings, Sparkles } from 'lucide-react';
import {
  AI_STUDY_ACTIONS,
  buildStudyPrompt,
  OpenAiCompatibleProxyProvider,
  parseExtractedVocab,
  type AiStudyAction,
} from '../../services/ai/aiService';
import { upsertDictionaryEntry } from '../../services/storage/dictionaryRepository';
import { useAppStore } from '../../stores/useAppStore';

export function AiAssistantView() {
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

  const handleRun = async (action: AiStudyAction) => {
    setSelectedAction(action);
    setError(null);
    setSavedCount(0);
    if (!text.trim()) {
      setError('Lütfen çalışmak istediğiniz metni, notu veya Almanca cümleyi girin.');
      return;
    }
    setLoading(true);
    try {
      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      const reply = await provider.complete(buildStudyPrompt(action, text));
      setOutput(reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI isteği başarısız oldu.');
    } finally {
      setLoading(false);
    }
  };

  const extracted = selectedAction === 'extract-vocab' ? parseExtractedVocab(output) : [];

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
      <div className="nx-page-container" style={{ maxWidth: 880 }}>
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={19} color="var(--nx-accent)" />
                <span>AI Study Assistant</span>
              </h1>
              <div className="nx-settings-hint">
                Sağlayıcıdan bağımsız AI çalışma katmanı. API anahtarları yalnızca backend proxy üzerinde tutulur.
              </div>
            </div>
            <button type="button" className="nx-btn nx-btn-secondary" onClick={() => setActiveSection('settings')}>
              <Settings size={15} />
              <span>AI Proxy Ayarı</span>
            </button>
          </div>

          {(!aiProxyUrl || !isOnline) && (
            <div className="nx-cap-note" style={{ marginTop: 0 }}>
              {!isOnline
                ? 'Çevrimdışı durumdasınız. AI Asistan internet bağlantısı gerektirir.'
                : 'Henüz AI Proxy URL tanımlanmadı. Settings ekranından güvenli backend proxy veya yerel FreeLLMAPI router adresinizi (ör. http://127.0.0.1:31415/v1) tanımlayabilirsiniz.'}
            </div>
          )}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="Notlarınızı, PDF paragrafınızı veya düzeltilmesini istediğiniz Almanca cümleyi buraya yazın..."
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 12,
              border: '1px solid var(--nx-border-strong)',
              background: 'var(--nx-bg-surface)',
              fontSize: 14,
              lineHeight: 1.5,
              resize: 'vertical',
            }}
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              gap: 8,
            }}
          >
            {AI_STUDY_ACTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nx-card`}
                disabled={loading}
                onClick={() => void handleRun(item.id)}
                style={{
                  padding: '10px 12px',
                  textAlign: 'left',
                  borderColor: selectedAction === item.id ? 'var(--nx-accent)' : undefined,
                  background: selectedAction === item.id ? 'var(--nx-accent-soft)' : undefined,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</div>
                <div style={{ fontSize: 11, color: 'var(--nx-text-muted)', marginTop: 2 }}>
                  {item.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        {error && (
          <section
            className="nx-card"
            style={{ padding: 14, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 13 }}
          >
            {error}
          </section>
        )}

        {(loading || output) && (
          <section className="nx-card nx-settings-section">
            <h2 className="nx-settings-title">
              {loading ? 'Yanıt üretiliyor...' : `Sonuç — ${AI_STUDY_ACTIONS.find((a) => a.id === selectedAction)?.label}`}
            </h2>
            {!loading && (
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: 14 }}>{output}</div>
            )}
            {!loading && extracted.length > 0 && (
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => void handleSaveExtracted()}
              >
                {savedCount > 0 ? <Check size={15} /> : <BookmarkPlus size={15} />}
                <span>
                  {savedCount > 0
                    ? `${savedCount} kelime Kişisel Sözlüğe kaydedildi`
                    : `${extracted.length} kelimeyi Sözlüğe Aktar`}
                </span>
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { BookmarkPlus, Check, Settings, Sparkles, X } from 'lucide-react';
import {
  AI_STUDY_ACTIONS,
  buildStudyPrompt,
  OpenAiCompatibleProxyProvider,
  parseExtractedVocab,
  type AiStudyAction,
} from '../../services/ai/aiService';
import { upsertDictionaryEntry } from '../../services/storage/dictionaryRepository';
import { useAppStore } from '../../stores/useAppStore';

interface AiStudyDrawerProps {
  open: boolean;
  initialText?: string;
  onClose: () => void;
}

export function AiStudyDrawer({ open, initialText = '', onClose }: AiStudyDrawerProps) {
  const [inputText, setInputText] = useState(initialText);
  const [action, setAction] = useState<AiStudyAction>('explain');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedVocabCount, setSavedVocabCount] = useState(0);

  const aiProxyUrl = useAppStore((s) => s.aiProxyUrl);
  const aiModel = useAppStore((s) => s.aiModel);
  const isOnline = useAppStore((s) => s.isOnline);
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  if (!open) return null;

  const textToUse = inputText.trim() || initialText.trim();

  const runAction = async (selectedAction: AiStudyAction) => {
    setAction(selectedAction);
    setError(null);
    setSavedVocabCount(0);
    if (!textToUse) {
      setError('Önce analiz edilecek bir metin veya paragraf seçin.');
      return;
    }
    setLoading(true);
    try {
      const provider = new OpenAiCompatibleProxyProvider(aiProxyUrl, aiModel);
      const prompt = buildStudyPrompt(selectedAction, textToUse);
      const out = await provider.complete(prompt);
      setResponse(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI isteği başarısız oldu.');
    } finally {
      setLoading(false);
    }
  };

  const extracted = action === 'extract-vocab' ? parseExtractedVocab(response) : [];

  const saveAllVocab = async () => {
    for (const item of extracted) {
      await upsertDictionaryEntry({
        term: item.term,
        article: item.article,
        translation: item.translation,
        language: 'de',
        partOfSpeech: item.partOfSpeech ?? 'Kelime',
        cefrLevel: item.cefrLevel ?? 'B1',
        exampleSentence: '',
        exampleTranslation: '',
        category: 'AI Çıkarma',
        isFavorite: false,
      });
    }
    setSavedVocabCount(extracted.length);
  };

  return (
    <aside
      className="nx-card"
      style={{
        position: 'fixed',
        right: 16,
        top: 64,
        bottom: 16,
        width: 'min(380px, calc(100vw - 32px))',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 55,
        boxShadow: 'var(--nx-shadow-md)',
        overflow: 'hidden',
      }}
      aria-label="AI Çalışma Paneli"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          borderBottom: '1px solid var(--nx-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13.5 }}>
          <Sparkles size={16} color="var(--nx-accent)" />
          <span>AI Study Assistant</span>
        </div>
        <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={onClose}>
          <X size={15} />
        </button>
      </div>

      <div style={{ padding: 12, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(!aiProxyUrl || !isOnline) && (
          <div className="nx-cap-note" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 0 }}>
            <span>
              {!isOnline
                ? 'Çevrimdışı moddasınız. AI özellikleri internet bağlantısı gerektirir.'
                : 'AI Proxy adresi henüz ayarlanmadı. API anahtarları frontend koduna gömülmez.'}
            </span>
            {!aiProxyUrl && (
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                style={{ height: 28, fontSize: 11.5, alignSelf: 'flex-start' }}
                onClick={() => {
                  onClose();
                  setActiveSection('settings');
                }}
              >
                <Settings size={13} />
                <span>Settings’te Yapılandır</span>
              </button>
            )}
          </div>
        )}

        <textarea
          value={inputText || initialText}
          onChange={(e) => setInputText(e.target.value)}
          rows={4}
          placeholder="PDF paragrafını veya çalışma metninizi buraya yapıştırın..."
          style={{
            width: '100%',
            padding: 10,
            borderRadius: 10,
            border: '1px solid var(--nx-border-strong)',
            background: 'var(--nx-bg-surface)',
            fontSize: 13,
            resize: 'vertical',
          }}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {AI_STUDY_ACTIONS.slice(0, 8).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nx-btn ${action === item.id ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
              style={{ height: 28, fontSize: 11.5, padding: '0 9px' }}
              disabled={loading}
              onClick={() => void runAction(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading && <div style={{ fontSize: 12.5, color: 'var(--nx-text-muted)' }}>Yanıt hazırlanıyor...</div>}
        {error && (
          <div style={{ padding: 10, borderRadius: 8, background: 'var(--nx-danger-soft)', color: 'var(--nx-danger)', fontSize: 12 }}>
            {error}
          </div>
        )}

        {response && (
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: 'var(--nx-bg-subtle)',
              fontSize: 13,
              lineHeight: 1.55,
              whiteSpace: 'pre-wrap',
            }}
          >
            {response}
          </div>
        )}

        {extracted.length > 0 && (
          <button type="button" className="nx-btn nx-btn-primary" onClick={() => void saveAllVocab()}>
            {savedVocabCount > 0 ? <Check size={15} /> : <BookmarkPlus size={15} />}
            <span>
              {savedVocabCount > 0
                ? `${savedVocabCount} kelime sözlüğe eklendi`
                : `${extracted.length} kelimeyi Sözlüğe Kaydet`}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
}

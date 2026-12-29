import React, { useRef, useState } from 'react';
import { BookmarkPlus, Check, Minus, Volume2, X } from 'lucide-react';
import { upsertDictionaryEntry } from '../../services/storage/dictionaryRepository';
import type { SupportedLanguage, TranslationResult } from '../../types/dictionary';

interface TranslateCardProps {
  result: TranslationResult | null;
  loading?: boolean;
  error?: string | null;
  initialPos?: { x: number; y: number };
  onClose: () => void;
}

const SOURCE_LABELS: Record<TranslationResult['source'], string> = {
  cache: 'Önbellek',
  'ai-proxy': 'AI Bağlamlı',
  'translate-proxy': 'Çeviri Proxy',
  'dictionary-api': 'Sözlük API',
};

export function TranslateCard({
  result,
  loading = false,
  error = null,
  initialPos = { x: 24, y: 84 },
  onClose,
}: TranslateCardProps) {
  const [pos, setPos] = useState(initialPos);
  const [minimized, setMinimized] = useState(false);
  const [saved, setSaved] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  if (!loading && !error && !result) return null;

  const handleDragStart = (e: React.PointerEvent) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - 310, d.origX + (e.clientX - d.startX))),
      y: Math.max(8, Math.min(window.innerHeight - 100, d.origY + (e.clientY - d.startY))),
    });
  };

  const handleDragEnd = () => {
    dragRef.current = null;
  };

  const speak = (text: string, lang = 'de-DE') => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    window.speechSynthesis.speak(utter);
  };

  const handleSave = async () => {
    if (!result) return;
    const lang: SupportedLanguage =
      result.sourceLang === 'de' ? 'de' : result.sourceLang === 'en' ? 'en' : 'other';
    await upsertDictionaryEntry({
      term: result.sourceText,
      translation: result.translation,
      language: lang,
      partOfSpeech: result.partOfSpeech,
      article: result.article,
      plural: result.plural,
      conjugation: result.conjugation,
      cefrLevel: result.cefrLevel ?? 'A1',
      exampleSentence: result.exampleSentence ?? '',
      exampleTranslation: result.exampleTranslation ?? '',
      category: 'PDF Çeviri',
      isFavorite: false,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <aside
      className="nx-card"
      style={{
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        width: minimized ? 230 : 304,
        boxShadow: 'var(--nx-shadow-md)',
        zIndex: 60,
        overflow: 'hidden',
      }}
      aria-label="Smart Translate Kartı"
    >
      <div
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          background: 'var(--nx-navy-900)',
          color: '#fff',
          cursor: 'grab',
          userSelect: 'none',
          touchAction: 'none',
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 600 }}>Smart Translate</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            type="button"
            style={{ color: '#bae0fd', width: 24, height: 24, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setMinimized((v) => !v)}
            aria-label="Küçült"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            style={{ color: '#bae0fd', width: 24, height: 24, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {!minimized && (
        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          {loading && <div style={{ color: 'var(--nx-text-muted)' }}>Çevriliyor...</div>}

          {error && (
            <div style={{ color: 'var(--nx-danger)', fontSize: 12, lineHeight: 1.45 }}>{error}</div>
          )}

          {result && !loading && (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>
                    {result.article && (
                      <span className="nx-badge nx-badge-accent" style={{ marginRight: 6, height: 20 }}>
                        {result.article}
                      </span>
                    )}
                    {result.sourceText}
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--nx-accent-text)', fontWeight: 600, marginTop: 2 }}>
                    {result.translation}
                  </div>
                </div>
                <button
                  type="button"
                  className="nx-icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => speak(result.sourceText, result.sourceLang === 'en' ? 'en-US' : 'de-DE')}
                  title="Telaffuzu dinle"
                >
                  <Volume2 size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <span className="nx-badge nx-badge-unsupported">{result.partOfSpeech}</span>
                {result.cefrLevel && <span className="nx-badge nx-badge-supported">{result.cefrLevel}</span>}
                <span className="nx-badge nx-badge-accent">{SOURCE_LABELS[result.source]}</span>
              </div>

              {result.plural && (
                <div style={{ fontSize: 12, color: 'var(--nx-text-secondary)' }}>
                  <strong>Çoğul:</strong> {result.plural}
                </div>
              )}
              {result.conjugation && (
                <div style={{ fontSize: 12, color: 'var(--nx-text-secondary)' }}>
                  <strong>Çekim:</strong> {result.conjugation}
                </div>
              )}
              {result.exampleSentence && (
                <div
                  style={{
                    fontSize: 12,
                    padding: '6px 8px',
                    borderRadius: 8,
                    background: 'var(--nx-bg-subtle)',
                    lineHeight: 1.4,
                  }}
                >
                  <div>{result.exampleSentence}</div>
                  {result.exampleTranslation && (
                    <div style={{ color: 'var(--nx-text-muted)', marginTop: 3 }}>
                      {result.exampleTranslation}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                className="nx-btn nx-btn-primary"
                style={{ width: '100%', height: 34, marginTop: 2 }}
                onClick={() => void handleSave()}
              >
                {saved ? <Check size={15} /> : <BookmarkPlus size={15} />}
                <span>{saved ? 'Sözlüğe Kaydedildi' : 'Sözlüğe Kaydet'}</span>
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}

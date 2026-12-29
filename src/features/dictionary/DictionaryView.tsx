import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  deleteDictionaryEntry,
  filterDictionaryEntries,
  listDictionaryEntries,
  upsertDictionaryEntry,
} from '../../services/storage/dictionaryRepository';
import type {
  CefrLevel,
  DictionaryEntry,
  SupportedLanguage,
  WordStatus,
} from '../../types/dictionary';
import {
  applySm2Review,
  buildMultipleChoiceQuiz,
  getDueWords,
  type QuizQuestion,
} from './spacedRepetition';

const EMPTY_FORM = {
  term: '',
  translation: '',
  language: 'de' as SupportedLanguage,
  partOfSpeech: 'İsim',
  article: '',
  plural: '',
  cefrLevel: 'A1' as CefrLevel,
  exampleSentence: '',
  exampleTranslation: '',
  category: 'Genel',
};

export function DictionaryView() {
  const [tab, setTab] = useState<'list' | 'quiz-mc' | 'quiz-recall'>('list');
  const [entries, setEntries] = useState<DictionaryEntry[]>([]);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<WordStatus | 'all'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [mcQuestions, setMcQuestions] = useState<QuizQuestion[]>([]);
  const [mcIdx, setMcIdx] = useState(0);
  const [mcScore, setMcScore] = useState(0);
  const [mcSelected, setMcSelected] = useState<string | null>(null);

  const [recallIdx, setRecallIdx] = useState(0);
  const [recallRevealed, setRecallRevealed] = useState(false);

  const refresh = useCallback(async () => {
    setEntries(await listDictionaryEntries());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const filtered = filterDictionaryEntries(entries, {
    search,
    cefrLevel: levelFilter,
    status: statusFilter,
    favoritesOnly,
  });

  const dueWords = getDueWords(entries);

  const speak = (text: string, lang: SupportedLanguage) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'en' ? 'en-US' : 'de-DE';
    window.speechSynthesis.speak(utter);
  };

  const handleSaveForm = async () => {
    if (!form.term.trim() || !form.translation.trim()) return;
    await upsertDictionaryEntry({
      ...(editingId ? { id: editingId } : {}),
      ...form,
      article: form.article.trim() || undefined,
      plural: form.plural.trim() || undefined,
      isFavorite: editingId
        ? entries.find((e) => e.id === editingId)?.isFavorite ?? false
        : false,
    });
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(false);
    await refresh();
  };

  const handleEdit = (entry: DictionaryEntry) => {
    setEditingId(entry.id);
    setForm({
      term: entry.term,
      translation: entry.translation,
      language: entry.language,
      partOfSpeech: entry.partOfSpeech,
      article: entry.article ?? '',
      plural: entry.plural ?? '',
      cefrLevel: entry.cefrLevel,
      exampleSentence: entry.exampleSentence,
      exampleTranslation: entry.exampleTranslation,
      category: entry.category,
    });
    setShowForm(true);
  };

  const handleExportCsv = () => {
    const header = 'Kelime,Artikel,Anlam,Dil,Tür,Seviye,Çoğul,Kategori,Örnek,Örnek Çeviri,Durum';
    const rows = entries.map((e) =>
      [e.term, e.article ?? '', e.translation, e.language, e.partOfSpeech, e.cefrLevel, e.plural ?? '', e.category, e.exampleSentence, e.exampleTranslation, e.status]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-dictionary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startMcQuiz = () => {
    setMcQuestions(buildMultipleChoiceQuiz(entries, 10));
    setMcIdx(0);
    setMcScore(0);
    setMcSelected(null);
    setTab('quiz-mc');
  };

  const handleAnswerMc = async (option: string) => {
    if (mcSelected) return;
    setMcSelected(option);
    const q = mcQuestions[mcIdx];
    const correct = option === q.correctAnswer;
    if (correct) setMcScore((s) => s + 1);
    const updated = applySm2Review(q.entry, correct ? 4 : 1);
    await upsertDictionaryEntry(updated);
    await refresh();
  };

  const handleRecallGrade = async (quality: number) => {
    const current = (dueWords.length > 0 ? dueWords : entries)[recallIdx];
    if (!current) return;
    await upsertDictionaryEntry(applySm2Review(current, quality));
    await refresh();
    setRecallRevealed(false);
    setRecallIdx((i) => i + 1);
  };

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 960 }}>
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18 }}>
                Dictionary — Kişisel Sözlük & Tekrar
              </h1>
              <div className="nx-settings-hint">
                Toplam {entries.length} kelime · Bugün tekrar edilecek: <strong>{dueWords.length}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={handleExportCsv} disabled={entries.length === 0}>
                <Download size={15} />
                <span>CSV</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                  setShowForm((v) => !v);
                }}
              >
                <Plus size={15} />
                <span>Kelime Ekle</span>
              </button>
            </div>
          </div>

          <div className="nx-segmented" role="tablist">
            <button type="button" className={tab === 'list' ? 'is-active' : ''} onClick={() => setTab('list')}>
              Kelimelerim ({filtered.length})
            </button>
            <button type="button" className={tab === 'quiz-mc' ? 'is-active' : ''} onClick={startMcQuiz} disabled={entries.length < 2}>
              Çoktan Seçmeli Test
            </button>
            <button type="button" className={tab === 'quiz-recall' ? 'is-active' : ''} onClick={() => { setRecallIdx(0); setRecallRevealed(false); setTab('quiz-recall'); }} disabled={entries.length === 0}>
              Hatırlama Kartları ({dueWords.length || entries.length})
            </button>
          </div>
        </section>

        {showForm && (
          <section className="nx-card nx-settings-section">
            <h2 className="nx-settings-title">{editingId ? 'Kelimeyi Düzenle' : 'Yeni Kelime'}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
              <input value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })} placeholder="Kelime (ör. Vertrag)" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
              <input value={form.translation} onChange={(e) => setForm({ ...form, translation: e.target.value })} placeholder="Türkçe anlamı" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
              <input value={form.article} onChange={(e) => setForm({ ...form, article: e.target.value })} placeholder="Artikel (der/die/das)" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
              <input value={form.plural} onChange={(e) => setForm({ ...form, plural: e.target.value })} placeholder="Çoğul biçimi" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as SupportedLanguage })} className="nx-mode-pill" style={{ height: 36 }}>
                <option value="de">Almanca</option>
                <option value="en">İngilizce</option>
                <option value="other">Diğer</option>
              </select>
              <select value={form.cefrLevel} onChange={(e) => setForm({ ...form, cefrLevel: e.target.value as CefrLevel })} className="nx-mode-pill" style={{ height: 36 }}>
                {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <input value={form.partOfSpeech} onChange={(e) => setForm({ ...form, partOfSpeech: e.target.value })} placeholder="Tür (İsim/Fiil...)" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Kategori" className="nx-mode-pill" style={{ height: 36, fontWeight: 400 }} />
            </div>
            <input value={form.exampleSentence} onChange={(e) => setForm({ ...form, exampleSentence: e.target.value })} placeholder="Örnek cümle" className="nx-mode-pill" style={{ height: 36, fontWeight: 400, width: '100%' }} />
            <input value={form.exampleTranslation} onChange={(e) => setForm({ ...form, exampleTranslation: e.target.value })} placeholder="Örnek cümle Türkçe çevirisi" className="nx-mode-pill" style={{ height: 36, fontWeight: 400, width: '100%' }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="nx-btn nx-btn-primary" onClick={() => void handleSaveForm()}>
                Kaydet
              </button>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => setShowForm(false)}>
                Vazgeç
              </button>
            </div>
          </section>
        )}

        {tab === 'list' && (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--nx-text-muted)' }} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Kelime veya anlam ara..."
                  style={{
                    width: '100%',
                    height: 36,
                    paddingLeft: 32,
                    paddingRight: 10,
                    borderRadius: 10,
                    border: '1px solid var(--nx-border-strong)',
                    background: 'var(--nx-bg-surface)',
                  }}
                />
              </div>
              <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value as CefrLevel | 'all')} className="nx-mode-pill" style={{ height: 36 }}>
                <option value="all">Tüm Seviyeler</option>
                <option value="A1">A1</option>
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as WordStatus | 'all')} className="nx-mode-pill" style={{ height: 36 }}>
                <option value="all">Tüm Durumlar</option>
                <option value="new">Yeni</option>
                <option value="review">Tekrar</option>
                <option value="mastered">Öğrenildi</option>
              </select>
              <button
                type="button"
                className={`nx-btn ${favoritesOnly ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
                onClick={() => setFavoritesOnly((v) => !v)}
              >
                <Star size={14} />
                <span>Favori</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
              {filtered.map((item) => (
                <div key={item.id} className="nx-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>
                        {item.article && <span className="nx-badge nx-badge-accent" style={{ marginRight: 5, height: 20 }}>{item.article}</span>}
                        {item.term}
                      </div>
                      <div style={{ fontSize: 14, color: 'var(--nx-accent-text)', fontWeight: 600 }}>{item.translation}</div>
                    </div>
                    <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => speak(item.term, item.language)}>
                      <Volume2 size={15} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <span className="nx-badge nx-badge-supported">{item.cefrLevel}</span>
                    <span className="nx-badge nx-badge-unsupported">{item.partOfSpeech}</span>
                    <span className={`nx-badge ${item.status === 'mastered' ? 'nx-badge-supported' : item.status === 'review' ? 'nx-badge-unverified' : 'nx-badge-accent'}`}>
                      {item.status === 'mastered' ? 'Öğrenildi' : item.status === 'review' ? 'Tekrar' : 'Yeni'}
                    </span>
                  </div>
                  {item.plural && <div style={{ fontSize: 12, color: 'var(--nx-text-secondary)' }}>Çoğul: {item.plural}</div>}
                  {item.exampleSentence && (
                    <div style={{ fontSize: 12, background: 'var(--nx-bg-subtle)', padding: '6px 8px', borderRadius: 8 }}>
                      <div>{item.exampleSentence}</div>
                      {item.exampleTranslation && <div style={{ color: 'var(--nx-text-muted)' }}>{item.exampleTranslation}</div>}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2, marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="nx-icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={async () => {
                        await upsertDictionaryEntry({ ...item, isFavorite: !item.isFavorite });
                        await refresh();
                      }}
                    >
                      <Star size={14} fill={item.isFavorite ? '#FACC15' : 'none'} color={item.isFavorite ? '#D97706' : undefined} />
                    </button>
                    <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} onClick={() => handleEdit(item)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="nx-icon-btn"
                      style={{ width: 28, height: 28, color: 'var(--nx-danger)' }}
                      onClick={async () => {
                        await deleteDictionaryEntry(item.id);
                        await refresh();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="nx-card" style={{ padding: 28, textAlign: 'center', color: 'var(--nx-text-muted)' }}>
                Henüz kayıtlı kelime bulunamadı. Smart Translate üzerinden veya “Kelime Ekle” düğmesiyle ekleyebilirsiniz.
              </div>
            )}
          </>
        )}

        {tab === 'quiz-mc' && (
          <section className="nx-card nx-settings-section">
            {mcIdx < mcQuestions.length ? (
              <>
                <div className="nx-settings-hint">
                  Soru {mcIdx + 1} / {mcQuestions.length} · Doğru: {mcScore}
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, padding: '8px 0' }}>
                  {mcQuestions[mcIdx].entry.article ? `${mcQuestions[mcIdx].entry.article} ` : ''}
                  {mcQuestions[mcIdx].entry.term}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                  {mcQuestions[mcIdx].options.map((opt) => {
                    const isPicked = mcSelected === opt;
                    const isCorrect = opt === mcQuestions[mcIdx].correctAnswer;
                    return (
                      <button
                        key={opt}
                        type="button"
                        className="nx-btn nx-btn-secondary"
                        style={{
                          height: 44,
                          borderColor: mcSelected
                            ? isCorrect
                              ? 'var(--nx-success)'
                              : isPicked
                                ? 'var(--nx-danger)'
                                : undefined
                            : undefined,
                          background: mcSelected
                            ? isCorrect
                              ? 'var(--nx-success-soft)'
                              : isPicked
                                ? 'var(--nx-danger-soft)'
                                : undefined
                            : undefined,
                        }}
                        onClick={() => void handleAnswerMc(opt)}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {mcSelected && (
                  <button
                    type="button"
                    className="nx-btn nx-btn-primary"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                      setMcSelected(null);
                      setMcIdx((i) => i + 1);
                    }}
                  >
                    Sonraki Soru →
                  </button>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: 20 }}>
                <h2 className="nx-settings-title">Test Tamamlandı!</h2>
                <p style={{ color: 'var(--nx-text-secondary)' }}>
                  Skor: <strong>{mcScore} / {mcQuestions.length}</strong>
                </p>
                <button type="button" className="nx-btn nx-btn-primary" onClick={startMcQuiz}>
                  Yeniden Başlat
                </button>
              </div>
            )}
          </section>
        )}

        {tab === 'quiz-recall' && (
          <section className="nx-card nx-settings-section" style={{ alignItems: 'center', textAlign: 'center', padding: 32 }}>
            {(() => {
              const pool = dueWords.length > 0 ? dueWords : entries;
              const current = pool[recallIdx];
              if (!current) {
                return (
                  <>
                    <h2 className="nx-settings-title">Bugünkü tekrar tamamlandı!</h2>
                    <button type="button" className="nx-btn nx-btn-primary" onClick={() => setTab('list')}>
                      Sözlüğe Dön
                    </button>
                  </>
                );
              }
              return (
                <>
                  <span className="nx-badge nx-badge-accent">{current.cefrLevel} · {current.partOfSpeech}</span>
                  <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>
                    {current.article ? `${current.article} ` : ''}
                    {current.term}
                  </div>
                  {recallRevealed ? (
                    <>
                      <div style={{ fontSize: 20, color: 'var(--nx-accent-text)', fontWeight: 600 }}>
                        {current.translation}
                      </div>
                      {current.exampleSentence && (
                        <div style={{ fontSize: 13, color: 'var(--nx-text-secondary)' }}>{current.exampleSentence}</div>
                      )}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
                        <button type="button" className="nx-btn nx-btn-danger" onClick={() => void handleRecallGrade(1)}>Unuttum</button>
                        <button type="button" className="nx-btn nx-btn-secondary" onClick={() => void handleRecallGrade(3)}>Zor</button>
                        <button type="button" className="nx-btn nx-btn-secondary" onClick={() => void handleRecallGrade(4)}>İyi</button>
                        <button type="button" className="nx-btn nx-btn-primary" onClick={() => void handleRecallGrade(5)}>Kolay</button>
                      </div>
                    </>
                  ) : (
                    <button type="button" className="nx-btn nx-btn-primary" onClick={() => setRecallRevealed(true)}>
                      Cevabı Göster
                    </button>
                  )}
                </>
              );
            })()}
          </section>
        )}
      </div>
    </div>
  );
}

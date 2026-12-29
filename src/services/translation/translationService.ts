import type { CefrLevel, TranslationResult } from '../../types/dictionary';
import {
  buildTranslationCacheKey,
  getCachedTranslation,
  setCachedTranslation,
} from '../storage/translationCacheRepository';

export interface TranslateOptions {
  text: string;
  context?: string;
  sourceLang?: string;
  targetLang?: string;
  translateProxyUrl?: string;
  aiProxyUrl?: string;
  aiModel?: string;
}

function guessGermanPartOfSpeech(word: string): string {
  const clean = word.trim();
  if (!clean || clean.includes(' ')) return 'İfade';
  if (/^(der|die|das)\s+/i.test(clean)) return 'İsim';
  if (/^[A-ZÄÖÜ]/.test(clean)) return 'İsim';
  if (/(en|ern|eln)$/.test(clean) && clean.length > 3) return 'Fiil';
  if (/(lich|ig|isch|bar|sam|los|voll)$/.test(clean)) return 'Sıfat';
  return 'Kelime';
}

function extractArticle(word: string): { cleanTerm: string; article?: string } {
  const match = word.trim().match(/^(der|die|das)\s+(.+)$/i);
  if (match) {
    return { article: match[1].toLowerCase(), cleanTerm: match[2].trim() };
  }
  return { cleanTerm: word.trim() };
}

function parseJsonBlock(raw: string): Partial<TranslationResult> | null {
  try {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    return JSON.parse(raw.slice(start, end + 1)) as Partial<TranslationResult>;
  } catch {
    return null;
  }
}

export async function translateText(options: TranslateOptions): Promise<TranslationResult> {
  const sourceText = options.text.trim();
  if (!sourceText) {
    throw new Error('Çevrilecek metin boş olamaz.');
  }

  const sourceLang = options.sourceLang ?? 'de';
  const targetLang = options.targetLang ?? 'tr';
  const cacheKey = buildTranslationCacheKey(sourceText, sourceLang, targetLang, options.context);

  const cached = await getCachedTranslation(cacheKey);
  if (cached) {
    return { ...cached, source: 'cache' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('İnternet bağlantısı yok. Daha önce çevrilmemiş kelimeler çevrimdışı çevrilemez.');
  }

  // 1. Custom Translate Proxy (if user configured)
  if (options.translateProxyUrl?.trim()) {
    const res = await fetch(options.translateProxyUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: sourceText,
        context: options.context,
        sourceLang,
        targetLang,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<TranslationResult>;
      const result: TranslationResult = {
        sourceText,
        translation: data.translation || '',
        sourceLang,
        targetLang,
        partOfSpeech: data.partOfSpeech || guessGermanPartOfSpeech(sourceText),
        article: data.article,
        plural: data.plural,
        conjugation: data.conjugation,
        cefrLevel: data.cefrLevel,
        exampleSentence: data.exampleSentence,
        exampleTranslation: data.exampleTranslation,
        source: 'translate-proxy',
        cachedAt: Date.now(),
      };
      if (result.translation) {
        await setCachedTranslation(cacheKey, result);
        return result;
      }
    }
  }

  // 2. OpenAI-compatible AI Proxy for rich contextual German-Turkish cards
  if (options.aiProxyUrl?.trim()) {
    try {
      const endpoint = `${options.aiProxyUrl.trim().replace(/\/+$/, '')}/chat/completions`;
      const prompt = [
        `Aşağıdaki ${sourceLang === 'de' ? 'Almanca' : sourceLang} kelime veya ifadeyi bağlamı dikkate alarak Türkçeye çevir ve SADECE geçerli JSON döndür:`,
        `Metin: "${sourceText}"`,
        options.context ? `Bağlam cümlesi: "${options.context}"` : '',
        'JSON şeması: {"translation":"...","partOfSpeech":"İsim|Fiil|Sıfat|Zarf|İfade","article":"der|die|das|","plural":"...","conjugation":"...","cefrLevel":"A1|A2|B1|B2","exampleSentence":"...","exampleTranslation":"..."}',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: options.aiModel || 'auto',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content ?? '';
        const parsed = parseJsonBlock(content);
        if (parsed?.translation) {
          const result: TranslationResult = {
            sourceText,
            translation: parsed.translation,
            sourceLang,
            targetLang,
            partOfSpeech: parsed.partOfSpeech || guessGermanPartOfSpeech(sourceText),
            article: parsed.article || undefined,
            plural: parsed.plural || undefined,
            conjugation: parsed.conjugation || undefined,
            cefrLevel: (parsed.cefrLevel as CefrLevel) || undefined,
            exampleSentence: parsed.exampleSentence || options.context,
            exampleTranslation: parsed.exampleTranslation,
            source: 'ai-proxy',
            cachedAt: Date.now(),
          };
          await setCachedTranslation(cacheKey, result);
          return result;
        }
      }
    } catch {
      // Fall through cleanly to public translation API
    }
  }

  // 3. Public dictionary/translation fallback (no API key required)
  const { cleanTerm, article } = extractArticle(sourceText);
  const queryUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    cleanTerm
  )}&langpair=${encodeURIComponent(sourceLang)}|${encodeURIComponent(targetLang)}`;
  const res = await fetch(queryUrl);
  if (!res.ok) {
    throw new Error(`Çeviri servisine ulaşılamadı (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as {
    responseData?: { translatedText?: string };
    responseStatus?: number;
  };
  const translated = json.responseData?.translatedText?.trim();
  if (!translated) {
    throw new Error('Bu metin için çeviri sonucu alınamadı.');
  }

  const result: TranslationResult = {
    sourceText,
    translation: translated,
    sourceLang,
    targetLang,
    partOfSpeech: sourceLang === 'de' ? guessGermanPartOfSpeech(sourceText) : 'Kelime',
    article,
    exampleSentence: options.context,
    source: 'dictionary-api',
    cachedAt: Date.now(),
  };

  await setCachedTranslation(cacheKey, result);
  return result;
}

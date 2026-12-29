import type { AiStudyProvider } from './index';

export type AiStudyAction =
  | 'explain'
  | 'summarize'
  | 'key-points'
  | 'simplify'
  | 'questions'
  | 'quiz'
  | 'analyze-notes'
  | 'correct-german'
  | 'grammar-explain'
  | 'extract-vocab'
  | 'translate'
  | 'study-plan';

export const AI_STUDY_ACTIONS: Array<{ id: AiStudyAction; label: string; description: string }> = [
  { id: 'explain', label: 'Açıkla', description: 'Metni anlaşılır şekilde açıkla' },
  { id: 'summarize', label: 'Özetle', description: 'Kısa ve net özet çıkar' },
  { id: 'key-points', label: 'Önemli Noktalar', description: 'Kritik maddeleri listele' },
  { id: 'simplify', label: 'Sadeleştir', description: 'Daha basit dille yeniden yaz' },
  { id: 'questions', label: 'Soru Hazırla', description: 'Çalışma soruları üret' },
  { id: 'quiz', label: 'Test Oluştur', description: 'Çoktan seçmeli mini test' },
  { id: 'analyze-notes', label: 'Not Analizi', description: 'Eksik ve güçlü noktaları analiz et' },
  { id: 'correct-german', label: 'Almanca Düzelt', description: 'Cümle hatalarını düzelt' },
  { id: 'grammar-explain', label: 'Gramer Açıkla', description: 'Almanca dil bilgisi analizi' },
  { id: 'extract-vocab', label: 'Kelime Çıkar', description: 'Sözlüğe kaydedilebilir liste' },
  { id: 'translate', label: 'Çevir', description: 'Bağlamlı Türkçe çeviri' },
  { id: 'study-plan', label: 'Çalışma Planı', description: 'Konu için öğrenme planı' },
];

export interface ExtractedVocabItem {
  term: string;
  article?: string;
  translation: string;
  cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2';
  partOfSpeech?: string;
}

export function buildStudyPrompt(
  action: AiStudyAction,
  text: string,
  extraContext?: string
): string {
  const instructions: Record<AiStudyAction, string> = {
    explain: 'Aşağıdaki metni net, öğretici ve maddeler halinde Türkçe açıkla:',
    summarize: 'Aşağıdaki metnin kısa ve öz bir özetini çıkar:',
    'key-points': 'Aşağıdaki metinden en önemli kavramları ve noktaları madde madde çıkar:',
    simplify: 'Aşağıdaki metni daha sade ve anlaşılır bir dille yeniden ifade et:',
    questions: 'Aşağıdaki metni anlamayı test edecek 5 çalışma sorusu hazırla:',
    quiz: 'Aşağıdaki metinden 4 şıklı 5 adet çoktan seçmeli test sorusu ve cevap anahtarı oluştur:',
    'analyze-notes': 'Aşağıdaki notları incele; eksikleri, belirsizlikleri ve geliştirme önerilerini listele:',
    'correct-german': 'Aşağıdaki Almanca cümleleri düzelt, hataları göster ve doğru halini Türkçe açıkla:',
    'grammar-explain': 'Aşağıdaki Almanca metnin gramer yapılarını (artikel, kasus, fiil çekimi, cümle düzeni) açıkla:',
    'extract-vocab':
      'Aşağıdaki metinden önemli Almanca kelimeleri çıkar ve SADECE şu formatta satır satır yaz: `artikel kelime — Türkçe anlamı [A1/A2/B1/B2]` (ör: `der Vertrag — sözleşme [B1]`):',
    translate: 'Aşağıdaki metni bağlamını koruyarak doğal Türkçeye çevir:',
    'study-plan': 'Aşağıdaki konuya veya metne göre 7 günlük pratik bir çalışma planı oluştur:',
  };

  return [
    instructions[action],
    '',
    text.trim(),
    extraContext ? `\nEk Bağlam:\n${extraContext.trim()}` : '',
  ]
    .filter((v) => v !== '')
    .join('\n');
}

export function parseExtractedVocab(raw: string): ExtractedVocabItem[] {
  const lines = raw.split(/\r?\n/);
  const items: ExtractedVocabItem[] = [];
  for (const line of lines) {
    const cleaned = line.replace(/^[-*•\d.)\s]+/, '').replace(/`/g, '').trim();
    const match = cleaned.match(/^(.+?)\s*[—–-]\s*(.+?)(?:\s*\[(A1|A2|B1|B2)\])?$/i);
    if (!match) continue;
    const rawTerm = match[1].trim();
    const translation = match[2].trim();
    const level = match[3]?.toUpperCase() as 'A1' | 'A2' | 'B1' | 'B2' | undefined;
    const articleMatch = rawTerm.match(/^(der|die|das)\s+(.+)$/i);
    items.push({
      term: articleMatch ? articleMatch[2].trim() : rawTerm,
      article: articleMatch ? articleMatch[1].toLowerCase() : undefined,
      translation,
      cefrLevel: level ?? 'B1',
      partOfSpeech: articleMatch ? 'İsim' : 'Kelime',
    });
  }
  return items;
}

/**
 * OpenAI-compatible proxy adapter.
 * Routes strictly through a user-configured secure backend/local proxy URL.
 * API keys are NEVER stored in frontend source code.
 */
export class OpenAiCompatibleProxyProvider implements AiStudyProvider {
  public readonly id = 'openai-compatible-proxy';
  public readonly label = 'Yapılandırılmış AI Proxy';

  private baseUrl: string;
  private model: string;

  constructor(baseUrl: string, model = '') {
    this.baseUrl = baseUrl.trim().replace(/\/+$/, '');
    this.model = model.trim();
  }

  public isConfigured(): boolean {
    return this.baseUrl.length > 0;
  }

  public async complete(prompt: string, context?: string): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error(
        'AI Proxy adresi tanımlanmamış. Settings → AI & Çeviri Proxy bölümünden güvenli backend adresinizi girin.'
      );
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('İnternet bağlantısı yok. AI Asistan çevrimiçi bağlantı gerektirir.');
    }

    const messages = [
      {
        role: 'system',
        content:
          'Sen NEXORA kişisel öğrenme asistanısın. Yanıtlarını net, yapılandırılmış ve Türkçe olarak ver.',
      },
      ...(context ? [{ role: 'user', content: `Bağlam:\n${context}` }] : []),
      { role: 'user', content: prompt },
    ];

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model || 'auto',
        messages,
        temperature: 0.35,
      }),
    });

    if (!res.ok) {
      throw new Error(`AI servisi yanıt vermedi (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = json.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      throw new Error('AI servisinden boş yanıt döndü.');
    }
    return reply;
  }
}

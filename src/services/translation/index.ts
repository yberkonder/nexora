/**
 * Translation Service Abstraction — Phase 5.
 * API keys must NEVER live in frontend code; requests will route through a secure backend proxy.
 */
export interface TranslationProvider {
  readonly id: string;
  translate(input: {
    text: string;
    context?: string;
    sourceLang: string;
    targetLang: string;
  }): Promise<{ translatedText: string }>;
}

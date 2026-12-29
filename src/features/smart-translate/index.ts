/**
 * Smart Translate Module — Phase 5 placeholder.
 * Will support Tap to Translate, Select to Translate, and Smart Translate Tool
 * using PDF text layer first and OCR fallback when needed.
 */
export interface TranslationRequest {
  text: string;
  contextSentence?: string;
  sourceLang: string;
  targetLang: string;
}

export const SMART_TRANSLATE_PHASE = 5;

import type { OcrWordBox } from '../../../services/ocr/index';
import type { PdfTextEdit } from '../../../types/pdf';
import { createId } from '../../../utils/id';
import type { TextSpanItem } from '../pdfLoader';

export interface FindReplaceRule {
  find: string;
  replace: string;
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface FindMatch {
  id: string;
  source: 'native' | 'ocr';
  pageNumber: number;
  originalText: string;
  replacedPreview: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildFindRegex(rule: FindReplaceRule): RegExp | null {
  if (!rule.find) return null;
  const escaped = escapeRegExp(rule.find);
  const pattern = rule.wholeWord ? `\\b${escaped}\\b` : escaped;
  return new RegExp(pattern, rule.caseSensitive ? 'g' : 'gi');
}

export function findMatchesInPage(
  pageNumber: number,
  spans: TextSpanItem[],
  ocrWords: OcrWordBox[],
  rule: FindReplaceRule,
  dpr = 1
): FindMatch[] {
  const regex = buildFindRegex(rule);
  if (!regex) return [];
  const matches: FindMatch[] = [];

  for (const span of spans) {
    regex.lastIndex = 0;
    if (!regex.test(span.str)) continue;
    regex.lastIndex = 0;
    matches.push({
      id: createId('m'),
      source: 'native',
      pageNumber,
      originalText: span.str,
      replacedPreview: span.str.replace(regex, rule.replace),
      x: span.x,
      y: span.y,
      width: span.width,
      height: span.height,
      fontSize: Math.max(10, Math.round(span.fontSize)),
    });
  }

  if (spans.length === 0) {
    for (const w of ocrWords) {
      regex.lastIndex = 0;
      if (!regex.test(w.text)) continue;
      regex.lastIndex = 0;
      matches.push({
        id: createId('m'),
        source: 'ocr',
        pageNumber,
        originalText: w.text,
        replacedPreview: w.text.replace(regex, rule.replace),
        x: w.x / dpr,
        y: w.y / dpr,
        width: w.width / dpr,
        height: w.height / dpr,
        fontSize: Math.max(10, Math.round((w.height / dpr) * 0.85)),
      });
    }
  }

  return matches;
}

export function buildTextEditsFromMatches(
  matches: FindMatch[],
  defaultBgColor = '#FFFFFF'
): PdfTextEdit[] {
  const now = Date.now();
  return matches.map((m) => ({
    id: createId('tedit'),
    mode: m.source === 'native' ? 'native-text-edit' : 'ocr-text-edit',
    origX: m.x,
    origY: m.y,
    origWidth: m.width,
    origHeight: m.height,
    x: m.x,
    y: m.y,
    width: Math.max(80, m.width + 18),
    height: Math.max(22, m.height + 6),
    originalText: m.originalText,
    newText: m.replacedPreview,
    fontFamily: 'sans',
    fontSize: m.fontSize,
    color: '#0F1B2D',
    align: 'left',
    bgColor: defaultBgColor,
    layerId: 'layer-text-editing',
    updatedAt: now,
  }));
}

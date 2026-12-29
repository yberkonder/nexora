import type { PdfTextEdit } from '../../../types/pdf';

const FAMILY_MAP: Record<PdfTextEdit['fontFamily'], string> = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, "Courier New", monospace',
};

export function formatCanvasFont(edit: Pick<PdfTextEdit, 'fontFamily' | 'fontSize' | 'bold' | 'italic'>): string {
  const style = edit.italic ? 'italic ' : '';
  const weight = edit.bold ? '700 ' : '400 ';
  return `${style}${weight}${edit.fontSize}px ${FAMILY_MAP[edit.fontFamily]}`;
}

export function computeLineHeightPx(fontSize: number, lineHeightRatio = 1.28): number {
  return Math.max(fontSize, fontSize * lineHeightRatio);
}

export function applyTextStyleBatch(
  edits: PdfTextEdit[],
  selectedIds: string[],
  patch: Partial<Pick<PdfTextEdit, 'fontFamily' | 'fontSize' | 'color' | 'align' | 'bold' | 'italic' | 'underline' | 'lineHeight'>>
): PdfTextEdit[] {
  const idSet = new Set(selectedIds);
  return edits.map((e) =>
    idSet.has(e.id) && !e.locked ? { ...e, ...patch, updatedAt: Date.now() } : e
  );
}

import type { PageElement } from '../../types/notebook';
import type { TransferPayload } from '../../types/workspace';
import { createId } from '../../utils/id';

export const NEXORA_TRANSFER_MIME = 'application/x-nexora-transfer';

export function serializeTransferPayload(payload: TransferPayload): string {
  return JSON.stringify(payload);
}

export function parseTransferPayload(raw: string): TransferPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<TransferPayload>;
    if (!parsed || !parsed.kind || !parsed.sourceRef?.sourceId) return null;
    return parsed as TransferPayload;
  } catch {
    return null;
  }
}

export function createElementFromTransfer(
  payload: TransferPayload,
  targetPageId: string,
  dropX = 80,
  dropY = 120,
  defaultColor = '#0F1B2D'
): PageElement {
  const now = Date.now();
  const base = {
    id: createId('el'),
    pageId: targetPageId,
    x: Math.max(12, dropX),
    y: Math.max(12, dropY),
    sourceRef: payload.sourceRef,
    createdAt: now,
    updatedAt: now,
  };

  if (payload.kind === 'image' && payload.dataUrl) {
    return {
      ...base,
      type: 'image',
      width: 340,
      height: 240,
      dataUrl: payload.dataUrl,
    };
  }

  if (payload.kind === 'table' && payload.rows) {
    return {
      ...base,
      type: 'table',
      width: 420,
      height: Math.max(110, payload.rows.length * 36 + 32),
      rows: payload.rows,
    };
  }

  if (payload.kind === 'formula') {
    return {
      ...base,
      type: 'formula',
      width: 320,
      height: 120,
      expression: payload.expression ?? '',
      note: payload.note ?? '',
      unit: payload.unit,
    };
  }

  return {
    ...base,
    type: 'text',
    width: 340,
    height: 112,
    content: payload.text ?? '',
    color: defaultColor,
    fontSize: 15,
  };
}

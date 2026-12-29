import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfLayer } from '../../../types/pdf';
import { createId } from '../../../utils/id';

export function createDefaultLayers(): PdfLayer[] {
  return [
    { id: 'layer-original', name: 'Original Content', kind: 'original', visible: true, locked: true, order: 0 },
    { id: 'layer-text-editing', name: 'Text Editing', kind: 'text-editing', visible: true, locked: false, order: 1 },
    { id: 'layer-annotations', name: 'Annotations', kind: 'annotations', visible: true, locked: false, order: 2 },
    { id: 'layer-images', name: 'Images', kind: 'images', visible: true, locked: false, order: 3 },
    { id: 'layer-measurements', name: 'Technical Measurements', kind: 'measurements', visible: true, locked: false, order: 4 },
    { id: 'layer-drawings', name: 'Drawings', kind: 'drawings', visible: true, locked: false, order: 5 },
    { id: 'layer-watermarks', name: 'Watermarks', kind: 'watermarks', visible: true, locked: false, order: 6 },
    { id: 'layer-user-content', name: 'User Content', kind: 'user-content', visible: true, locked: false, order: 7 },
  ];
}

export function isLayerVisible(layers: PdfLayer[] | undefined, layerId: string): boolean {
  if (!layers || layers.length === 0) return true;
  const found = layers.find((l) => l.id === layerId);
  return found ? found.visible : true;
}

export function toggleLayerVisibility(layers: PdfLayer[], id: string): PdfLayer[] {
  return layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l));
}

export function toggleLayerLock(layers: PdfLayer[], id: string): PdfLayer[] {
  return layers.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l));
}

export function renameLayer(layers: PdfLayer[], id: string, name: string): PdfLayer[] {
  return layers.map((l) => (l.id === id ? { ...l, name: name.trim() || l.name } : l));
}

export function addCustomLayer(layers: PdfLayer[], name: string): PdfLayer[] {
  const maxOrder = layers.reduce((m, l) => Math.max(m, l.order), 0);
  return [
    ...layers,
    {
      id: createId('lyr'),
      name: name.trim() || 'Özel Katman',
      kind: 'custom',
      visible: true,
      locked: false,
      order: maxOrder + 1,
    },
  ];
}

export function removeLayer(layers: PdfLayer[], id: string): PdfLayer[] {
  const target = layers.find((l) => l.id === id);
  if (!target || target.kind !== 'custom') return layers;
  return layers.filter((l) => l.id !== id);
}

export function moveLayer(layers: PdfLayer[], id: string, delta: -1 | 1): PdfLayer[] {
  const sorted = [...layers].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((l) => l.id === id);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= sorted.length) return layers;
  const [moved] = sorted.splice(idx, 1);
  sorted.splice(target, 0, moved);
  return sorted.map((l, order) => ({ ...l, order }));
}

export async function detectPdfOcgLayers(
  pdfDoc: PDFDocumentProxy
): Promise<Array<{ id: string; name: string; visible: boolean }>> {
  try {
    const config = await pdfDoc.getOptionalContentConfig();
    if (!config) return [];
    const groups = (config as unknown as { getGroups?: () => Record<string, { name?: string; visible?: boolean }> }).getGroups?.();
    if (!groups) return [];
    return Object.entries(groups).map(([id, g]) => ({
      id,
      name: g.name || id,
      visible: g.visible !== false,
    }));
  } catch {
    return [];
  }
}

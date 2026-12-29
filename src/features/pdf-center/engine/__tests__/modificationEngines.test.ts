import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { PdfPageAnnotation } from '../../../../types/pdf';
import { extractTablesFromSpans } from '../cleanupEngine';
import { buildTextEditsFromMatches, findMatchesInPage } from '../findReplaceEngine';
import { PdfHistoryEngine } from '../historyEngine';
import {
  addCustomLayer,
  createDefaultLayers,
  moveLayer,
  removeLayer,
  toggleLayerVisibility,
} from '../layerEngine';
import {
  calibrateScale,
  measureAngleDegrees,
  measureDiameterRadius,
  measureDistance,
  measurePolygonAreaPerimeter,
} from '../measurementEngine';
import {
  alignObjects,
  distributeObjects,
  groupObjects,
  reorderZIndex,
  toggleLockObjects,
  type EditableBox,
} from '../objectEditingEngine';
import { optimizePdfBuffer, validatePdfStructure } from '../optimizationEngine';
import {
  createNUpPdf,
  importPagesFromExternalPdf,
  resizePdfPages,
  splitSinglePageInTwo,
} from '../pageManagementEngine';
import { detectSensitiveData, scrubPdfMetadata } from '../securityEngine';

async function makePdf(pageCount: number): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  doc.setTitle('Secret Title');
  doc.setAuthor('Private Author');
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([400, 600]);
  }
  const b = await doc.save();
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

describe('PDF Modification Engines (FAZ 2–9)', () => {
  it('aligns, distributes, groups, locks, and reorders objects', () => {
    const items: EditableBox[] = [
      { id: 'a', x: 10, y: 10, width: 50, height: 20 },
      { id: 'b', x: 70, y: 40, width: 50, height: 20 },
      { id: 'c', x: 190, y: 90, width: 50, height: 20 },
    ];
    const aligned = alignObjects(items, ['a', 'b'], 'left');
    expect(aligned[0].x).toBe(10);
    expect(aligned[1].x).toBe(10);

    const dist = distributeObjects(items, ['a', 'b', 'c'], 'horizontal');
    expect(dist[1].x).toBe(100);

    const { items: grouped, groupId } = groupObjects(items, ['a', 'b']);
    expect(grouped[0].groupId).toBe(groupId);

    const locked = toggleLockObjects(grouped, ['a']);
    expect(locked[0].locked).toBe(true);

    const front = reorderZIndex(locked, 'b', 'front');
    expect(front[1].zIndex).toBe(1);
  });

  it('finds and replaces native and OCR text separately', () => {
    const spans = [{ str: 'Merhaba Dunya', x: 10, y: 10, width: 80, height: 14, fontSize: 12 }];
    const matches = findMatchesInPage(1, spans, [], {
      find: 'dunya',
      replace: 'NEXORA',
      caseSensitive: false,
      wholeWord: true,
    });
    expect(matches).toHaveLength(1);
    expect(matches[0].source).toBe('native');
    expect(matches[0].replacedPreview).toBe('Merhaba NEXORA');

    const edits = buildTextEditsFromMatches(matches, '#FFFFFF');
    expect(edits[0].mode).toBe('native-text-edit');
  });

  it('resizes pages, creates N-up layouts, splits single pages, and imports external pages', async () => {
    const a = await makePdf(4);
    const b = await makePdf(2);

    const resized = await resizePdfPages(a, 595.28, 841.89, { orientation: 'landscape' });
    const rDoc = await PDFDocument.load(resized);
    expect(rDoc.getPage(0).getWidth()).toBeGreaterThan(rDoc.getPage(0).getHeight());

    const nup2 = await createNUpPdf(a, 2, 'A4');
    expect((await PDFDocument.load(nup2)).getPageCount()).toBe(2);

    const nup4 = await createNUpPdf(a, 4, 'A4');
    expect((await PDFDocument.load(nup4)).getPageCount()).toBe(1);

    const split2 = await splitSinglePageInTwo(a, 1, 'vertical');
    expect((await PDFDocument.load(split2)).getPageCount()).toBe(2);

    const imported = await importPagesFromExternalPdf(a, b, 2);
    expect((await PDFDocument.load(imported)).getPageCount()).toBe(6);
  });

  it('manages default and custom layers safely', () => {
    let layers = createDefaultLayers();
    expect(layers.length).toBe(8);
    layers = addCustomLayer(layers, 'Kontrol Katmanı');
    expect(layers.length).toBe(9);
    const customId = layers[8].id;

    layers = toggleLayerVisibility(layers, customId);
    expect(layers[8].visible).toBe(false);

    layers = moveLayer(layers, customId, -1);
    expect(layers.find((l) => l.id === customId)?.order).toBe(7);

    // Core layers cannot be deleted
    layers = removeLayer(layers, 'layer-original');
    expect(layers.length).toBe(9);

    // Custom layers can be deleted
    layers = removeLayer(layers, customId);
    expect(layers.length).toBe(8);
  });

  it('refuses uncalibrated measurements and calculates calibrated distance, diameter, angle, and area', () => {
    expect(() => measureDistance({ x: 0, y: 0 }, { x: 100, y: 0 }, undefined)).toThrow(/kalibrasyon/i);

    const cal = calibrateScale({ x: 0, y: 0 }, { x: 200, y: 0 }, 100, 'mm');
    expect(cal.pixelsPerUnit).toBeCloseTo(2);

    const dist = measureDistance({ x: 0, y: 0 }, { x: 100, y: 0 }, cal);
    expect(dist.value).toBeCloseTo(50);

    const dia = measureDiameterRadius({ x: 0, y: 0 }, { x: 40, y: 0 }, 'diameter', cal);
    expect(dia.value).toBeCloseTo(20);

    const rad = measureDiameterRadius({ x: 0, y: 0 }, { x: 40, y: 0 }, 'radius', cal);
    expect(rad.value).toBeCloseTo(10);

    const ang = measureAngleDegrees({ x: 0, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(ang.value).toBeCloseTo(90);

    const area = measurePolygonAreaPerimeter(
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 20 },
        { x: 0, y: 20 },
      ],
      cal,
      'area'
    );
    expect(area.value).toBeCloseTo(100);
  });

  it('detects sensitive data, scrubs metadata, validates and optimizes PDF structure', async () => {
    const findings = detectSensitiveData([
      { pageNumber: 1, text: 'İletişim: test@example.com Tel: 05551234567' },
    ]);
    expect(findings.some((f) => f.kind === 'email')).toBe(true);
    expect(findings.some((f) => f.kind === 'phone')).toBe(true);

    const raw = await makePdf(2);
    const scrubbed = await scrubPdfMetadata(raw);
    const loaded = await PDFDocument.load(scrubbed);
    expect(loaded.getTitle()).toBe('');
    expect(loaded.getAuthor()).toBe('');

    const report = await validatePdfStructure(raw);
    expect(report.valid).toBe(true);
    expect(report.pageCount).toBe(2);

    const opt = await optimizePdfBuffer(raw, 'high');
    expect(opt.bytes.byteLength).toBeGreaterThan(0);
  });

  it('extracts table rows from text spans and tracks undo/redo checkpoints in PdfHistoryEngine', () => {
    const rows = extractTablesFromSpans([
      { str: 'D', x: 10, y: 10, width: 10, height: 10, fontSize: 10 },
      { str: '50mm', x: 80, y: 11, width: 30, height: 10, fontSize: 10 },
      { str: 'n', x: 10, y: 40, width: 10, height: 10, fontSize: 10 },
      { str: '1200', x: 80, y: 41, width: 30, height: 10, fontSize: 10 },
    ]);
    expect(rows).toEqual([
      ['D', '50mm'],
      ['n', '1200'],
    ]);

    const base: PdfPageAnnotation = {
      id: 'p1',
      pdfId: 'pdf1',
      pageNumber: 1,
      strokes: [],
      highlights: [],
      notes: [],
      updatedAt: 1,
    };
    const history = new PdfHistoryEngine(10);
    history.init(base);
    const v2 = { ...base, notes: [{ id: 'n1', x: 0, y: 0, text: 'Not 1', color: '#fff', createdAt: 2 }] };
    history.push(v2, 'Not Eklendi');
    const cp = history.createCheckpoint(v2, 'İlk Kontrol');

    expect(history.canUndo()).toBe(true);
    expect(history.undo()?.notes).toHaveLength(0);
    expect(history.redo()?.notes).toHaveLength(1);
    expect(history.restoreCheckpoint(cp.id)?.notes[0].text).toBe('Not 1');
  });
});

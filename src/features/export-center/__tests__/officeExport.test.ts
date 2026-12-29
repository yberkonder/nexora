import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildDocxFromSections,
  buildNotebookMarkdown,
  buildXlsxFromRows,
  encryptBytesAesGcm,
} from '../officeExport';

describe('officeExport & encryption', () => {
  it('generates valid OOXML DOCX archive containing Turkish text', async () => {
    const bytes = await buildDocxFromSections('CNC Teknik Not', [
      { heading: 'Kesme Hızı', paragraphs: ['İşleme sıcaklığı kontrol edilmelidir.'] },
    ]);
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file('word/document.xml')?.async('string');
    expect(xml).toContain('CNC Teknik Not');
    expect(xml).toContain('sıcaklığı');
  });

  it('generates valid OOXML XLSX archive from rows', async () => {
    const bytes = await buildXlsxFromRows('Tablo1', [
      ['Parametre', 'Değer'],
      ['Çap', '42 mm'],
    ]);
    const zip = await JSZip.loadAsync(bytes);
    const sheet = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(sheet).toContain('Parametre');
    expect(sheet).toContain('42 mm');
  });

  it('produces Markdown with transparent warnings for handwriting strokes', () => {
    const { markdown, warnings } = buildNotebookMarkdown(
      { id: 'n1', folderId: null, title: 'Defter', coverColor: '#000', isFavorite: false, pageOrder: ['p1'], createdAt: 1, updatedAt: 1 },
      [{ id: 'p1', notebookId: 'n1', title: 'Sayfa 1', template: 'ruled', width: 900, height: 1200, updatedAt: 1 }],
      new Map([['p1', [{ id: 'e1', pageId: 'p1', type: 'text', x: 0, y: 0, width: 100, height: 50, content: 'Önemli not', color: '#000', fontSize: 14, createdAt: 1, updatedAt: 1 }]]]),
      new Map([['p1', 7]])
    );
    expect(markdown).toContain('Önemli not');
    expect(warnings[0]).toContain('7 adet el yazısı');
  });

  it('encrypts payload bytes with PBKDF2 + AES-256-GCM envelope', async () => {
    const enc = await encryptBytesAesGcm(new Uint8Array([10, 20, 30, 40]), 'nexora-secret');
    const json = JSON.parse(new TextDecoder().decode(enc)) as { format: string; iv: number[]; data: number[] };
    expect(json.format).toBe('NEXORA-AES-256-GCM-V1');
    expect(json.iv).toHaveLength(12);
    expect(json.data.length).toBeGreaterThan(4);
  });
});

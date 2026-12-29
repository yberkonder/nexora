import { extractPageTextSpans, loadPdfDocument } from '../../features/pdf-center/pdfLoader';
import { makeDocKey } from '../../types/knowledge';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';
import { getDb, type SearchIndexEntry, type SearchIndexSection } from './db';

export interface AdvancedSearchQuery {
  text: string;
  docType?: 'all' | 'pdf' | 'notebook';
  source?: 'all' | 'local' | 'google-drive';
  section?: 'all' | SearchIndexSection;
  folderId?: string;
  tag?: string;
  fileNameContains?: string;
  createdAfter?: string;
  updatedAfter?: string;
}

export interface AdvancedSearchHit extends SearchIndexEntry {
  snippet: string;
}

export function buildSnippet(text: string, query: string, radius = 58): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!query.trim()) return clean.slice(0, radius * 2);
  const idx = clean.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx < 0) return clean.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(clean.length, idx + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export async function removeDocFromSearchIndex(
  docType: 'pdf' | 'notebook',
  docId: string
): Promise<void> {
  const docKey = makeDocKey(docType, docId);
  const db = await getDb();
  const tx = db.transaction('searchIndex', 'readwrite');
  const keys = await tx.store.index('byDocKey').getAllKeys(docKey);
  for (const key of keys) {
    await tx.store.delete(key);
  }
  await tx.done;
}

export async function putSearchEntriesForDoc(
  docType: 'pdf' | 'notebook',
  docId: string,
  entries: SearchIndexEntry[]
): Promise<void> {
  const docKey = makeDocKey(docType, docId);
  const db = await getDb();
  const tx = db.transaction('searchIndex', 'readwrite');
  const existingKeys = await tx.store.index('byDocKey').getAllKeys(docKey);
  for (const key of existingKeys) {
    await tx.store.delete(key);
  }
  for (const entry of entries) {
    await tx.store.put(entry);
  }
  await tx.done;
}

export async function indexOcrPageText(
  pdf: PdfRecord,
  pageNumber: number,
  ocrText: string,
  tags: string[] = []
): Promise<void> {
  if (!ocrText.trim()) return;
  const docKey = makeDocKey('pdf', pdf.id);
  const db = await getDb();
  await db.put('searchIndex', {
    id: `${docKey}::ocr::p${pageNumber}`,
    docKey,
    docType: 'pdf',
    docId: pdf.id,
    title: pdf.title,
    source: pdf.source,
    folderId: null,
    tags,
    section: 'ocr',
    pageNumber,
    text: ocrText.trim(),
    createdAt: pdf.createdAt,
    updatedAt: Date.now(),
  });
}

export async function indexNotebookDocument(nb: NotebookRecord): Promise<number> {
  const db = await getDb();
  const docKey = makeDocKey('notebook', nb.id);
  const [pages, elements, tagRec] = await Promise.all([
    db.getAllFromIndex('pages', 'byNotebookId', nb.id),
    db.getAll('pageElements'),
    db.get('docTags', docKey),
  ]);

  const tags = tagRec?.tags ?? [];
  const entries: SearchIndexEntry[] = [
    {
      id: `${docKey}::title`,
      docKey,
      docType: 'notebook',
      docId: nb.id,
      title: nb.title,
      source: 'local',
      folderId: nb.folderId,
      tags,
      section: 'title',
      pageNumber: 1,
      pageId: nb.pageOrder[0],
      text: `${nb.title} ${tagRec?.topic ?? ''} ${tags.join(' ')}`,
      createdAt: nb.createdAt,
      updatedAt: nb.updatedAt,
    },
  ];

  const orderMap = new Map(nb.pageOrder.map((id, idx) => [id, idx + 1]));
  const pageIds = new Set(pages.map((p) => p.id));

  for (const el of elements) {
    if (!pageIds.has(el.pageId)) continue;
    let body = '';
    if (el.type === 'text') body = el.content;
    else if (el.type === 'formula') body = `${el.expression} ${el.unit ?? ''} ${el.note}`;
    else if (el.type === 'table') body = el.rows.map((r) => r.join(' | ')).join(' ; ');
    if (!body.trim()) continue;

    entries.push({
      id: `${docKey}::el::${el.id}`,
      docKey,
      docType: 'notebook',
      docId: nb.id,
      title: nb.title,
      source: 'local',
      folderId: nb.folderId,
      tags,
      section: 'notebook-text',
      pageNumber: orderMap.get(el.pageId) ?? 1,
      pageId: el.pageId,
      text: body.trim(),
      createdAt: el.createdAt,
      updatedAt: el.updatedAt,
    });
  }

  await putSearchEntriesForDoc('notebook', nb.id, entries);
  return entries.length;
}

export async function indexPdfDocument(pdf: PdfRecord, maxPages = 25): Promise<number> {
  const db = await getDb();
  const docKey = makeDocKey('pdf', pdf.id);
  const [annotations, tagRec] = await Promise.all([
    db.getAllFromIndex('annotations', 'byPdfId', pdf.id),
    db.get('docTags', docKey),
  ]);

  const tags = tagRec?.tags ?? [];
  const entries: SearchIndexEntry[] = [
    {
      id: `${docKey}::title`,
      docKey,
      docType: 'pdf',
      docId: pdf.id,
      title: pdf.title,
      source: pdf.source,
      folderId: null,
      tags,
      section: 'title',
      pageNumber: 1,
      text: `${pdf.title} ${tagRec?.topic ?? ''} ${tags.join(' ')}`,
      createdAt: pdf.createdAt,
      updatedAt: pdf.updatedAt,
    },
  ];

  // Index user annotations (sticky notes + edited/added PDF text)
  for (const ann of annotations) {
    const annParts = [
      ...ann.notes.map((n) => n.text),
      ...(ann.textEdits ?? []).filter((t) => !t.deleted).map((t) => t.newText),
    ].filter((s) => s.trim().length > 0);
    if (annParts.length > 0) {
      entries.push({
        id: `${docKey}::ann::p${ann.pageNumber}`,
        docKey,
        docType: 'pdf',
        docId: pdf.id,
        title: pdf.title,
        source: pdf.source,
        folderId: null,
        tags,
        section: 'annotation',
        pageNumber: ann.pageNumber,
        text: annParts.join(' — '),
        createdAt: pdf.createdAt,
        updatedAt: ann.updatedAt,
      });
    }
  }

  // Extract native text layer for local PDFs
  if (pdf.localBlob) {
    try {
      const doc = await loadPdfDocument(pdf.localBlob);
      const limit = Math.min(doc.numPages, maxPages);
      for (let p = 1; p <= limit; p += 1) {
        const { fullText } = await extractPageTextSpans(doc, p, 1, 0);
        if (!fullText.trim()) continue;
        entries.push({
          id: `${docKey}::pdf::p${p}`,
          docKey,
          docType: 'pdf',
          docId: pdf.id,
          title: pdf.title,
          source: pdf.source,
          folderId: null,
          tags,
          section: 'pdf-text',
          pageNumber: p,
          text: fullText.trim(),
          createdAt: pdf.createdAt,
          updatedAt: pdf.updatedAt,
        });
      }
    } catch {
      // Keep title/annotation index entries even if PDF parsing fails
    }
  }

  await putSearchEntriesForDoc('pdf', pdf.id, entries);
  return entries.length;
}

export async function rebuildFullSearchIndex(
  onProgress?: (done: number, total: number, label: string) => void
): Promise<{ docsIndexed: number; entriesCount: number }> {
  const db = await getDb();
  const [notebooks, pdfs] = await Promise.all([db.getAll('notebooks'), db.getAll('pdfs')]);

  // Clear stale entries from deleted docs
  const tx = db.transaction('searchIndex', 'readwrite');
  await tx.store.clear();
  await tx.done;

  const total = notebooks.length + pdfs.length;
  let done = 0;
  let entriesCount = 0;

  for (const nb of notebooks) {
    onProgress?.(done, total, nb.title);
    entriesCount += await indexNotebookDocument(nb);
    done += 1;
  }

  for (const pdf of pdfs) {
    onProgress?.(done, total, pdf.title);
    entriesCount += await indexPdfDocument(pdf);
    done += 1;
  }

  onProgress?.(total, total, 'Tamamlandı');
  return { docsIndexed: total, entriesCount };
}

export async function querySearchIndex(query: AdvancedSearchQuery): Promise<AdvancedSearchHit[]> {
  const db = await getDb();
  const all = await db.getAll('searchIndex');
  const needle = query.text.trim().toLowerCase();
  const fileNeedle = (query.fileNameContains ?? '').trim().toLowerCase();
  const tagNeedle = (query.tag ?? '').trim().toLowerCase();
  const createdTs = query.createdAfter ? new Date(query.createdAfter).getTime() : 0;
  const updatedTs = query.updatedAfter ? new Date(query.updatedAfter).getTime() : 0;

  const hits: AdvancedSearchHit[] = [];

  for (const entry of all) {
    if (query.docType && query.docType !== 'all' && entry.docType !== query.docType) continue;
    if (query.source && query.source !== 'all' && entry.source !== query.source) continue;
    if (query.section && query.section !== 'all' && entry.section !== query.section) continue;
    if (query.folderId && entry.folderId !== query.folderId) continue;
    if (fileNeedle && !entry.title.toLowerCase().includes(fileNeedle)) continue;
    if (tagNeedle && !entry.tags.some((t) => t.toLowerCase().includes(tagNeedle))) continue;
    if (createdTs && entry.createdAt < createdTs) continue;
    if (updatedTs && entry.updatedAt < updatedTs) continue;

    if (needle) {
      const hay = `${entry.title} ${entry.text} ${entry.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(needle)) continue;
    }

    hits.push({
      ...entry,
      snippet: buildSnippet(entry.text, query.text),
    });
  }

  return hits.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 120);
}

export async function getSearchIndexStats(): Promise<{ entryCount: number; docCount: number }> {
  const db = await getDb();
  const all = await db.getAll('searchIndex');
  const docs = new Set(all.map((e) => e.docKey));
  return { entryCount: all.length, docCount: docs.size };
}

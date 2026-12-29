import {
  makeDocKey,
  type DocumentTagRecord,
  type KnowledgeGraphData,
  type KnowledgeLink,
  type SmartSearchResult,
} from '../../types/knowledge';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';
import { createId } from '../../utils/id';
import { getDb } from './db';

export async function listKnowledgeLinks(): Promise<KnowledgeLink[]> {
  const db = await getDb();
  const links = await db.getAll('knowledgeLinks');
  return links.sort((a, b) => b.createdAt - a.createdAt);
}

export async function createKnowledgeLink(
  input: Omit<KnowledgeLink, 'id' | 'createdAt'>
): Promise<KnowledgeLink> {
  const db = await getDb();
  const link: KnowledgeLink = {
    ...input,
    id: createId('lnk'),
    createdAt: Date.now(),
  };
  await db.put('knowledgeLinks', link);
  return link;
}

export async function deleteKnowledgeLink(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('knowledgeLinks', id);
}

export async function listDocumentTags(): Promise<DocumentTagRecord[]> {
  const db = await getDb();
  return db.getAll('docTags');
}

export async function upsertDocumentTags(
  docType: 'pdf' | 'notebook',
  docId: string,
  tags: string[],
  topic: string
): Promise<DocumentTagRecord> {
  const db = await getDb();
  const cleaned = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
  const record: DocumentTagRecord = {
    docKey: makeDocKey(docType, docId),
    docType,
    docId,
    tags: cleaned,
    topic: topic.trim() || 'Genel',
    updatedAt: Date.now(),
  };
  await db.put('docTags', record);
  return record;
}

/**
 * Pure builder for future-extensible Knowledge Graph visualizations.
 */
export function buildKnowledgeGraph(
  notebooks: NotebookRecord[],
  pdfs: PdfRecord[],
  links: KnowledgeLink[],
  tagRecords: DocumentTagRecord[]
): KnowledgeGraphData {
  const tagMap = new Map(tagRecords.map((r) => [r.docKey, r]));

  const nodes = [
    ...notebooks.map((nb) => {
      const docKey = makeDocKey('notebook', nb.id);
      const meta = tagMap.get(docKey);
      return {
        id: docKey,
        docKey,
        docType: 'notebook' as const,
        docId: nb.id,
        label: nb.title,
        topic: meta?.topic ?? 'Defter',
        tags: meta?.tags ?? [],
      };
    }),
    ...pdfs.map((pdf) => {
      const docKey = makeDocKey('pdf', pdf.id);
      const meta = tagMap.get(docKey);
      return {
        id: docKey,
        docKey,
        docType: 'pdf' as const,
        docId: pdf.id,
        label: pdf.title,
        topic: meta?.topic ?? 'PDF',
        tags: meta?.tags ?? [],
      };
    }),
  ];

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = links
    .map((l) => ({
      id: l.id,
      from: makeDocKey(l.sourceType, l.sourceId),
      to: makeDocKey(l.targetType, l.targetId),
      label: l.label,
    }))
    .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));

  return { nodes, edges };
}

export async function searchWorkspaceContent(
  query: string,
  filter: 'all' | 'notebook' | 'pdf' | 'content' | 'tag' = 'all'
): Promise<SmartSearchResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const db = await getDb();
  const [notebooks, pages, elements, pdfs, annotations, tags] = await Promise.all([
    db.getAll('notebooks'),
    db.getAll('pages'),
    db.getAll('pageElements'),
    db.getAll('pdfs'),
    db.getAll('annotations'),
    db.getAll('docTags'),
  ]);

  const nbMap = new Map(notebooks.map((n) => [n.id, n]));
  const pageMap = new Map(pages.map((p) => [p.id, p]));
  const pdfMap = new Map(pdfs.map((p) => [p.id, p]));
  const results: SmartSearchResult[] = [];

  // Document titles
  if (filter === 'all' || filter === 'notebook') {
    for (const nb of notebooks) {
      if (nb.title.toLowerCase().includes(q)) {
        results.push({
          id: `nb-${nb.id}`,
          docType: 'notebook',
          docId: nb.id,
          title: nb.title,
          snippet: `${nb.pageOrder.length} sayfalık defter`,
          matchKind: 'document',
          pageId: nb.pageOrder[0],
        });
      }
    }
  }

  if (filter === 'all' || filter === 'pdf') {
    for (const pdf of pdfs) {
      if (pdf.title.toLowerCase().includes(q)) {
        results.push({
          id: `pdf-${pdf.id}`,
          docType: 'pdf',
          docId: pdf.id,
          title: pdf.title,
          snippet: `${pdf.source === 'google-drive' ? 'Google Drive PDF' : 'Yerel PDF'} · ${pdf.pageCount || 1} sayfa`,
          matchKind: 'document',
          pageNumber: 1,
        });
      }
    }
  }

  // Tags & Topics
  if (filter === 'all' || filter === 'tag') {
    for (const rec of tags) {
      const hitTag = rec.tags.some((t) => t.toLowerCase().includes(q));
      const hitTopic = rec.topic.toLowerCase().includes(q);
      if (!hitTag && !hitTopic) continue;
      const title =
        rec.docType === 'notebook'
          ? nbMap.get(rec.docId)?.title ?? 'Defter'
          : pdfMap.get(rec.docId)?.title ?? 'PDF';
      results.push({
        id: `tag-${rec.docKey}`,
        docType: rec.docType,
        docId: rec.docId,
        title,
        snippet: `Konu: ${rec.topic} · Etiketler: ${rec.tags.join(', ') || '—'}`,
        matchKind: 'tag',
        pageNumber: rec.docType === 'pdf' ? 1 : undefined,
      });
    }
  }

  // Notebook Page Elements (Text, Table, Formula)
  if (filter === 'all' || filter === 'content' || filter === 'notebook') {
    for (const el of elements) {
      let text = '';
      if (el.type === 'text') text = el.content;
      else if (el.type === 'formula') text = `${el.expression} ${el.note} ${el.unit ?? ''}`;
      else if (el.type === 'table') text = el.rows.flat().join(' ');
      if (!text || !text.toLowerCase().includes(q)) continue;

      const page = pageMap.get(el.pageId);
      const nb = page ? nbMap.get(page.notebookId) : undefined;
      if (!nb) continue;
      results.push({
        id: `el-${el.id}`,
        docType: 'notebook',
        docId: nb.id,
        title: `${nb.title} — ${page?.title ?? 'Sayfa'}`,
        snippet: text.trim().slice(0, 110),
        matchKind: 'content',
        pageId: el.pageId,
      });
    }
  }

  // PDF Sticky Notes
  if (filter === 'all' || filter === 'content' || filter === 'pdf') {
    for (const ann of annotations) {
      const pdf = pdfMap.get(ann.pdfId);
      if (!pdf) continue;
      for (const note of ann.notes) {
        if (!note.text.toLowerCase().includes(q)) continue;
        results.push({
          id: `note-${note.id}`,
          docType: 'pdf',
          docId: pdf.id,
          title: `${pdf.title} · s.${ann.pageNumber}`,
          snippet: note.text.slice(0, 110),
          matchKind: 'content',
          pageNumber: ann.pageNumber,
        });
      }
    }
  }

  return results;
}

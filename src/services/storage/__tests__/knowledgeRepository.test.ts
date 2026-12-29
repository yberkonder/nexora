import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from '../db';
import {
  buildKnowledgeGraph,
  createKnowledgeLink,
  deleteKnowledgeLink,
  listDocumentTags,
  listKnowledgeLinks,
  searchWorkspaceContent,
  upsertDocumentTags,
} from '../knowledgeRepository';
import { createNotebook, deleteNotebook, savePageElements } from '../notebookRepository';

describe('knowledgeRepository (IndexedDB v3)', () => {
  beforeEach(async () => {
    await resetDbConnection();
  });

  it('links documents, saves tags, builds graph, and searches formulas/tags', async () => {
    const { notebook: nb1, firstPage: p1 } = await createNotebook({ title: 'CNC Notları' });
    const { notebook: nb2 } = await createNotebook({ title: 'Tolerans Rehberi' });

    await savePageElements(p1.id, [
      {
        id: 'el_f1',
        pageId: p1.id,
        type: 'formula',
        x: 20,
        y: 20,
        width: 280,
        height: 90,
        expression: 'Vc = (pi * D * n) / 1000',
        note: 'Karbür uç kesme hızı',
        unit: 'm/dk',
        createdAt: 1,
        updatedAt: 1,
      },
    ]);

    const link = await createKnowledgeLink({
      sourceType: 'notebook',
      sourceId: nb1.id,
      targetType: 'notebook',
      targetId: nb2.id,
      label: 'Tolerans Referansı',
    });

    await upsertDocumentTags('notebook', nb1.id, ['cnc', 'torna'], 'İmalat');

    const links = await listKnowledgeLinks();
    const tags = await listDocumentTags();
    const graph = buildKnowledgeGraph([nb1, nb2], [], links, tags);
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges.some((e) => e.id === link.id)).toBe(true);

    const formulaHits = await searchWorkspaceContent('karbür', 'content');
    expect(formulaHits.some((h) => h.docId === nb1.id)).toBe(true);

    const tagHits = await searchWorkspaceContent('torna', 'tag');
    expect(tagHits.some((h) => h.docId === nb1.id)).toBe(true);

    await deleteKnowledgeLink(link.id);
    await deleteNotebook(nb1.id);
    await deleteNotebook(nb2.id);
  });
});

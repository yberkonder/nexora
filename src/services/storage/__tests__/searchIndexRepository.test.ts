import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from '../db';
import { upsertDocumentTags } from '../knowledgeRepository';
import { createNotebook, deleteNotebook, savePageElements } from '../notebookRepository';
import {
  buildSnippet,
  getSearchIndexStats,
  indexNotebookDocument,
  querySearchIndex,
  removeDocFromSearchIndex,
} from '../searchIndexRepository';

describe('searchIndexRepository (IndexedDB v4)', () => {
  beforeEach(async () => {
    await resetDbConnection();
  });

  it('builds readable highlighted snippets around match', () => {
    const snippet = buildSnippet('Bu doküman rulman toleransları ve mil geçme standartlarını açıklar.', 'tolerans', 10);
    expect(snippet).toContain('tolerans');
  });

  it('indexes notebook content, filters by section/tag, and cleans up removed docs', async () => {
    const { notebook, firstPage } = await createNotebook({ title: 'Rulman Analizi' });
    await savePageElements(firstPage.id, [
      {
        id: 'el_s1',
        pageId: firstPage.id,
        type: 'text',
        x: 10,
        y: 10,
        width: 240,
        height: 80,
        content: 'ISO H7/g6 rulman toleransları kontrol edilmeli.',
        color: '#0F1B2D',
        fontSize: 14,
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
    await upsertDocumentTags('notebook', notebook.id, ['rulman', 'tolerans'], 'Mekanik');
    await indexNotebookDocument(notebook);

    const stats = await getSearchIndexStats();
    expect(stats.docCount).toBeGreaterThanOrEqual(1);

    const hits = await querySearchIndex({
      text: 'H7/g6',
      docType: 'notebook',
      tag: 'rulman',
      section: 'notebook-text',
    });
    expect(hits.some((h) => h.docId === notebook.id)).toBe(true);

    await removeDocFromSearchIndex('notebook', notebook.id);
    const afterRemove = await querySearchIndex({ text: 'H7/g6' });
    expect(afterRemove.some((h) => h.docId === notebook.id)).toBe(false);

    await deleteNotebook(notebook.id);
  });
});

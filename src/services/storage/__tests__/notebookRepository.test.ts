import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from '../db';
import {
  addNotebookPage,
  createFolder,
  createNotebook,
  deleteFolder,
  deleteNotebook,
  listFolders,
  listNotebookPages,
  listNotebooks,
  loadPageElements,
  savePageElements,
} from '../notebookRepository';

describe('notebookRepository (IndexedDB v2)', () => {
  beforeEach(async () => {
    await resetDbConnection();
  });

  it('manages nested folders and moves notebooks safely to root when folder deleted', async () => {
    const parent = await createFolder('Almanca', null);
    const child = await createFolder('B1 Gramer', parent.id);
    const { notebook } = await createNotebook({ title: 'Ders Notları', folderId: child.id });

    expect((await listFolders()).length).toBeGreaterThanOrEqual(2);
    await deleteFolder(parent.id);

    const remainingNotebooks = await listNotebooks();
    const found = remainingNotebooks.find((n) => n.id === notebook.id);
    expect(found).toBeDefined();
    expect(found?.folderId).toBeNull();

    await deleteNotebook(notebook.id);
  });

  it('adds pages and persists page elements per page', async () => {
    const { notebook, firstPage } = await createNotebook({ title: 'Proje', template: 'cornell' });
    const { page: p2 } = await addNotebookPage(notebook.id, 'grid', firstPage.id);

    const pages = await listNotebookPages(notebook.id);
    expect(pages.map((p) => p.id)).toEqual([firstPage.id, p2.id]);
    expect(pages[0].template).toBe('cornell');

    await savePageElements(p2.id, [
      {
        id: 'el_1',
        pageId: p2.id,
        type: 'text',
        x: 10,
        y: 20,
        width: 200,
        height: 60,
        content: 'Merhaba NEXORA',
        color: '#0F1B2D',
        fontSize: 16,
        createdAt: 1,
        updatedAt: 1,
      },
    ]);

    const loaded = await loadPageElements(p2.id);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].type === 'text' ? loaded[0].content : '').toBe('Merhaba NEXORA');

    await deleteNotebook(notebook.id);
  });
});

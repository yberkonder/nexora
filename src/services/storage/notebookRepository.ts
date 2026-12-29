import {
  DEFAULT_NOTEBOOK_ID,
  DEFAULT_PAGE_HEIGHT,
  DEFAULT_PAGE_ID,
  DEFAULT_PAGE_WIDTH,
  type NotebookFolder,
  type NotebookPageMeta,
  type NotebookRecord,
  type PageElement,
  type PageTemplate,
} from '../../types/notebook';
import { createId } from '../../utils/id';
import { getDb } from './db';
import { clearPageStrokes, loadPageStrokes, savePageStrokes } from './strokeRepository';

/**
 * Ensures at least one default notebook + page exists, bound to DEFAULT_PAGE_ID
 * so Phase 1–2 prototype strokes remain preserved seamlessly.
 */
export async function ensureDefaultNotebook(
  defaultTemplate: PageTemplate = 'ruled'
): Promise<{ notebook: NotebookRecord; pages: NotebookPageMeta[] }> {
  const db = await getDb();
  let notebook = await db.get('notebooks', DEFAULT_NOTEBOOK_ID);
  const now = Date.now();

  if (!notebook) {
    const existing = await db.getAll('notebooks');
    if (existing.length > 0) {
      const first = existing.sort((a, b) => b.updatedAt - a.updatedAt)[0];
      const pages = await listNotebookPages(first.id);
      return { notebook: first, pages };
    }

    notebook = {
      id: DEFAULT_NOTEBOOK_ID,
      folderId: null,
      title: 'NEXORA Defterim',
      coverColor: '#0F1B2D',
      isFavorite: false,
      pageOrder: [DEFAULT_PAGE_ID],
      createdAt: now,
      updatedAt: now,
    };
    await db.put('notebooks', notebook);
  }

  let pages = await listNotebookPages(notebook.id);
  if (pages.length === 0) {
    const defaultPage: NotebookPageMeta = {
      id: notebook.pageOrder[0] || DEFAULT_PAGE_ID,
      notebookId: notebook.id,
      title: 'Sayfa 1',
      template: defaultTemplate,
      width: DEFAULT_PAGE_WIDTH,
      height: DEFAULT_PAGE_HEIGHT,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('pages', defaultPage);
    if (!notebook.pageOrder.includes(defaultPage.id)) {
      notebook = { ...notebook, pageOrder: [defaultPage.id], updatedAt: now };
      await db.put('notebooks', notebook);
    }
    pages = [defaultPage];
  }

  return { notebook, pages };
}

/* ---------- Folders ---------- */
export async function listFolders(): Promise<NotebookFolder[]> {
  const db = await getDb();
  const list = await db.getAll('folders');
  return list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export async function createFolder(name: string, parentId: string | null): Promise<NotebookFolder> {
  const db = await getDb();
  const now = Date.now();
  const folder: NotebookFolder = {
    id: createId('fld'),
    name: name.trim() || 'Yeni Klasör',
    parentId,
    createdAt: now,
    updatedAt: now,
  };
  await db.put('folders', folder);
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<NotebookFolder | null> {
  const db = await getDb();
  const existing = await db.get('folders', id);
  if (!existing) return null;
  const updated: NotebookFolder = { ...existing, name: name.trim() || existing.name, updatedAt: Date.now() };
  await db.put('folders', updated);
  return updated;
}

export async function deleteFolder(id: string): Promise<void> {
  const db = await getDb();
  const allFolders = await db.getAll('folders');
  const toDelete = new Set<string>([id]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const f of allFolders) {
      if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
        toDelete.add(f.id);
        expanded = true;
      }
    }
  }

  // Move notebooks in deleted folders to root (never silently delete user notebooks)
  const allNotebooks = await db.getAll('notebooks');
  const tx = db.transaction(['folders', 'notebooks'], 'readwrite');
  for (const nb of allNotebooks) {
    if (nb.folderId && toDelete.has(nb.folderId)) {
      await tx.objectStore('notebooks').put({ ...nb, folderId: null, updatedAt: Date.now() });
    }
  }
  for (const fid of toDelete) {
    await tx.objectStore('folders').delete(fid);
  }
  await tx.done;
}

/* ---------- Notebooks ---------- */
export async function listNotebooks(): Promise<NotebookRecord[]> {
  const db = await getDb();
  const list = await db.getAll('notebooks');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getNotebook(id: string): Promise<NotebookRecord | undefined> {
  const db = await getDb();
  return db.get('notebooks', id);
}

export async function createNotebook(options: {
  title: string;
  folderId?: string | null;
  coverColor?: string;
  template?: PageTemplate;
}): Promise<{ notebook: NotebookRecord; firstPage: NotebookPageMeta }> {
  const db = await getDb();
  const now = Date.now();
  const notebookId = createId('nb');
  const pageId = createId('pg');

  const notebook: NotebookRecord = {
    id: notebookId,
    folderId: options.folderId ?? null,
    title: options.title.trim() || 'Adsız Defter',
    coverColor: options.coverColor || '#0F1B2D',
    isFavorite: false,
    pageOrder: [pageId],
    createdAt: now,
    updatedAt: now,
  };

  const firstPage: NotebookPageMeta = {
    id: pageId,
    notebookId,
    title: 'Sayfa 1',
    template: options.template ?? 'ruled',
    width: DEFAULT_PAGE_WIDTH,
    height: DEFAULT_PAGE_HEIGHT,
    createdAt: now,
    updatedAt: now,
  };

  const tx = db.transaction(['notebooks', 'pages'], 'readwrite');
  await tx.objectStore('notebooks').put(notebook);
  await tx.objectStore('pages').put(firstPage);
  await tx.done;

  return { notebook, firstPage };
}

export async function updateNotebook(notebook: NotebookRecord): Promise<NotebookRecord> {
  const db = await getDb();
  const updated: NotebookRecord = { ...notebook, updatedAt: Date.now() };
  await db.put('notebooks', updated);
  return updated;
}

export async function duplicateNotebook(notebookId: string): Promise<NotebookRecord | null> {
  const db = await getDb();
  const source = await db.get('notebooks', notebookId);
  if (!source) return null;

  const sourcePages = await listNotebookPages(notebookId);
  const now = Date.now();
  const newNotebookId = createId('nb');
  const newPageOrder: string[] = [];

  for (let i = 0; i < sourcePages.length; i += 1) {
    const sp = sourcePages[i];
    const newPageId = createId('pg');
    newPageOrder.push(newPageId);
    const clonedPage: NotebookPageMeta = {
      ...sp,
      id: newPageId,
      notebookId: newNotebookId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('pages', clonedPage);

    const strokes = await loadPageStrokes(sp.id);
    if (strokes.length > 0) {
      await savePageStrokes(
        newPageId,
        strokes.map((s) => ({ ...s, id: createId('str'), pageId: newPageId }))
      );
    }

    const elements = await loadPageElements(sp.id);
    if (elements.length > 0) {
      await savePageElements(
        newPageId,
        elements.map((el) => ({ ...el, id: createId('el'), pageId: newPageId }))
      );
    }
  }

  const copy: NotebookRecord = {
    ...source,
    id: newNotebookId,
    title: `${source.title} (Kopya)`,
    isFavorite: false,
    pageOrder: newPageOrder,
    createdAt: now,
    updatedAt: now,
  };
  await db.put('notebooks', copy);
  return copy;
}

export async function deleteNotebook(notebookId: string): Promise<void> {
  const db = await getDb();
  const pages = await listNotebookPages(notebookId);
  for (const page of pages) {
    await clearPageStrokes(page.id);
    await clearPageElements(page.id);
    await db.delete('pages', page.id);
  }
  await db.delete('notebooks', notebookId);
}

/* ---------- Pages ---------- */
export async function listNotebookPages(notebookId: string): Promise<NotebookPageMeta[]> {
  const db = await getDb();
  const notebook = await db.get('notebooks', notebookId);
  const pages = await db.getAllFromIndex('pages', 'byNotebookId', notebookId);
  if (!notebook || notebook.pageOrder.length === 0) {
    return pages.sort((a, b) => (a.createdAt ?? a.updatedAt) - (b.createdAt ?? b.updatedAt));
  }
  const orderMap = new Map(notebook.pageOrder.map((id, idx) => [id, idx]));
  return pages.sort((a, b) => {
    const idxA = orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const idxB = orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    return idxA - idxB;
  });
}

export async function addNotebookPage(
  notebookId: string,
  template: PageTemplate = 'ruled',
  insertAfterPageId?: string
): Promise<{ page: NotebookPageMeta; pageOrder: string[] }> {
  const db = await getDb();
  const notebook = await db.get('notebooks', notebookId);
  if (!notebook) {
    throw new Error('Defter bulunamadı.');
  }

  const now = Date.now();
  const page: NotebookPageMeta = {
    id: createId('pg'),
    notebookId,
    title: `Sayfa ${notebook.pageOrder.length + 1}`,
    template,
    width: DEFAULT_PAGE_WIDTH,
    height: DEFAULT_PAGE_HEIGHT,
    createdAt: now,
    updatedAt: now,
  };

  const nextOrder = [...notebook.pageOrder];
  const afterIdx = insertAfterPageId ? nextOrder.indexOf(insertAfterPageId) : -1;
  if (afterIdx >= 0) {
    nextOrder.splice(afterIdx + 1, 0, page.id);
  } else {
    nextOrder.push(page.id);
  }

  const tx = db.transaction(['notebooks', 'pages'], 'readwrite');
  await tx.objectStore('pages').put(page);
  await tx.objectStore('notebooks').put({ ...notebook, pageOrder: nextOrder, updatedAt: now });
  await tx.done;

  return { page, pageOrder: nextOrder };
}

export async function duplicateNotebookPage(
  notebookId: string,
  sourcePageId: string
): Promise<{ page: NotebookPageMeta; pageOrder: string[] }> {
  const db = await getDb();
  const source = await db.get('pages', sourcePageId);
  if (!source) {
    throw new Error('Kopyalanacak sayfa bulunamadı.');
  }

  const { page, pageOrder } = await addNotebookPage(notebookId, source.template, sourcePageId);
  const updatedPage: NotebookPageMeta = {
    ...page,
    title: `${source.title} (Kopya)`,
    width: source.width,
    height: source.height,
  };
  await db.put('pages', updatedPage);

  const strokes = await loadPageStrokes(sourcePageId);
  if (strokes.length > 0) {
    await savePageStrokes(
      updatedPage.id,
      strokes.map((s) => ({ ...s, id: createId('str'), pageId: updatedPage.id }))
    );
  }

  const elements = await loadPageElements(sourcePageId);
  if (elements.length > 0) {
    await savePageElements(
      updatedPage.id,
      elements.map((el) => ({ ...el, id: createId('el'), pageId: updatedPage.id }))
    );
  }

  return { page: updatedPage, pageOrder };
}

export async function deleteNotebookPage(
  notebookId: string,
  pageId: string
): Promise<string[]> {
  const db = await getDb();
  const notebook = await db.get('notebooks', notebookId);
  if (!notebook) return [];
  const nextOrder = notebook.pageOrder.filter((id) => id !== pageId);

  await clearPageStrokes(pageId);
  await clearPageElements(pageId);

  const tx = db.transaction(['notebooks', 'pages'], 'readwrite');
  await tx.objectStore('pages').delete(pageId);
  await tx.objectStore('notebooks').put({ ...notebook, pageOrder: nextOrder, updatedAt: Date.now() });
  await tx.done;

  return nextOrder;
}

export async function updatePageMeta(page: NotebookPageMeta): Promise<NotebookPageMeta> {
  const db = await getDb();
  const updated = { ...page, updatedAt: Date.now() };
  await db.put('pages', updated);
  return updated;
}

export async function reorderNotebookPages(
  notebookId: string,
  pageOrder: string[]
): Promise<void> {
  const db = await getDb();
  const notebook = await db.get('notebooks', notebookId);
  if (!notebook) return;
  await db.put('notebooks', { ...notebook, pageOrder, updatedAt: Date.now() });
}

/* ---------- Page Elements (Text, Image, Shape) ---------- */
export async function loadPageElements(pageId: string): Promise<PageElement[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('pageElements', 'byPageId', pageId);
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function savePageElements(pageId: string, elements: PageElement[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('pageElements', 'readwrite');
  const index = tx.store.index('byPageId');
  const existingKeys = await index.getAllKeys(pageId);
  for (const key of existingKeys) {
    await tx.store.delete(key);
  }
  for (const el of elements) {
    await tx.store.put(el.pageId === pageId ? el : { ...el, pageId });
  }
  await tx.done;
}

export async function clearPageElements(pageId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('pageElements', 'readwrite');
  const index = tx.store.index('byPageId');
  const keys = await index.getAllKeys(pageId);
  for (const key of keys) {
    await tx.store.delete(key);
  }
  await tx.done;
}

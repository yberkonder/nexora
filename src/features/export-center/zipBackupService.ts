import { getDb } from '../../services/storage/db';
import { loadUserSettings, saveUserSettings } from '../../services/storage/settingsRepository';
import type { WorkspacePreset } from '../../types/workspace';

export interface NexoraZipManifest {
  app: 'NEXORA';
  version: 1;
  kind: 'full-backup' | 'workspace-bundle';
  exportedAt: string;
  counts: {
    folders: number;
    notebooks: number;
    pages: number;
    strokes: number;
    pageElements: number;
    annotations: number;
    dictionary: number;
    workspaces: number;
    knowledgeLinks: number;
    docTags: number;
  };
}

export async function exportFullWorkspaceZip(): Promise<{ bytes: Uint8Array; manifest: NexoraZipManifest }> {
  const { default: JSZip } = await import('jszip');
  const db = await getDb();
  const [
    folders,
    notebooks,
    pages,
    strokes,
    pageElements,
    annotations,
    dictionary,
    workspaces,
    knowledgeLinks,
    docTags,
    settings,
  ] = await Promise.all([
    db.getAll('folders'),
    db.getAll('notebooks'),
    db.getAll('pages'),
    db.getAll('strokes'),
    db.getAll('pageElements'),
    db.getAll('annotations'),
    db.getAll('dictionary'),
    db.getAll('workspaces'),
    db.getAll('knowledgeLinks'),
    db.getAll('docTags'),
    loadUserSettings(),
  ]);

  const manifest: NexoraZipManifest = {
    app: 'NEXORA',
    version: 1,
    kind: 'full-backup',
    exportedAt: new Date().toISOString(),
    counts: {
      folders: folders.length,
      notebooks: notebooks.length,
      pages: pages.length,
      strokes: strokes.length,
      pageElements: pageElements.length,
      annotations: annotations.length,
      dictionary: dictionary.length,
      workspaces: workspaces.length,
      knowledgeLinks: knowledgeLinks.length,
      docTags: docTags.length,
    },
  };

  const zip = new JSZip();
  zip.file('nexora-manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('data/folders.json', JSON.stringify(folders));
  zip.file('data/notebooks.json', JSON.stringify(notebooks));
  zip.file('data/pages.json', JSON.stringify(pages));
  zip.file('data/strokes.json', JSON.stringify(strokes));
  zip.file('data/pageElements.json', JSON.stringify(pageElements));
  zip.file('data/annotations.json', JSON.stringify(annotations));
  zip.file('data/dictionary.json', JSON.stringify(dictionary));
  zip.file('data/workspaces.json', JSON.stringify(workspaces));
  zip.file('data/knowledgeLinks.json', JSON.stringify(knowledgeLinks));
  zip.file('data/docTags.json', JSON.stringify(docTags));
  zip.file('data/settings.json', JSON.stringify(settings));

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return { bytes, manifest };
}

export async function exportWorkspacePresetZip(preset: WorkspacePreset): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const db = await getDb();
  const nbIds = new Set(preset.tabs.filter((t) => t.docType === 'notebook').map((t) => t.docId));
  const pdfIds = new Set(preset.tabs.filter((t) => t.docType === 'pdf').map((t) => t.docId));

  const [notebooks, pages, strokes, pageElements, pdfs, annotations, knowledgeLinks] =
    await Promise.all([
      db.getAll('notebooks'),
      db.getAll('pages'),
      db.getAll('strokes'),
      db.getAll('pageElements'),
      db.getAll('pdfs'),
      db.getAll('annotations'),
      db.getAll('knowledgeLinks'),
    ]);

  const includedNotebooks = notebooks.filter((n) => nbIds.has(n.id));
  const includedPages = pages.filter((p) => nbIds.has(p.notebookId));
  const pageIds = new Set(includedPages.map((p) => p.id));

  const zip = new JSZip();
  zip.file(
    'nexora-manifest.json',
    JSON.stringify(
      {
        app: 'NEXORA',
        version: 1,
        kind: 'workspace-bundle',
        workspaceName: preset.name,
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  zip.file('data/preset.json', JSON.stringify(preset, null, 2));
  zip.file('data/notebooks.json', JSON.stringify(includedNotebooks));
  zip.file('data/pages.json', JSON.stringify(includedPages));
  zip.file('data/strokes.json', JSON.stringify(strokes.filter((s) => pageIds.has(s.pageId))));
  zip.file('data/pageElements.json', JSON.stringify(pageElements.filter((e) => pageIds.has(e.pageId))));
  zip.file('data/annotations.json', JSON.stringify(annotations.filter((a) => pdfIds.has(a.pdfId))));
  zip.file(
    'data/knowledgeLinks.json',
    JSON.stringify(
      knowledgeLinks.filter(
        (l) => nbIds.has(l.sourceId) || pdfIds.has(l.sourceId) || nbIds.has(l.targetId) || pdfIds.has(l.targetId)
      )
    )
  );

  for (const pdf of pdfs) {
    if (pdfIds.has(pdf.id) && pdf.localBlob) {
      zip.file(`pdfs/${pdf.title}`, pdf.localBlob);
    }
  }

  return zip.generateAsync({ type: 'uint8array' });
}

export async function validateAndRestoreZipBackup(
  zipBuffer: ArrayBuffer
): Promise<{ restoredItems: number; summary: string }> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipBuffer);
  const manifestFile = zip.file('nexora-manifest.json');
  if (!manifestFile) {
    throw new Error('Geçersiz yedek paketi: nexora-manifest.json bulunamadı.');
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as Partial<NexoraZipManifest>;
  if (manifest.app !== 'NEXORA') {
    throw new Error('Bu ZIP dosyası geçerli bir NEXORA yedeği değil.');
  }

  const db = await getDb();
  let restoredItems = 0;

  const restoreStore = async <T extends object>(
    path: string,
    storeName:
      | 'folders'
      | 'notebooks'
      | 'pages'
      | 'strokes'
      | 'pageElements'
      | 'annotations'
      | 'dictionary'
      | 'workspaces'
      | 'knowledgeLinks'
      | 'docTags'
  ) => {
    const file = zip.file(path);
    if (!file) return;
    const records = JSON.parse(await file.async('string')) as T[];
    if (!Array.isArray(records) || records.length === 0) return;
    const tx = db.transaction(storeName, 'readwrite');
    for (const r of records) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await tx.store.put(r as any);
      restoredItems += 1;
    }
    await tx.done;
  };

  await restoreStore('data/folders.json', 'folders');
  await restoreStore('data/notebooks.json', 'notebooks');
  await restoreStore('data/pages.json', 'pages');
  await restoreStore('data/strokes.json', 'strokes');
  await restoreStore('data/pageElements.json', 'pageElements');
  await restoreStore('data/annotations.json', 'annotations');
  await restoreStore('data/dictionary.json', 'dictionary');
  await restoreStore('data/workspaces.json', 'workspaces');
  await restoreStore('data/knowledgeLinks.json', 'knowledgeLinks');
  await restoreStore('data/docTags.json', 'docTags');

  const settingsFile = zip.file('data/settings.json');
  if (settingsFile) {
    const parsedSettings = JSON.parse(await settingsFile.async('string'));
    await saveUserSettings(parsedSettings);
  }

  return {
    restoredItems,
    summary: `Doğrulama başarılı: ${restoredItems} kayıt IndexedDB'ye geri yüklendi.`,
  };
}

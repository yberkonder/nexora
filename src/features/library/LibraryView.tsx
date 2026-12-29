import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Folder,
  FolderPlus,
  NotebookPen,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  createFolder,
  createNotebook,
  deleteFolder,
  deleteNotebook,
  duplicateNotebook,
  ensureDefaultNotebook,
  listFolders,
  listNotebookPages,
  listNotebooks,
  updateNotebook,
} from '../../services/storage/notebookRepository';
import { useAppStore } from '../../stores/useAppStore';
import { useNotebookStore } from '../../stores/useNotebookStore';
import {
  NOTEBOOK_COVER_COLORS,
  PAGE_TEMPLATE_META,
  type NotebookFolder,
  type NotebookRecord,
  type PageTemplate,
} from '../../types/notebook';

export function LibraryView() {
  const [folders, setFolders] = useState<NotebookFolder[]>([]);
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState<string>(NOTEBOOK_COVER_COLORS[0].value);
  const [newTemplate, setNewTemplate] = useState<PageTemplate>('ruled');
  const [newFolderName, setNewFolderName] = useState('');
  const [showCreateNb, setShowCreateNb] = useState(false);

  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);
  const setActiveNotebook = useNotebookStore((s) => s.setActiveNotebook);

  const refresh = useCallback(async () => {
    await ensureDefaultNotebook();
    const [f, n] = await Promise.all([listFolders(), listNotebooks()]);
    setFolders(f);
    setNotebooks(n);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleCreateNotebook = async () => {
    const title = newTitle.trim() || 'Yeni Defter';
    const { notebook, firstPage } = await createNotebook({
      title,
      folderId: activeFolderId,
      coverColor: newColor,
      template: newTemplate,
    });
    setNewTitle('');
    setShowCreateNb(false);
    await refresh();
    setActiveNotebook(notebook.id, firstPage.id);
    setPageTemplate(firstPage.template);
    setActiveSection('notes');
  };

  const handleOpenNotebook = async (nb: NotebookRecord) => {
    const pages = await listNotebookPages(nb.id);
    const first = pages[0];
    setActiveNotebook(nb.id, first?.id);
    if (first) setPageTemplate(first.template);
    setActiveSection('notes');
  };

  const handleToggleFavorite = async (nb: NotebookRecord) => {
    await updateNotebook({ ...nb, isFavorite: !nb.isFavorite });
    await refresh();
  };

  const handleRenameNotebook = async (nb: NotebookRecord) => {
    const next = window.prompt('Yeni defter adı:', nb.title);
    if (!next || !next.trim()) return;
    await updateNotebook({ ...nb, title: next.trim() });
    await refresh();
  };

  const handleDuplicate = async (nb: NotebookRecord) => {
    await duplicateNotebook(nb.id);
    await refresh();
  };

  const handleDeleteNb = async (nb: NotebookRecord) => {
    if (!window.confirm(`"${nb.title}" defteri ve tüm sayfaları silinsin mi?`)) return;
    await deleteNotebook(nb.id);
    await refresh();
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName.trim(), activeFolderId);
    setNewFolderName('');
    await refresh();
  };

  const handleDeleteFolder = async (folder: NotebookFolder) => {
    if (!window.confirm(`"${folder.name}" klasörü silinsin mi? (İçindeki defterler kök dizine taşınır.)`)) return;
    await deleteFolder(folder.id);
    if (activeFolderId === folder.id) setActiveFolderId(folder.parentId);
    await refresh();
  };

  const childFolders = folders.filter((f) => f.parentId === activeFolderId);
  const currentFolder = folders.find((f) => f.id === activeFolderId) ?? null;

  const filteredNotebooks = notebooks.filter((nb) => {
    if (favoritesOnly && !nb.isFavorite) return false;
    if (!favoritesOnly && search.trim() === '' && nb.folderId !== activeFolderId) return false;
    if (search.trim()) {
      return nb.title.toLowerCase().includes(search.trim().toLowerCase());
    }
    return true;
  });

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 960 }}>
        {/* Header & Actions */}
        <section className="nx-card nx-settings-section">
          <div className="nx-settings-row">
            <div>
              <h1 className="nx-placeholder-title" style={{ fontSize: 18 }}>
                Library — Defter & Klasör Merkezi
              </h1>
              <div className="nx-settings-hint">
                {currentFolder ? `Klasör: ${currentFolder.name}` : 'Kök Dizin'} · {notebooks.length} defter · {folders.length} klasör
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`nx-btn ${favoritesOnly ? 'nx-btn-primary' : 'nx-btn-secondary'}`}
                onClick={() => setFavoritesOnly((v) => !v)}
              >
                <Star size={15} />
                <span>Favoriler</span>
              </button>
              <button
                type="button"
                className="nx-btn nx-btn-primary"
                onClick={() => setShowCreateNb((v) => !v)}
              >
                <Plus size={15} />
                <span>Yeni Defter</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--nx-text-muted)' }} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Defter ara..."
                style={{
                  width: '100%',
                  height: 36,
                  paddingLeft: 32,
                  paddingRight: 10,
                  borderRadius: 10,
                  border: '1px solid var(--nx-border-strong)',
                  background: 'var(--nx-bg-surface)',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 6, flex: '1 1 220px' }}>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Alt klasör adı..."
                style={{
                  flex: 1,
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 10,
                  border: '1px solid var(--nx-border-strong)',
                  background: 'var(--nx-bg-surface)',
                }}
              />
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => void handleCreateFolder()}>
                <FolderPlus size={15} />
                <span>Klasör Ekle</span>
              </button>
            </div>
          </div>

          {showCreateNb && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--nx-bg-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                alignItems: 'center',
              }}
            >
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Defter başlığı..."
                style={{
                  flex: '1 1 180px',
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid var(--nx-border-strong)',
                  background: 'var(--nx-bg-surface)',
                }}
              />
              <select
                value={newTemplate}
                onChange={(e) => setNewTemplate(e.target.value as PageTemplate)}
                className="nx-mode-pill"
              >
                {PAGE_TEMPLATE_META.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 4 }}>
                {NOTEBOOK_COVER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`nx-swatch ${newColor === c.value ? 'is-active' : ''}`}
                    onClick={() => setNewColor(c.value)}
                    title={c.label}
                  >
                    <span className="nx-swatch-inner" style={{ background: c.value }} />
                  </button>
                ))}
              </div>
              <button type="button" className="nx-btn nx-btn-primary" onClick={() => void handleCreateNotebook()}>
                Oluştur ve Aç
              </button>
            </div>
          )}
        </section>

        {/* Folder Navigation */}
        {(activeFolderId !== null || childFolders.length > 0) && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {activeFolderId !== null && (
              <button
                type="button"
                className="nx-btn nx-btn-secondary"
                onClick={() => setActiveFolderId(currentFolder?.parentId ?? null)}
              >
                ← Üst Klasör
              </button>
            )}
            {childFolders.map((folder) => (
              <div
                key={folder.id}
                className="nx-card"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px' }}
              >
                <button
                  type="button"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500 }}
                  onClick={() => setActiveFolderId(folder.id)}
                >
                  <Folder size={15} color="var(--nx-accent)" />
                  <span>{folder.name}</span>
                </button>
                <button
                  type="button"
                  className="nx-icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => void handleDeleteFolder(folder)}
                  title="Klasörü sil"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Notebook Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 14,
          }}
        >
          {filteredNotebooks.map((nb) => (
            <div
              key={nb.id}
              className="nx-card"
              style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
            >
              <button
                type="button"
                onClick={() => void handleOpenNotebook(nb)}
                style={{
                  height: 112,
                  background: nb.coverColor,
                  color: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: 14,
                  textAlign: 'left',
                  width: '100%',
                }}
              >
                <NotebookPen size={22} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{nb.title}</div>
                  <div style={{ fontSize: 11, opacity: 0.8 }}>{nb.pageOrder.length} sayfa</div>
                </div>
              </button>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 8px',
                }}
              >
                <button
                  type="button"
                  className="nx-icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => void handleToggleFavorite(nb)}
                  title="Favori"
                >
                  <Star size={15} fill={nb.isFavorite ? '#FACC15' : 'none'} color={nb.isFavorite ? '#D97706' : undefined} />
                </button>
                <div style={{ display: 'flex', gap: 2 }}>
                  <button
                    type="button"
                    className="nx-tool-btn"
                    style={{ height: 28, fontSize: 11, padding: '0 6px' }}
                    onClick={() => void handleRenameNotebook(nb)}
                  >
                    Adlandır
                  </button>
                  <button
                    type="button"
                    className="nx-icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={() => void handleDuplicate(nb)}
                    title="Çoğalt"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    type="button"
                    className="nx-icon-btn"
                    style={{ width: 28, height: 28, color: 'var(--nx-danger)' }}
                    onClick={() => void handleDeleteNb(nb)}
                    title="Sil"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {filteredNotebooks.length === 0 && (
          <div className="nx-card" style={{ padding: 28, textAlign: 'center', color: 'var(--nx-text-muted)' }}>
            Bu görünümde henüz defter yok. “Yeni Defter” düğmesiyle hemen oluşturabilirsiniz.
          </div>
        )}
      </div>
    </div>
  );
}

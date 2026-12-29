import { useCallback, useEffect, useState } from 'react';
import {
  Link2,
  Network,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  buildKnowledgeGraph,
  createKnowledgeLink,
  deleteKnowledgeLink,
  listDocumentTags,
  listKnowledgeLinks,
  searchWorkspaceContent,
  upsertDocumentTags,
} from '../../services/storage/knowledgeRepository';
import { listNotebooks } from '../../services/storage/notebookRepository';
import { listPdfs } from '../../services/storage/pdfRepository';
import { useAppStore } from '../../stores/useAppStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import {
  makeDocKey,
  type DocumentTagRecord,
  type KnowledgeLink,
  type SmartSearchResult,
} from '../../types/knowledge';
import type { NotebookRecord } from '../../types/notebook';
import type { PdfRecord } from '../../types/pdf';

export function KnowledgeHubView() {
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [pdfs, setPdfs] = useState<PdfRecord[]>([]);
  const [links, setLinks] = useState<KnowledgeLink[]>([]);
  const [tagRecords, setTagRecords] = useState<DocumentTagRecord[]>([]);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'notebook' | 'pdf' | 'content' | 'tag'>('all');
  const [results, setResults] = useState<SmartSearchResult[]>([]);

  const [sourceKey, setSourceKey] = useState('');
  const [targetKey, setTargetKey] = useState('');
  const [linkLabel, setLinkLabel] = useState('');

  const [tagDocKey, setTagDocKey] = useState('');
  const [tagTopic, setTagTopic] = useState('');
  const [tagInput, setTagInput] = useState('');

  const openDocumentInPane = useWorkspaceStore((s) => s.openDocumentInPane);
  const setLayout = useWorkspaceStore((s) => s.setLayout);
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  const refresh = useCallback(async () => {
    const [nbs, pdfList, lnk, tgs] = await Promise.all([
      listNotebooks(),
      listPdfs(),
      listKnowledgeLinks(),
      listDocumentTags(),
    ]);
    setNotebooks(nbs);
    setPdfs(pdfList);
    setLinks(lnk);
    setTagRecords(tgs);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    let active = true;
    searchWorkspaceContent(query, filter).then((res) => {
      if (active) setResults(res);
    });
    return () => {
      active = false;
    };
  }, [query, filter]);

  const allDocs = [
    ...notebooks.map((n) => ({ docType: 'notebook' as const, docId: n.id, title: n.title, key: makeDocKey('notebook', n.id) })),
    ...pdfs.map((p) => ({ docType: 'pdf' as const, docId: p.id, title: p.title, key: makeDocKey('pdf', p.id) })),
  ];

  const handleCreateLink = async () => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const src = allDocs.find((d) => d.key === sourceKey);
    const tgt = allDocs.find((d) => d.key === targetKey);
    if (!src || !tgt) return;

    await createKnowledgeLink({
      sourceType: src.docType,
      sourceId: src.docId,
      targetType: tgt.docType,
      targetId: tgt.docId,
      label: linkLabel.trim() || 'İlişkili Belge',
    });
    setLinkLabel('');
    await refresh();
  };

  const handleSaveTags = async () => {
    const doc = allDocs.find((d) => d.key === tagDocKey);
    if (!doc) return;
    const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean);
    await upsertDocumentTags(doc.docType, doc.docId, tags, tagTopic);
    setTagInput('');
    await refresh();
  };

  const openPairInWorkspace = (link: KnowledgeLink) => {
    const src = allDocs.find((d) => d.docType === link.sourceType && d.docId === link.sourceId);
    const tgt = allDocs.find((d) => d.docType === link.targetType && d.docId === link.targetId);
    setLayout('split');
    if (src) {
      openDocumentInPane(0, { docType: src.docType, docId: src.docId, title: src.title, pageNumber: link.sourcePage ?? 1 });
    }
    if (tgt) {
      openDocumentInPane(1, { docType: tgt.docType, docId: tgt.docId, title: tgt.title, pageNumber: link.targetPage ?? 1 });
    }
    setActiveSection('workspace');
  };

  const graph = buildKnowledgeGraph(notebooks, pdfs, links, tagRecords);

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container" style={{ maxWidth: 980 }}>
        {/* Centralized Smart Search */}
        <section className="nx-card nx-settings-section">
          <h1 className="nx-placeholder-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Network size={19} color="var(--nx-accent)" />
            <span>Knowledge Hub & Smart Search</span>
          </h1>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--nx-text-muted)' }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="PDF, defter, tablo, formül, not veya etiket ara..."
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
            <div className="nx-segmented">
              {([
                ['all', 'Tümü'],
                ['notebook', 'Defter'],
                ['pdf', 'PDF'],
                ['content', 'İçerik'],
                ['tag', 'Etiket'],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" className={filter === id ? 'is-active' : ''} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {results.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {results.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="nx-card"
                  onClick={() => {
                    openDocumentInPane(0, {
                      docType: r.docType,
                      docId: r.docId,
                      title: r.title,
                      pageNumber: r.pageNumber ?? 1,
                      pageId: r.pageId,
                    });
                    setActiveSection('workspace');
                  }}
                  style={{ padding: '10px 12px', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{r.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--nx-text-muted)' }}>{r.snippet}</div>
                  </div>
                  <span className="nx-badge nx-badge-accent">{r.matchKind}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Link Documents Together */}
        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Link2 size={16} color="var(--nx-accent)" />
            <span>Belge & Not Bağlantıları</span>
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={sourceKey} onChange={(e) => setSourceKey(e.target.value)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="">Kaynak belge seç...</option>
              {allDocs.map((d) => (
                <option key={d.key} value={d.key}>[{d.docType.toUpperCase()}] {d.title}</option>
              ))}
            </select>
            <select value={targetKey} onChange={(e) => setTargetKey(e.target.value)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="">Hedef belge seç...</option>
              {allDocs.map((d) => (
                <option key={d.key} value={d.key}>[{d.docType.toUpperCase()}] {d.title}</option>
              ))}
            </select>
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Bağlantı açıklaması (ör. Teknik Resim)"
              className="nx-mode-pill"
              style={{ height: 34, fontWeight: 400, minWidth: 190 }}
            />
            <button type="button" className="nx-btn nx-btn-primary" style={{ height: 34 }} onClick={() => void handleCreateLink()}>
              Bağla
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {links.map((l) => {
              const srcTitle = allDocs.find((d) => d.docType === l.sourceType && d.docId === l.sourceId)?.title ?? l.sourceId;
              const tgtTitle = allDocs.find((d) => d.docType === l.targetType && d.docId === l.targetId)?.title ?? l.targetId;
              return (
                <div key={l.id} className="nx-cap-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13 }}>
                    <strong>{srcTitle}</strong> ↔ <strong>{tgtTitle}</strong>{' '}
                    <span className="nx-badge nx-badge-accent">{l.label}</span>
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="nx-btn nx-btn-secondary" style={{ height: 26, fontSize: 11.5 }} onClick={() => openPairInWorkspace(l)}>
                      Yan Yana Aç
                    </button>
                    <button
                      type="button"
                      className="nx-icon-btn"
                      style={{ width: 26, height: 26, color: 'var(--nx-danger)' }}
                      onClick={() => void deleteKnowledgeLink(l.id).then(refresh)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
            {links.length === 0 && (
              <div style={{ fontSize: 12.5, color: 'var(--nx-text-muted)' }}>
                Henüz belge bağlantısı yok. Örneğin bir CNC PDF’i ile ilgili mühendislik defterinizi bağlayabilirsiniz.
              </div>
            )}
          </div>
        </section>

        {/* Tags & Topics */}
        <section className="nx-card nx-settings-section">
          <h2 className="nx-settings-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Tag size={16} color="var(--nx-accent)" />
            <span>Konu & Etiket Yönetimi</span>
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={tagDocKey} onChange={(e) => setTagDocKey(e.target.value)} className="nx-mode-pill" style={{ height: 34 }}>
              <option value="">Belge seç...</option>
              {allDocs.map((d) => (
                <option key={d.key} value={d.key}>[{d.docType.toUpperCase()}] {d.title}</option>
              ))}
            </select>
            <input
              type="text"
              value={tagTopic}
              onChange={(e) => setTagTopic(e.target.value)}
              placeholder="Konu (ör. CNC, Mekanik)"
              className="nx-mode-pill"
              style={{ height: 34, fontWeight: 400 }}
            />
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Etiketler (virgülle ayırın)"
              className="nx-mode-pill"
              style={{ height: 34, fontWeight: 400, minWidth: 200 }}
            />
            <button type="button" className="nx-btn nx-btn-primary" style={{ height: 34 }} onClick={() => void handleSaveTags()}>
              Kaydet
            </button>
          </div>
        </section>

        {/* Lightweight Knowledge Graph Preview */}
        {graph.nodes.length > 0 && (
          <section className="nx-card nx-settings-section">
            <h2 className="nx-settings-title">Knowledge Graph Önizleme ({graph.nodes.length} belge · {graph.edges.length} bağlantı)</h2>
            <svg width="100%" viewBox="0 0 720 260" style={{ background: 'var(--nx-bg-subtle)', borderRadius: 12 }}>
              {(() => {
                const positions = new Map<string, { x: number; y: number }>();
                const cx = 360;
                const cy = 130;
                const r = Math.min(220, Math.max(85, graph.nodes.length * 26));
                graph.nodes.forEach((n, i) => {
                  const angle = (i / graph.nodes.length) * Math.PI * 2 - Math.PI / 2;
                  positions.set(n.id, {
                    x: graph.nodes.length === 1 ? cx : cx + Math.cos(angle) * r,
                    y: graph.nodes.length === 1 ? cy : cy + Math.sin(angle) * (r * 0.45),
                  });
                });
                return (
                  <>
                    {graph.edges.map((e) => {
                      const a = positions.get(e.from);
                      const b = positions.get(e.to);
                      if (!a || !b) return null;
                      return (
                        <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--nx-accent)" strokeWidth={2} strokeOpacity={0.65} />
                      );
                    })}
                    {graph.nodes.map((n) => {
                      const p = positions.get(n.id)!;
                      return (
                        <g key={n.id}>
                          <circle cx={p.x} cy={p.y} r={18} fill={n.docType === 'pdf' ? '#0F1B2D' : '#2563EB'} />
                          <text x={p.x} y={p.y + 32} textAnchor="middle" fontSize={11} fill="var(--nx-text-primary)">
                            {n.label.slice(0, 18)}
                          </text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </svg>
          </section>
        )}
      </div>
    </div>
  );
}

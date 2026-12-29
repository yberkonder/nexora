import {
  FilePenLine,
  Gauge,
  Image as ImageIcon,
  Layers,
  MousePointer2,
  PenTool,
  Redo2,
  Replace,
  Ruler,
  Shapes,
  ShieldAlert,
  Sparkles,
  Undo2,
  Wrench,
} from 'lucide-react';

export type StudioToolMode =
  | 'draw'
  | 'select'
  | 'text-edit'
  | 'image-edit'
  | 'measure'
  | 'redact';

export type DrawerTab =
  | 'find-replace'
  | 'pages'
  | 'layers'
  | 'engineering'
  | 'security'
  | 'cleanup'
  | 'history';

interface EditingToolbarProps {
  mode: StudioToolMode;
  onSelectMode: (mode: StudioToolMode) => void;
  onOpenDrawer: (tab: DrawerTab) => void;
  onAddImage: () => void;
  onAddShape: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function EditingToolbar({
  mode,
  onSelectMode,
  onOpenDrawer,
  onAddImage,
  onAddShape,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: EditingToolbarProps) {
  const btn = (active: boolean) => ({
    height: 28,
    fontSize: 11.5,
    padding: '0 7px',
    gap: 4,
    background: active ? 'var(--nx-accent-soft)' : undefined,
    color: active ? 'var(--nx-accent-text)' : undefined,
    borderColor: active ? 'var(--nx-accent)' : undefined,
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        flexWrap: 'wrap',
        padding: '5px 10px',
        background: 'var(--nx-bg-elevated)',
        borderBottom: '1px solid var(--nx-border)',
        flexShrink: 0,
      }}
      role="toolbar"
      aria-label="PDF Studio Düzenleme Araç Çubuğu"
    >
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'draw')} onClick={() => onSelectMode('draw')} title="Apple Pencil / Çizim">
        <PenTool size={13} /> Çiz
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'select')} onClick={() => onSelectMode('select')} title="Metin Seç / Çevir">
        <MousePointer2 size={13} /> Seç
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'text-edit')} onClick={() => onSelectMode('text-edit')} title="Metin Düzenle">
        <FilePenLine size={13} /> Metin
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'image-edit')} onClick={onAddImage} title="Görsel Ekle / Düzenle">
        <ImageIcon size={13} /> Görsel
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={onAddShape} title="Nesne / Şekil Ekle">
        <Shapes size={13} /> Nesne
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={() => onOpenDrawer('find-replace')} title="Bul ve Değiştir">
        <Replace size={13} /> Bul/Değiştir
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={() => onOpenDrawer('pages')} title="Gelişmiş Sayfa Yöneticisi">
        <Wrench size={13} /> Sayfa
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={() => onOpenDrawer('layers')} title="Katman Yöneticisi">
        <Layers size={13} /> Katman
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'measure')} onClick={() => { onSelectMode('measure'); onOpenDrawer('engineering'); }} title="Ölçüm & Teknik Semboller">
        <Ruler size={13} /> Ölçüm
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(mode === 'redact')} onClick={() => { onSelectMode('redact'); onOpenDrawer('security'); }} title="Güvenlik & Kalıcı Redaksiyon">
        <ShieldAlert size={13} /> Güvenlik
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={() => onOpenDrawer('cleanup')} title="Otomatik Temizle & Optimize">
        <Gauge size={13} /> Temizle
      </button>
      <button type="button" className="nx-btn nx-btn-secondary" style={btn(false)} onClick={() => onOpenDrawer('history')} title="İşlem Geçmişi">
        <Sparkles size={13} /> Geçmiş
      </button>
      <div style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
        <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} disabled={!canUndo} onClick={onUndo} title="PDF Değişikliğini Geri Al">
          <Undo2 size={14} />
        </button>
        <button type="button" className="nx-icon-btn" style={{ width: 28, height: 28 }} disabled={!canRedo} onClick={onRedo} title="PDF Değişikliğini Yinele">
          <Redo2 size={14} />
        </button>
      </div>
    </div>
  );
}

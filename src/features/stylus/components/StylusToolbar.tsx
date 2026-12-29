import {
  Activity,
  Eraser,
  Feather,
  Hand,
  Highlighter,
  PenTool,
  Pencil,
  Redo2,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useAppStore } from '../../../stores/useAppStore';
import { useStylusStore } from '../../../stores/useStylusStore';
import type { PageTemplate } from '../../../types/notebook';
import { INK_COLORS, type StrokeTool } from '../engine/types';

interface StylusToolbarProps {
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
}

const TOOL_ITEMS: Array<{ id: StrokeTool; label: string; icon: typeof Feather }> = [
  { id: 'fountain', label: 'Dolma', icon: Feather },
  { id: 'ballpoint', label: 'Tükenmez', icon: PenTool },
  { id: 'pencil', label: 'Kurşun', icon: Pencil },
  { id: 'highlighter', label: 'Fosforlu', icon: Highlighter },
  { id: 'eraser', label: 'Silgi', icon: Eraser },
];

const TEMPLATE_ITEMS: Array<{ id: PageTemplate; label: string }> = [
  { id: 'blank', label: 'Boş' },
  { id: 'ruled', label: 'Çizgili' },
  { id: 'grid', label: 'Kareli' },
  { id: 'dotted', label: 'Noktalı' },
];

export function StylusToolbar({ onUndo, onRedo, onClearPage }: StylusToolbarProps) {
  const tool = useStylusStore((s) => s.tool);
  const color = useStylusStore((s) => s.color);
  const width = useStylusStore((s) => s.width);
  const opacity = useStylusStore((s) => s.opacity);
  const inputMode = useStylusStore((s) => s.inputMode);
  const showDiagnostics = useStylusStore((s) => s.showDiagnostics);
  const canUndo = useStylusStore((s) => s.canUndo);
  const canRedo = useStylusStore((s) => s.canRedo);
  const strokeCount = useStylusStore((s) => s.strokeCount);

  const setTool = useStylusStore((s) => s.setTool);
  const setColor = useStylusStore((s) => s.setColor);
  const setWidth = useStylusStore((s) => s.setWidth);
  const setOpacity = useStylusStore((s) => s.setOpacity);
  const setInputMode = useStylusStore((s) => s.setInputMode);
  const setShowDiagnostics = useStylusStore((s) => s.setShowDiagnostics);

  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const setPageTemplate = useAppStore((s) => s.setPageTemplate);

  const isPanMode = inputMode === 'pan';

  const handleSelectTool = (nextTool: StrokeTool) => {
    if (inputMode === 'pan') {
      setInputMode('pencil-only');
    }
    setTool(nextTool);
  };

  const handleToggleInputMode = () => {
    setInputMode(inputMode === 'pencil-only' ? 'pen-and-touch' : 'pencil-only');
  };

  const handleClearClick = () => {
    if (strokeCount === 0) return;
    if (window.confirm('Bu sayfadaki tüm çizimler silinsin mi? (Geri al ile döndürebilirsiniz.)')) {
      onClearPage();
    }
  };

  return (
    <div className="nx-toolbar-wrap">
      <div className="nx-toolbar" role="toolbar" aria-label="Kalem ve çizim araçları">
        {/* Drawing & Erasing Tools */}
        <div className="nx-toolbar-group">
          {TOOL_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nx-tool-btn ${!isPanMode && tool === id ? 'is-active' : ''}`}
              onClick={() => handleSelectTool(id)}
              title={label}
              aria-label={label}
              aria-pressed={!isPanMode && tool === id}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`nx-tool-btn ${isPanMode ? 'is-active' : ''}`}
            onClick={() => setInputMode(isPanMode ? 'pencil-only' : 'pan')}
            title="Kaydır"
            aria-label="Kaydır"
            aria-pressed={isPanMode}
          >
            <Hand size={17} />
            <span>Kaydır</span>
          </button>
        </div>

        <div className="nx-toolbar-divider" aria-hidden="true" />

        {/* Color Swatches */}
        <div className="nx-toolbar-group" aria-label="Mürekkep renkleri">
          {INK_COLORS.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              className={`nx-swatch ${color === swatch.value ? 'is-active' : ''}`}
              onClick={() => setColor(swatch.value)}
              title={swatch.label}
              aria-label={swatch.label}
              aria-pressed={color === swatch.value}
            >
              <span className="nx-swatch-inner" style={{ backgroundColor: swatch.value }} />
            </button>
          ))}
        </div>

        {tool !== 'eraser' && (
          <>
            <div className="nx-toolbar-divider" aria-hidden="true" />
            <div className="nx-toolbar-popover">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>Kalınlık</span>
                <input
                  type="range"
                  className="nx-toolbar-slider"
                  min={tool === 'highlighter' ? 10 : 1}
                  max={tool === 'highlighter' ? 32 : 12}
                  step={tool === 'highlighter' ? 1 : 0.2}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  aria-label="Kalem kalınlığı"
                />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>Opaklık</span>
                <input
                  type="range"
                  className="nx-toolbar-slider"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  aria-label="Kalem opaklığı"
                />
              </label>
            </div>
          </>
        )}

        <div className="nx-toolbar-divider" aria-hidden="true" />

        {/* Input Mode Toggle */}
        <button
          type="button"
          className={`nx-mode-pill ${inputMode === 'pencil-only' ? 'is-pencil' : ''}`}
          onClick={handleToggleInputMode}
          title="Giriş modunu değiştir"
        >
          <ShieldCheck size={14} />
          <span>{inputMode === 'pencil-only' ? 'Sadece Kalem' : inputMode === 'pan' ? 'Kaydırma' : 'Kalem + Parmak'}</span>
        </button>

        {/* Page Template Selector */}
        <select
          aria-label="Sayfa şablonu"
          value={pageTemplate}
          onChange={(e) => setPageTemplate(e.target.value as PageTemplate)}
          className="nx-mode-pill"
          style={{ paddingRight: 8 }}
        >
          {TEMPLATE_ITEMS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>

        <div className="nx-toolbar-divider" aria-hidden="true" />

        {/* History & Actions */}
        <div className="nx-toolbar-group">
          <button
            type="button"
            className="nx-icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="Geri Al"
            aria-label="Geri Al"
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            className="nx-icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="İleri Al"
            aria-label="İleri Al"
          >
            <Redo2 size={17} />
          </button>
          <button
            type="button"
            className="nx-icon-btn"
            onClick={handleClearClick}
            disabled={strokeCount === 0}
            title="Sayfayı Temizle"
            aria-label="Sayfayı Temizle"
          >
            <Trash2 size={17} />
          </button>
          <button
            type="button"
            className={`nx-icon-btn ${showDiagnostics ? 'is-active' : ''}`}
            onClick={() => setShowDiagnostics(!showDiagnostics)}
            title="Stylus Tanılama"
            aria-label="Stylus Tanılama"
            aria-pressed={showDiagnostics}
          >
            <Activity size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

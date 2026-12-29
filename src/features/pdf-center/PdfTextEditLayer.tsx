import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  PdfHighlight,
  PdfShape,
  PdfSignaturePlacement,
  PdfTextEdit,
} from '../../types/pdf';

interface PdfTextEditLayerProps {
  textEdits: PdfTextEdit[];
  shapes: PdfShape[];
  signatures: PdfSignaturePlacement[];
  highlights: PdfHighlight[];
  interactive: boolean;
  onChangeTextEdits: (next: PdfTextEdit[]) => void;
  onChangeShapes: (next: PdfShape[]) => void;
  onChangeSignatures: (next: PdfSignaturePlacement[]) => void;
}

const MODE_BADGE: Record<PdfTextEdit['mode'], string> = {
  'native-text-edit': 'Metin Katmanı',
  'ocr-text-edit': 'OCR Düzenleme',
  'overlay-text': 'Yeni Metin',
};

const FONT_STACK: Record<PdfTextEdit['fontFamily'], string> = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, "Courier New", monospace',
};

export function PdfTextEditLayer({
  textEdits,
  shapes,
  signatures,
  highlights,
  interactive,
  onChangeTextEdits,
  onChangeShapes,
  onChangeSignatures,
}: PdfTextEditLayerProps) {
  const [selectedEditId, setSelectedEditId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<{ kind: 'shape' | 'sig'; id: string } | null>(null);

  const dragRef = useRef<{
    kind: 'edit' | 'shape' | 'sig';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const startDrag = (
    e: React.PointerEvent,
    kind: 'edit' | 'shape' | 'sig',
    id: string,
    origX: number,
    origY: number
  ) => {
    if (!interactive) return;
    e.stopPropagation();
    dragRef.current = { kind, id, startX: e.clientX, startY: e.clientY, origX, origY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const nx = Math.max(0, d.origX + dx);
    const ny = Math.max(0, d.origY + dy);

    if (d.kind === 'edit') {
      onChangeTextEdits(
        textEdits.map((item) =>
          item.id === d.id ? { ...item, x: nx, y: ny, updatedAt: Date.now() } : item
        )
      );
    } else if (d.kind === 'shape') {
      onChangeShapes(shapes.map((item) => (item.id === d.id ? { ...item, x: nx, y: ny } : item)));
    } else {
      onChangeSignatures(
        signatures.map((item) => (item.id === d.id ? { ...item, x: nx, y: ny } : item))
      );
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const updateEdit = (id: string, partial: Partial<PdfTextEdit>) => {
    onChangeTextEdits(
      textEdits.map((item) =>
        item.id === id ? { ...item, ...partial, updatedAt: Date.now() } : item
      )
    );
  };

  const activeEdit = textEdits.find((e) => e.id === selectedEditId) ?? null;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}>
      {/* Highlights & Underlines */}
      {highlights.map((h) => (
        <div
          key={h.id}
          style={{
            position: 'absolute',
            left: h.x,
            top: h.y,
            width: h.width,
            height: h.height,
            background: h.style === 'underline' ? 'transparent' : h.color,
            opacity: h.style === 'underline' ? 1 : 0.34,
            borderBottom: h.style === 'underline' ? `2.5px solid ${h.color}` : 'none',
            pointerEvents: 'none',
          }}
        />
      ))}

      {/* Mask regions for replaced/deleted native & OCR text */}
      {textEdits.map((edit) =>
        edit.mode === 'native-text-edit' || edit.mode === 'ocr-text-edit' ? (
          <div
            key={`mask-${edit.id}`}
            style={{
              position: 'absolute',
              left: edit.origX - 1,
              top: edit.origY - 1,
              width: edit.origWidth + 3,
              height: edit.origHeight + 3,
              background: edit.bgColor || '#FFFFFF',
              pointerEvents: 'none',
            }}
          />
        ) : null
      )}

      {/* Editable text boxes */}
      {textEdits.map((edit) => {
        const isSelected = interactive && selectedEditId === edit.id;
        return (
          <div
            key={edit.id}
            style={{
              position: 'absolute',
              left: edit.x,
              top: edit.y,
              width: edit.width,
              minHeight: edit.height,
              pointerEvents: interactive ? 'auto' : 'none',
              border: isSelected ? '1.5px solid var(--nx-accent)' : '1px dashed rgba(37, 99, 235, 0.35)',
              borderRadius: 4,
              cursor: interactive ? 'move' : 'default',
              background: edit.deleted ? 'rgba(220, 38, 38, 0.08)' : 'transparent',
            }}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setSelectedEditId(edit.id);
              setSelectedItem(null);
            }}
            onPointerDown={(e) => startDrag(e, 'edit', edit.id, edit.x, edit.y)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
          >
            {isSelected && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: -36,
                  left: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 6px',
                  borderRadius: 8,
                  background: 'var(--nx-navy-900)',
                  color: '#FFFFFF',
                  fontSize: 11,
                  whiteSpace: 'nowrap',
                  zIndex: 20,
                  boxShadow: 'var(--nx-shadow-sm)',
                }}
              >
                <span style={{ fontWeight: 600, color: '#BAE0FD', marginRight: 2 }}>
                  {MODE_BADGE[edit.mode]}
                </span>
                <select
                  value={edit.fontFamily}
                  onChange={(e) => updateEdit(edit.id, { fontFamily: e.target.value as PdfTextEdit['fontFamily'] })}
                  style={{ background: '#172740', color: '#fff', border: 'none', borderRadius: 4, fontSize: 10.5, padding: '2px 4px' }}
                >
                  <option value="sans">Sans</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Mono</option>
                </select>
                <input
                  type="number"
                  min={8}
                  max={64}
                  value={Math.round(edit.fontSize)}
                  onChange={(e) => updateEdit(edit.id, { fontSize: Math.max(8, Math.min(64, Number(e.target.value) || 12)) })}
                  style={{ width: 38, background: '#172740', color: '#fff', border: 'none', borderRadius: 4, fontSize: 10.5, padding: '2px 3px' }}
                />
                <input
                  type="color"
                  value={edit.color}
                  onChange={(e) => updateEdit(edit.id, { color: e.target.value })}
                  style={{ width: 20, height: 18, border: 'none', background: 'transparent', padding: 0 }}
                />
                <button type="button" onClick={() => updateEdit(edit.id, { bold: !edit.bold })} style={{ fontWeight: 700, color: edit.bold ? '#BAE0FD' : '#9EB0C9', padding: '0 3px' }} title="Kalın">B</button>
                <button type="button" onClick={() => updateEdit(edit.id, { italic: !edit.italic })} style={{ fontStyle: 'italic', color: edit.italic ? '#BAE0FD' : '#9EB0C9', padding: '0 3px' }} title="İtalik">I</button>
                <button type="button" onClick={() => updateEdit(edit.id, { underline: !edit.underline })} style={{ textDecoration: 'underline', color: edit.underline ? '#BAE0FD' : '#9EB0C9', padding: '0 3px' }} title="Altı Çizili">U</button>
                <button type="button" onClick={() => updateEdit(edit.id, { align: 'left' })} style={{ color: edit.align === 'left' ? '#BAE0FD' : '#9EB0C9' }}>
                  <AlignLeft size={12} />
                </button>
                <button type="button" onClick={() => updateEdit(edit.id, { align: 'center' })} style={{ color: edit.align === 'center' ? '#BAE0FD' : '#9EB0C9' }}>
                  <AlignCenter size={12} />
                </button>
                <button type="button" onClick={() => updateEdit(edit.id, { align: 'right' })} style={{ color: edit.align === 'right' ? '#BAE0FD' : '#9EB0C9' }}>
                  <AlignRight size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => updateEdit(edit.id, { deleted: !edit.deleted })}
                  title={edit.deleted ? 'Metni geri getir' : 'Metni sil (maskele)'}
                  style={{ color: '#FCA5A5', fontSize: 10, padding: '0 4px' }}
                >
                  {edit.deleted ? 'Geri Al' : 'Sil'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeTextEdits(textEdits.filter((t) => t.id !== edit.id));
                    setSelectedEditId(null);
                  }}
                  title="Düzenlemeyi tamamen kaldır (orijinale dön)"
                  style={{ color: '#9EB0C9' }}
                >
                  <RotateCcw size={12} />
                </button>
              </div>
            )}

            {!edit.deleted ? (
              <textarea
                value={edit.newText}
                readOnly={!interactive}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => updateEdit(edit.id, { newText: e.target.value })}
                style={{
                  width: '100%',
                  minHeight: edit.height,
                  height: edit.height,
                  border: 'none',
                  outline: 'none',
                  resize: interactive ? 'both' : 'none',
                  background: 'transparent',
                  color: edit.color,
                  fontFamily: FONT_STACK[edit.fontFamily],
                  fontSize: edit.fontSize,
                  fontWeight: edit.bold ? 700 : 400,
                  fontStyle: edit.italic ? 'italic' : 'normal',
                  textDecoration: edit.underline ? 'underline' : 'none',
                  textAlign: edit.align,
                  lineHeight: edit.lineHeight ?? 1.25,
                  padding: '1px 2px',
                  overflow: 'hidden',
                }}
              />
            ) : (
              <div style={{ fontSize: 10, color: 'var(--nx-danger)', padding: 2 }}>
                [Silindi]
              </div>
            )}
          </div>
        );
      })}

      {/* Geometric Shapes */}
      {shapes.map((s) => {
        const isSel = interactive && selectedItem?.kind === 'shape' && selectedItem.id === s.id;
        return (
          <div
            key={s.id}
            style={{
              position: 'absolute',
              left: s.x,
              top: s.y,
              width: s.width,
              height: s.height,
              pointerEvents: interactive ? 'auto' : 'none',
              border: isSel ? '1.5px dashed var(--nx-accent)' : 'none',
              cursor: interactive ? 'move' : 'default',
            }}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setSelectedItem({ kind: 'shape', id: s.id });
              setSelectedEditId(null);
            }}
            onPointerDown={(e) => startDrag(e, 'shape', s.id, s.x, s.y)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
          >
            {isSel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeShapes(shapes.filter((x) => x.id !== s.id));
                  setSelectedItem(null);
                }}
                style={{
                  position: 'absolute',
                  top: -24,
                  right: 0,
                  background: 'var(--nx-danger-soft)',
                  color: 'var(--nx-danger)',
                  borderRadius: 6,
                  padding: '2px 5px',
                }}
              >
                <Trash2 size={12} />
              </button>
            )}
            <svg width="100%" height="100%" viewBox={`0 0 ${s.width} ${s.height}`} fill="none">
              {s.shapeKind === 'rect' && (
                <rect x={2} y={2} width={Math.max(4, s.width - 4)} height={Math.max(4, s.height - 4)} rx={4} stroke={s.color} strokeWidth={s.strokeWidth} />
              )}
              {s.shapeKind === 'ellipse' && (
                <ellipse cx={s.width / 2} cy={s.height / 2} rx={Math.max(4, s.width / 2 - 2)} ry={Math.max(4, s.height / 2 - 2)} stroke={s.color} strokeWidth={s.strokeWidth} />
              )}
              {s.shapeKind === 'line' && (
                <line x1={2} y1={s.height - 2} x2={s.width - 2} y2={2} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" />
              )}
              {s.shapeKind === 'arrow' && (
                <>
                  <line x1={4} y1={s.height / 2} x2={s.width - 10} y2={s.height / 2} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" />
                  <path d={`M${s.width - 18} ${s.height / 2 - 8} L${s.width - 4} ${s.height / 2} L${s.width - 18} ${s.height / 2 + 8}`} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                </>
              )}
            </svg>
          </div>
        );
      })}

      {/* Signatures */}
      {signatures.map((sig) => {
        const isSel = interactive && selectedItem?.kind === 'sig' && selectedItem.id === sig.id;
        return (
          <div
            key={sig.id}
            style={{
              position: 'absolute',
              left: sig.x,
              top: sig.y,
              width: sig.width,
              height: sig.height,
              pointerEvents: interactive ? 'auto' : 'none',
              border: isSel ? '1.5px dashed var(--nx-accent)' : 'none',
              cursor: interactive ? 'move' : 'default',
            }}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setSelectedItem({ kind: 'sig', id: sig.id });
              setSelectedEditId(null);
            }}
            onPointerDown={(e) => startDrag(e, 'sig', sig.id, sig.x, sig.y)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
          >
            {isSel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeSignatures(signatures.filter((x) => x.id !== sig.id));
                  setSelectedItem(null);
                }}
                style={{
                  position: 'absolute',
                  top: -24,
                  right: 0,
                  background: 'var(--nx-danger-soft)',
                  color: 'var(--nx-danger)',
                  borderRadius: 6,
                  padding: '2px 5px',
                }}
              >
                <Trash2 size={12} />
              </button>
            )}
            <img src={sig.dataUrl} alt="İmza" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
        );
      })}

      {activeEdit && activeEdit.mode === 'native-text-edit' && (
        <div
          style={{
            position: 'fixed',
            bottom: 14,
            right: 16,
            zIndex: 50,
            maxWidth: 320,
            padding: '6px 10px',
            borderRadius: 8,
            background: 'var(--nx-navy-900)',
            color: '#BAE0FD',
            fontSize: 11,
            pointerEvents: 'none',
          }}
        >
          Düzenleme: PDF metin katmanı maskelenip seçili fontla Unicode uyumlu yeniden basılır.
        </div>
      )}
    </div>
  );
}

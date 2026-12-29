import React, { useRef, useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import type { ContentSourceRef, PageElement } from '../../types/notebook';

interface PageElementsLayerProps {
  elements: PageElement[];
  interactive: boolean;
  onChange: (elements: PageElement[]) => void;
  onOpenSource?: (ref: ContentSourceRef) => void;
}

export function PageElementsLayer({
  elements,
  interactive,
  onChange,
  onOpenSource,
}: PageElementsLayerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent, el: PageElement) => {
    if (!interactive) return;
    e.stopPropagation();
    setSelectedId(el.id);
    dragRef.current = {
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    onChange(
      elements.map((item) =>
        item.id === drag.id
          ? {
              ...item,
              x: Math.max(0, drag.origX + dx),
              y: Math.max(0, drag.origY + dy),
              updatedAt: Date.now(),
            }
          : item
      )
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const deleteElement = (id: string) => {
    onChange(elements.filter((el) => el.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 4,
      }}
      onClick={() => setSelectedId(null)}
    >
      {elements.map((el) => {
        const isSelected = interactive && selectedId === el.id;
        return (
          <div
            key={el.id}
            style={{
              position: 'absolute',
              left: el.x,
              top: el.y,
              width: el.width,
              minHeight: el.height,
              pointerEvents: interactive || el.sourceRef ? 'auto' : 'none',
              border: isSelected ? '1.5px dashed var(--nx-accent)' : '1px solid transparent',
              borderRadius: 6,
              cursor: interactive ? 'move' : 'default',
            }}
            onPointerDown={(e) => handlePointerDown(e, el)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            {isSelected && (
              <button
                type="button"
                className="nx-icon-btn"
                style={{
                  position: 'absolute',
                  top: -28,
                  right: 0,
                  width: 24,
                  height: 24,
                  background: 'var(--nx-danger-soft)',
                  color: 'var(--nx-danger)',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteElement(el.id);
                }}
                aria-label="Öğeyi sil"
              >
                <Trash2 size={13} />
              </button>
            )}

            {el.type === 'text' && (
              <textarea
                value={el.content}
                readOnly={!interactive}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(
                    elements.map((item) =>
                      item.id === el.id && item.type === 'text'
                        ? { ...item, content: val, updatedAt: Date.now() }
                        : item
                    )
                  );
                }}
                placeholder="Metin yazın..."
                style={{
                  width: '100%',
                  height: el.height,
                  border: '1px solid var(--nx-border)',
                  outline: 'none',
                  resize: interactive ? 'both' : 'none',
                  background: 'rgba(255,255,255,0.88)',
                  color: el.color,
                  fontSize: el.fontSize,
                  padding: '6px 8px',
                  borderRadius: 6,
                }}
              />
            )}

            {el.type === 'image' && (
              <img
                src={el.dataUrl}
                alt="Not görseli"
                draggable={false}
                style={{
                  width: '100%',
                  height: el.height,
                  objectFit: 'contain',
                  borderRadius: 6,
                  background: '#ffffff',
                  border: '1px solid var(--nx-border)',
                }}
              />
            )}

            {el.type === 'shape' && (
              <svg width="100%" height={el.height} viewBox={`0 0 ${el.width} ${el.height}`} fill="none">
                {el.shapeKind === 'rect' && (
                  <rect
                    x={el.strokeWidth}
                    y={el.strokeWidth}
                    width={Math.max(4, el.width - el.strokeWidth * 2)}
                    height={Math.max(4, el.height - el.strokeWidth * 2)}
                    rx={6}
                    stroke={el.color}
                    strokeWidth={el.strokeWidth}
                  />
                )}
                {el.shapeKind === 'ellipse' && (
                  <ellipse
                    cx={el.width / 2}
                    cy={el.height / 2}
                    rx={Math.max(4, el.width / 2 - el.strokeWidth)}
                    ry={Math.max(4, el.height / 2 - el.strokeWidth)}
                    stroke={el.color}
                    strokeWidth={el.strokeWidth}
                  />
                )}
                {el.shapeKind === 'line' && (
                  <line
                    x1={6}
                    y1={el.height - 6}
                    x2={el.width - 6}
                    y2={6}
                    stroke={el.color}
                    strokeWidth={el.strokeWidth}
                    strokeLinecap="round"
                  />
                )}
                {el.shapeKind === 'arrow' && (
                  <>
                    <line
                      x1={8}
                      y1={el.height / 2}
                      x2={el.width - 14}
                      y2={el.height / 2}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                    />
                    <path
                      d={`M${el.width - 22} ${el.height / 2 - 9} L${el.width - 8} ${el.height / 2} L${el.width - 22} ${el.height / 2 + 9}`}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}
              </svg>
            )}

            {el.type === 'table' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--nx-bg-surface)',
                  border: '1px solid var(--nx-border-strong)',
                  borderRadius: 8,
                  padding: 6,
                  boxShadow: 'var(--nx-shadow-xs)',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <tbody>
                    {el.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            style={{
                              border: '1px solid var(--nx-border)',
                              padding: 0,
                              background: rIdx === 0 ? 'var(--nx-bg-subtle)' : 'transparent',
                            }}
                          >
                            <input
                              value={cell}
                              readOnly={!interactive}
                              onChange={(e) => {
                                const val = e.target.value;
                                const nextRows = el.rows.map((rr, ri) =>
                                  ri === rIdx ? rr.map((cc, ci) => (ci === cIdx ? val : cc)) : rr
                                );
                                onChange(
                                  elements.map((item) =>
                                    item.id === el.id && item.type === 'table'
                                      ? { ...item, rows: nextRows, updatedAt: Date.now() }
                                      : item
                                  )
                                );
                              }}
                              style={{
                                width: '100%',
                                border: 'none',
                                background: 'transparent',
                                padding: '5px 6px',
                                fontWeight: rIdx === 0 ? 600 : 400,
                                fontSize: 12,
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {interactive && (
                  <button
                    type="button"
                    className="nx-tool-btn"
                    style={{ height: 24, fontSize: 11, marginTop: 4 }}
                    onClick={() => {
                      const colCount = el.rows[0]?.length ?? 2;
                      const nextRows = [...el.rows, Array.from({ length: colCount }, () => '')];
                      onChange(
                        elements.map((item) =>
                          item.id === el.id && item.type === 'table'
                            ? { ...item, rows: nextRows, height: item.height + 30, updatedAt: Date.now() }
                            : item
                        )
                      );
                    }}
                  >
                    <Plus size={12} /> Satır Ekle
                  </button>
                )}
              </div>
            )}

            {el.type === 'formula' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--nx-bg-surface)',
                  border: '1px solid var(--nx-accent)',
                  borderLeft: '4px solid var(--nx-accent)',
                  borderRadius: 8,
                  padding: 8,
                  boxShadow: 'var(--nx-shadow-xs)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--nx-accent-text)', letterSpacing: '0.05em' }}>
                  FORMÜL / ÖLÇÜM NOTU
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    value={el.expression}
                    readOnly={!interactive}
                    placeholder="Örn: Vc = (π · D · n) / 1000"
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange(
                        elements.map((item) =>
                          item.id === el.id && item.type === 'formula'
                            ? { ...item, expression: val, updatedAt: Date.now() }
                            : item
                        )
                      );
                    }}
                    style={{
                      flex: 1,
                      fontFamily: 'var(--nx-font-mono)',
                      fontSize: 13,
                      fontWeight: 600,
                      border: '1px solid var(--nx-border)',
                      borderRadius: 5,
                      padding: '4px 6px',
                      background: 'var(--nx-bg-subtle)',
                    }}
                  />
                  <input
                    value={el.unit ?? ''}
                    readOnly={!interactive}
                    placeholder="Birim"
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange(
                        elements.map((item) =>
                          item.id === el.id && item.type === 'formula'
                            ? { ...item, unit: val, updatedAt: Date.now() }
                            : item
                        )
                      );
                    }}
                    style={{
                      width: 64,
                      fontFamily: 'var(--nx-font-mono)',
                      fontSize: 12,
                      border: '1px solid var(--nx-border)',
                      borderRadius: 5,
                      padding: '4px 6px',
                      background: 'var(--nx-bg-subtle)',
                    }}
                  />
                </div>
                <input
                  value={el.note}
                  readOnly={!interactive}
                  placeholder="Açıklama / tolerans / parametre notu..."
                  onChange={(e) => {
                    const val = e.target.value;
                    onChange(
                      elements.map((item) =>
                        item.id === el.id && item.type === 'formula'
                          ? { ...item, note: val, updatedAt: Date.now() }
                          : item
                      )
                    );
                  }}
                  style={{
                    fontSize: 12,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--nx-text-secondary)',
                    padding: '2px 0',
                  }}
                />
              </div>
            )}

            {/* Clickable Source Attribution Link */}
            {el.sourceRef && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSource?.(el.sourceRef!);
                }}
                className="nx-badge nx-badge-accent"
                style={{
                  marginTop: 4,
                  height: 22,
                  fontSize: 10.5,
                  cursor: onOpenSource ? 'pointer' : 'default',
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={`Kaynağa git: ${el.sourceRef.sourceTitle}${el.sourceRef.sourcePage ? ` s.${el.sourceRef.sourcePage}` : ''}`}
              >
                <FileText size={11} />
                <span>
                  {el.sourceRef.sourceTitle}
                  {el.sourceRef.sourcePage ? ` · s.${el.sourceRef.sourcePage}` : ''}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { PageElement } from '../../types/notebook';

interface PageElementsLayerProps {
  elements: PageElement[];
  interactive: boolean;
  onChange: (elements: PageElement[]) => void;
}

export function PageElementsLayer({ elements, interactive, onChange }: PageElementsLayerProps) {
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
          ? { ...item, x: Math.max(0, drag.origX + dx), y: Math.max(0, drag.origY + dy), updatedAt: Date.now() }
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
              height: el.height,
              pointerEvents: interactive ? 'auto' : 'none',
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
                  height: '100%',
                  border: 'none',
                  outline: 'none',
                  resize: interactive ? 'both' : 'none',
                  background: 'rgba(255,255,255,0.72)',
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
                style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 6 }}
              />
            )}

            {el.type === 'shape' && (
              <svg width="100%" height="100%" viewBox={`0 0 ${el.width} ${el.height}`} fill="none">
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
          </div>
        );
      })}
    </div>
  );
}

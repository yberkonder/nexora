import React, { useRef, useState } from 'react';
import { Lock, RotateCw, Trash2, Unlock } from 'lucide-react';
import type {
  PdfImageObject,
  PdfLayer,
  PdfMeasurement,
  PdfRedactionRect,
  PdfTechnicalSymbol,
} from '../../../types/pdf';
import { isLayerVisible } from '../engine/layerEngine';

interface PdfEngineeringLayerProps {
  images: PdfImageObject[];
  measurements: PdfMeasurement[];
  symbols: PdfTechnicalSymbol[];
  redactions: PdfRedactionRect[];
  layers?: PdfLayer[];
  interactive: boolean;
  measurePendingPoints?: Array<{ x: number; y: number }>;
  onChangeImages: (next: PdfImageObject[]) => void;
  onChangeSymbols: (next: PdfTechnicalSymbol[]) => void;
  onChangeMeasurements: (next: PdfMeasurement[]) => void;
  onChangeRedactions: (next: PdfRedactionRect[]) => void;
}

export function PdfEngineeringLayer({
  images,
  measurements,
  symbols,
  redactions,
  layers,
  interactive,
  measurePendingPoints = [],
  onChangeImages,
  onChangeSymbols,
  onChangeMeasurements,
  onChangeRedactions,
}: PdfEngineeringLayerProps) {
  const [selected, setSelected] = useState<{ kind: 'img' | 'sym'; id: string } | null>(null);
  const dragRef = useRef<{
    kind: 'img' | 'sym';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const showImages = isLayerVisible(layers, 'layer-images');
  const showMeasurements = isLayerVisible(layers, 'layer-measurements');

  const startDrag = (e: React.PointerEvent, kind: 'img' | 'sym', id: string, x: number, y: number, locked?: boolean) => {
    if (!interactive || locked) return;
    e.stopPropagation();
    setSelected({ kind, id });
    dragRef.current = { kind, id, startX: e.clientX, startY: e.clientY, origX: x, origY: y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const nx = Math.max(0, d.origX + (e.clientX - d.startX));
    const ny = Math.max(0, d.origY + (e.clientY - d.startY));
    if (d.kind === 'img') {
      onChangeImages(images.map((i) => (i.id === d.id ? { ...i, x: nx, y: ny } : i)));
    } else {
      onChangeSymbols(symbols.map((s) => (s.id === d.id ? { ...s, x: nx, y: ny } : s)));
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 6 }}>
      {/* Images */}
      {showImages &&
        images.map((img) => {
          const isSel = interactive && selected?.kind === 'img' && selected.id === img.id;
          return (
            <div
              key={img.id}
              style={{
                position: 'absolute',
                left: img.x,
                top: img.y,
                width: img.width,
                height: img.height,
                opacity: img.opacity,
                transform: `rotate(${img.rotation}deg)`,
                border: isSel ? '1.5px solid var(--nx-accent)' : 'none',
                pointerEvents: interactive ? 'auto' : 'none',
                cursor: img.locked ? 'not-allowed' : interactive ? 'move' : 'default',
                zIndex: img.zIndex ?? 1,
              }}
              onPointerDown={(e) => startDrag(e, 'img', img.id, img.x, img.y, img.locked)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
            >
              {isSel && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: -30,
                    left: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 6px',
                    borderRadius: 6,
                    background: 'var(--nx-navy-900)',
                    color: '#fff',
                    fontSize: 10,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeImages(images.map((i) => (i.id === img.id ? { ...i, rotation: (i.rotation + 90) % 360 } : i)))
                    }
                    title="90° döndür"
                  >
                    <RotateCw size={12} />
                  </button>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={img.opacity}
                    onChange={(e) =>
                      onChangeImages(images.map((i) => (i.id === img.id ? { ...i, opacity: Number(e.target.value) } : i)))
                    }
                    style={{ width: 48 }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeImages(images.map((i) => (i.id === img.id ? { ...i, locked: !i.locked } : i)))
                    }
                  >
                    {img.locked ? <Lock size={12} /> : <Unlock size={12} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeImages(images.filter((i) => i.id !== img.id));
                      setSelected(null);
                    }}
                    style={{ color: '#FCA5A5' }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}
              <img src={img.dataUrl} alt="PDF görseli" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
          );
        })}

      {/* SVG Technical Measurements Overlay */}
      {showMeasurements && (measurements.length > 0 || measurePendingPoints.length > 0) && (
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {measurePendingPoints.map((p, i) => (
            <circle key={`pend-${i}`} cx={p.x} cy={p.y} r={4.5} fill="#DC2626" stroke="#FFFFFF" strokeWidth={1.5} />
          ))}
          {measurements.map((m) => {
            if (m.points.length < 2) return null;
            const labelPos = m.points[0];
            if (m.kind === 'area' || m.kind === 'perimeter') {
              const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ');
              return (
                <g key={m.id}>
                  <polygon points={pts} fill="rgba(124,58,237,0.14)" stroke={m.color} strokeWidth={2} />
                  <text x={labelPos.x + 6} y={labelPos.y - 6} fontSize={12} fontWeight={700} fill={m.color}>
                    {m.label}
                  </text>
                </g>
              );
            }
            const mid =
              m.points.length === 2
                ? { x: (m.points[0].x + m.points[1].x) / 2, y: (m.points[0].y + m.points[1].y) / 2 }
                : m.points[1];
            return (
              <g key={m.id}>
                <polyline
                  points={m.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={m.color}
                  strokeWidth={2}
                />
                {m.points.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={3.5} fill={m.color} />
                ))}
                <rect x={mid.x - 28} y={mid.y - 18} width={68} height={18} rx={4} fill="rgba(255,255,255,0.92)" stroke={m.color} strokeWidth={1} />
                <text x={mid.x + 6} y={mid.y - 5} textAnchor="middle" fontSize={11} fontWeight={700} fill={m.color}>
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* Delete chips for measurements when interactive */}
      {interactive &&
        showMeasurements &&
        measurements.map((m) => (
          <button
            key={`del-${m.id}`}
            type="button"
            onClick={() => onChangeMeasurements(measurements.filter((x) => x.id !== m.id))}
            style={{
              position: 'absolute',
              left: m.points[0].x - 8,
              top: m.points[0].y - 24,
              pointerEvents: 'auto',
              background: '#FFFFFF',
              color: m.color,
              border: `1px solid ${m.color}`,
              borderRadius: 4,
              padding: '1px 4px',
              fontSize: 10,
            }}
            title="Ölçümü sil"
          >
            ×
          </button>
        ))}

      {/* Technical Symbols (GD&T, Datum, Roughness, Balloons) */}
      {showMeasurements &&
        symbols.map((sym) => (
          <div
            key={sym.id}
            style={{
              position: 'absolute',
              left: sym.x,
              top: sym.y,
              pointerEvents: interactive ? 'auto' : 'none',
              cursor: interactive ? 'move' : 'default',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 7px',
              borderRadius: 6,
              background: 'rgba(255,255,255,0.92)',
              border: `1.5px solid ${sym.color}`,
              color: sym.color,
              fontSize: sym.size,
              fontWeight: 700,
              boxShadow: 'var(--nx-shadow-xs)',
            }}
            onPointerDown={(e) => startDrag(e, 'sym', sym.id, sym.x, sym.y)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
          >
            <span>{sym.glyph}</span>
            {sym.note && <span style={{ fontSize: 11, fontWeight: 500, color: '#0F1B2D' }}>{sym.note}</span>}
            {interactive && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onChangeSymbols(symbols.filter((s) => s.id !== sym.id))}
                style={{ color: 'var(--nx-danger)', fontSize: 11, marginLeft: 2 }}
              >
                ×
              </button>
            )}
          </div>
        ))}

      {/* Redaction Preview Rectangles (burned permanently into pixels on export) */}
      {redactions.map((r) => (
        <div
          key={r.id}
          style={{
            position: 'absolute',
            left: r.x,
            top: r.y,
            width: r.width,
            height: r.height,
            background: 'rgba(15, 23, 42, 0.86)',
            border: '1.5px dashed #EF4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FCA5A5',
            fontSize: 10,
            fontWeight: 700,
            pointerEvents: interactive ? 'auto' : 'none',
          }}
        >
          <span>REDAKSİYON</span>
          {interactive && (
            <button
              type="button"
              onClick={() => onChangeRedactions(redactions.filter((x) => x.id !== r.id))}
              style={{ position: 'absolute', top: -18, right: 0, color: '#EF4444', background: '#fff', borderRadius: 4, padding: '0 4px', fontSize: 11 }}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

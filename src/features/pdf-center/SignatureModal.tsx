import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';

interface SignatureModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (dataUrl: string) => void;
}

export function SignatureModal({ open, onClose, onApply }: SignatureModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const p = getPoint(e);
    ctx.strokeStyle = '#0F1B2D';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setHasInk(true);
  };

  const handleUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return;
    onApply(canvas.toDataURL('image/png'));
    handleClear();
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 20, 35, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="nx-card"
        style={{ width: 'min(480px, 100%)', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="nx-settings-title">İmza Oluştur (Apple Pencil / Fare)</h2>
          <button type="button" className="nx-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <canvas
          ref={canvasRef}
          width={440}
          height={170}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          style={{
            width: '100%',
            height: 170,
            background: '#FFFFFF',
            border: '1.5px dashed var(--nx-border-strong)',
            borderRadius: 10,
            touchAction: 'none',
            cursor: 'crosshair',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button type="button" className="nx-btn nx-btn-secondary" onClick={handleClear}>
            Temizle
          </button>
          <button type="button" className="nx-btn nx-btn-primary" disabled={!hasInk} onClick={handleSave}>
            Sayfaya Ekle
          </button>
        </div>
      </div>
    </div>
  );
}

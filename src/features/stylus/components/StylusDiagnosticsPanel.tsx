import { X } from 'lucide-react';
import { useStylusStore } from '../../../stores/useStylusStore';
import type { CapabilityState } from '../capabilities/types';

const CAPABILITY_LABELS: Array<{ key: keyof ReturnType<typeof useStylusStore.getState>['capabilities']; label: string }> = [
  { key: 'pointerEvents', label: 'Pointer Events API' },
  { key: 'penInput', label: 'Apple Pencil (pen) Girişi' },
  { key: 'pressure', label: 'Basınç Hassasiyeti' },
  { key: 'tilt', label: 'Eğim (Tilt X/Y)' },
  { key: 'coalescedEvents', label: 'Coalesced Events' },
  { key: 'predictedEvents', label: 'Predicted Events' },
  { key: 'hover', label: 'Hover (Pencil Pro)' },
  { key: 'barrelRoll', label: 'Barrel Roll / Twist' },
  { key: 'squeeze', label: 'Squeeze (Sıkma)' },
  { key: 'hapticFeedback', label: 'Haptic Feedback' },
];

function stateBadge(state: CapabilityState): { className: string; text: string } {
  switch (state) {
    case 'supported':
      return { className: 'nx-badge nx-badge-supported', text: 'Destekli' };
    case 'unverified':
      return { className: 'nx-badge nx-badge-unverified', text: 'Bekleniyor' };
    case 'unsupported':
      return { className: 'nx-badge nx-badge-unsupported', text: 'Yok (Web)' };
  }
}

export function StylusDiagnosticsPanel() {
  const show = useStylusStore((s) => s.showDiagnostics);
  const setShow = useStylusStore((s) => s.setShowDiagnostics);
  const telemetry = useStylusStore((s) => s.telemetry);
  const capabilities = useStylusStore((s) => s.capabilities);
  const strokeCount = useStylusStore((s) => s.strokeCount);

  if (!show) return null;

  return (
    <aside className="nx-diagnostics" aria-label="Stylus Tanılama Paneli">
      <div className="nx-diag-header">
        <span className="nx-diag-title">Stylus Tanılama & Yetenek Katmanı</span>
        <button
          type="button"
          className="nx-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={() => setShow(false)}
          aria-label="Tanılama panelini kapat"
        >
          <X size={15} />
        </button>
      </div>

      <div className="nx-diag-grid">
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">İşaretçi Tipi</div>
          <div className="nx-diag-stat-value">{telemetry.pointerType}</div>
        </div>
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">Basınç</div>
          <div className="nx-diag-stat-value">{telemetry.pressure.toFixed(3)}</div>
        </div>
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">Eğim (X / Y)</div>
          <div className="nx-diag-stat-value">
            {Math.round(telemetry.tiltX)}° / {Math.round(telemetry.tiltY)}°
          </div>
        </div>
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">Twist / Örnek</div>
          <div className="nx-diag-stat-value">
            {Math.round(telemetry.twist)}° / {telemetry.coalescedCount}
          </div>
        </div>
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">Reddedilen Avuç İçi</div>
          <div className="nx-diag-stat-value">{telemetry.rejectedPalmEvents}</div>
        </div>
        <div className="nx-diag-stat">
          <div className="nx-diag-stat-label">Çizgi / FPS</div>
          <div className="nx-diag-stat-value">
            {strokeCount} / {telemetry.fps || '—'}
          </div>
        </div>
      </div>

      <div className="nx-cap-list">
        {CAPABILITY_LABELS.map(({ key, label }) => {
          const badge = stateBadge(capabilities[key]);
          return (
            <div key={key} className="nx-cap-row">
              <span>{label}</span>
              <span className={badge.className}>{badge.text}</span>
            </div>
          );
        })}
      </div>

      <div className="nx-cap-note">
        <strong>Sıfır Taklit İlkesi:</strong> Apple Pencil Pro’ya özel özellikler yalnızca gerçek
        donanım/tarayıcı olayı algılandığında aktifleşir. Safari Web üzerinde desteklenmeyen
        özellikler açıkça “Yok (Web)” olarak işaretlenir.
      </div>
    </aside>
  );
}

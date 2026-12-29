import { AlertCircle, CheckCircle2, CloudOff, Loader2 } from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';

export function SaveStatusBadge() {
  const saveStatus = useAppStore((s) => s.saveStatus);
  const saveError = useAppStore((s) => s.saveError);
  const isOnline = useAppStore((s) => s.isOnline);

  if (saveStatus === 'saving') {
    return (
      <span className="nx-save-status is-saving" aria-live="polite">
        <Loader2 size={13} />
        <span>Kaydediliyor...</span>
      </span>
    );
  }

  if (saveStatus === 'error') {
    return (
      <span className="nx-save-status is-error" title={saveError ?? undefined} aria-live="assertive">
        <AlertCircle size={13} />
        <span>Kayıt hatası</span>
      </span>
    );
  }

  if (saveStatus === 'offline-saved' || (!isOnline && saveStatus === 'saved')) {
    return (
      <span className="nx-save-status is-saved" aria-live="polite">
        <CloudOff size={13} />
        <span>Yerel kaydedildi (Offline)</span>
      </span>
    );
  }

  if (saveStatus === 'saved') {
    return (
      <span className="nx-save-status is-saved" aria-live="polite">
        <CheckCircle2 size={13} />
        <span>Kaydedildi</span>
      </span>
    );
  }

  return (
    <span className="nx-save-status" aria-live="polite">
      {!isOnline ? <CloudOff size={13} /> : <CheckCircle2 size={13} />}
      <span>{!isOnline ? 'Çevrimdışı hazır' : 'Yerel depolama aktif'}</span>
    </span>
  );
}

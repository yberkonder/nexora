import { useCallback, useEffect, useRef } from 'react';
import type { Stroke } from '../features/stylus/engine/types';
import { savePageStrokes } from '../services/storage/strokeRepository';
import { useAppStore } from '../stores/useAppStore';

const DEBOUNCE_MS = 400;

/**
 * Debounced async auto-save to IndexedDB.
 * Saves never run inside pointermove; they only schedule after committed stroke changes,
 * and flush cleanly when the page is hidden or unloaded.
 */
export function useAutoSave(pageId: string) {
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<Stroke[] | null>(null);
  const setSaveState = useAppStore((s) => s.setSaveState);

  const flush = useCallback(async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const strokes = pendingRef.current;
    if (!strokes) return;
    pendingRef.current = null;

    setSaveState('saving');
    try {
      await savePageStrokes(pageId, strokes);
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setSaveState(isOnline ? 'saved' : 'offline-saved');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Yerel kayıt hatası';
      setSaveState('error', message);
    }
  }, [pageId, setSaveState]);

  const scheduleSave = useCallback(
    (strokes: Stroke[]) => {
      pendingRef.current = strokes;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        void flush();
      }, DEBOUNCE_MS);
    },
    [flush]
  );

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flush();
      }
    };
    const handlePageHide = () => {
      void flush();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [flush]);

  return { scheduleSave, flush };
}

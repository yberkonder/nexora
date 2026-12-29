import { useCallback, useEffect, useRef, useState } from 'react';
import { useAutoSave } from '../../hooks/useAutoSave';
import { loadPageStrokes } from '../../services/storage/strokeRepository';
import { useAppStore } from '../../stores/useAppStore';
import {
  DEFAULT_PAGE_HEIGHT,
  DEFAULT_PAGE_ID,
  DEFAULT_PAGE_WIDTH,
} from '../../types/notebook';
import { StylusDiagnosticsPanel } from '../stylus/components/StylusDiagnosticsPanel';
import { StylusToolbar } from '../stylus/components/StylusToolbar';
import { StylusCanvas, type StylusCanvasHandle } from '../stylus/engine/StylusCanvas';
import type { Stroke } from '../stylus/engine/types';

export function NotebookWorkspace() {
  const canvasRef = useRef<StylusCanvasHandle | null>(null);
  const [initialStrokes, setInitialStrokes] = useState<Stroke[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pageTemplate = useAppStore((s) => s.pageTemplate);
  const { scheduleSave } = useAutoSave(DEFAULT_PAGE_ID);

  useEffect(() => {
    let active = true;
    loadPageStrokes(DEFAULT_PAGE_ID)
      .then((strokes) => {
        if (active) {
          setInitialStrokes(strokes);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Notlar IndexedDB üzerinden yüklenemedi.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStrokesChange = useCallback(
    (strokes: Stroke[]) => {
      scheduleSave(strokes);
    },
    [scheduleSave]
  );

  return (
    <div className="nx-notebook">
      <StylusToolbar
        onUndo={() => canvasRef.current?.undo()}
        onRedo={() => canvasRef.current?.redo()}
        onClearPage={() => canvasRef.current?.clearPage()}
      />

      {loadError && (
        <div
          style={{
            margin: '0 16px 8px',
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--nx-danger-soft)',
            color: 'var(--nx-danger)',
            fontSize: 12.5,
          }}
          role="alert"
        >
          {loadError}
        </div>
      )}

      <div className="nx-stage">
        <StylusCanvas
          ref={canvasRef}
          pageId={DEFAULT_PAGE_ID}
          width={DEFAULT_PAGE_WIDTH}
          height={DEFAULT_PAGE_HEIGHT}
          template={pageTemplate}
          initialStrokes={initialStrokes}
          onStrokesChange={handleStrokesChange}
        />
      </div>

      <StylusDiagnosticsPanel />
    </div>
  );
}

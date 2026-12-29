import React, { useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { useAppStore } from '../../../stores/useAppStore';
import { useStylusStore } from '../../../stores/useStylusStore';
import type { PageTemplate } from '../../../types/notebook';
import { createId } from '../../../utils/id';
import { StylusCapabilityDetector } from '../capabilities/detector';
import type { StylusExtensionAdapters } from '../capabilities/types';
import { hitTestStroke } from './hitTest';
import { HistoryManager } from './history';
import { renderPageTemplate, renderStroke, renderStrokeList } from './renderer';
import { computeBoundingBox, shouldAcceptPoint } from './smoothing';
import type { DrawingTool, Stroke, StrokePoint } from './types';

interface WebKitTouch extends Touch {
  touchType?: 'direct' | 'stylus';
}

export interface StylusCanvasHandle {
  undo: () => void;
  redo: () => void;
  clearPage: () => void;
  replaceStrokes: (strokes: Stroke[]) => void;
}

interface StylusCanvasProps {
  pageId: string;
  width: number;
  height: number;
  template: PageTemplate;
  initialStrokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
  extensionAdapters?: StylusExtensionAdapters;
}

export const StylusCanvas = React.forwardRef<StylusCanvasHandle, StylusCanvasProps>(
  function StylusCanvas(
    { pageId, width, height, template, initialStrokes, onStrokesChange, extensionAdapters },
    ref
  ) {
    const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const theme = useAppStore((s) => s.theme);
    const tool = useStylusStore((s) => s.tool);
    const color = useStylusStore((s) => s.color);
    const strokeWidth = useStylusStore((s) => s.width);
    const opacity = useStylusStore((s) => s.opacity);
    const eraserRadius = useStylusStore((s) => s.eraserRadius);
    const inputMode = useStylusStore((s) => s.inputMode);
    const palmRejection = useStylusStore((s) => s.palmRejection);
    const setHistoryStatus = useStylusStore((s) => s.setHistoryStatus);
    const setCapabilities = useStylusStore((s) => s.setCapabilities);
    const setTelemetry = useStylusStore((s) => s.setTelemetry);

    // Mutable engine refs to avoid React re-renders during 120Hz/60Hz pen drawing
    const strokesRef = useRef<Stroke[]>(initialStrokes);
    const historyRef = useRef<HistoryManager>(new HistoryManager(100));
    const detectorRef = useRef<StylusCapabilityDetector>(new StylusCapabilityDetector());
    const activeStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const activePenPointerIdRef = useRef<number | null>(null);
    const erasedBatchRef = useRef<Array<{ stroke: Stroke; index: number }>>([]);
    const rafIdRef = useRef<number | null>(null);
    const telemetryRafRef = useRef<number | null>(null);
    const lastTelemetryPushRef = useRef<number>(0);
    const frameCounterRef = useRef<{ count: number; lastTs: number }>({ count: 0, lastTs: 0 });
    const dprRef = useRef<number>(1);
    const activePointersSetRef = useRef<Set<number>>(new Set());

    // Keep latest props/settings in refs for zero-overhead pointer handlers
    const settingsRef = useRef({
      pageId,
      theme,
      tool,
      color,
      strokeWidth,
      opacity,
      eraserRadius,
      inputMode,
      palmRejection,
      onStrokesChange,
      extensionAdapters,
    });
    settingsRef.current = {
      pageId,
      theme,
      tool,
      color,
      strokeWidth,
      opacity,
      eraserRadius,
      inputMode,
      palmRejection,
      onStrokesChange,
      extensionAdapters,
    };

    const syncHistoryUi = useCallback(() => {
      setHistoryStatus(
        historyRef.current.canUndo(),
        historyRef.current.canRedo(),
        strokesRef.current.length
      );
    }, [setHistoryStatus]);

    const redrawTemplate = useCallback(() => {
      const canvas = bgCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      renderPageTemplate(ctx, width, height, template, settingsRef.current.theme);
    }, [width, height, template]);

    const redrawCommitted = useCallback(() => {
      const canvas = committedCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      renderStrokeList(ctx, width, height, strokesRef.current, settingsRef.current.theme);
    }, [width, height]);

    const clearActiveCanvas = useCallback(() => {
      const canvas = activeCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      ctx.clearRect(0, 0, width, height);
    }, [width, height]);

    const flushActiveStrokeRender = useCallback(() => {
      rafIdRef.current = null;
      const canvas = activeCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (activeStrokeRef.current) {
        renderStroke(ctx, activeStrokeRef.current, settingsRef.current.theme);
      }

      const now = performance.now();
      const fc = frameCounterRef.current;
      if (fc.lastTs === 0) {
        fc.lastTs = now;
      }
      fc.count += 1;
      if (now - fc.lastTs >= 400) {
        const fps = Math.round((fc.count * 1000) / (now - fc.lastTs));
        detectorRef.current.setFps(fps);
        fc.count = 0;
        fc.lastTs = now;
      }
    }, [width, height]);

    const scheduleActiveRender = useCallback(() => {
      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(flushActiveStrokeRender);
      }
    }, [flushActiveStrokeRender]);

    const pushTelemetryThrottled = useCallback(
      (force = false) => {
        const now = performance.now();
        if (!force && now - lastTelemetryPushRef.current < 80) {
          if (telemetryRafRef.current === null) {
            telemetryRafRef.current = window.requestAnimationFrame(() => {
              telemetryRafRef.current = null;
              lastTelemetryPushRef.current = performance.now();
              setTelemetry(detectorRef.current.getTelemetry());
            });
          }
          return;
        }
        lastTelemetryPushRef.current = now;
        setTelemetry(detectorRef.current.getTelemetry());
      },
      [setTelemetry]
    );

    // Initialize and resize canvases with clamped DPR for iPad Air 4 optimal performance
    const setupCanvases = useCallback(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      dprRef.current = dpr;

      const layers = [bgCanvasRef.current, committedCanvasRef.current, activeCanvasRef.current];
      for (const canvas of layers) {
        if (!canvas) continue;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      redrawTemplate();
      redrawCommitted();
      clearActiveCanvas();
    }, [width, height, redrawTemplate, redrawCommitted, clearActiveCanvas]);

    useEffect(() => {
      setupCanvases();
    }, [setupCanvases]);

    useEffect(() => {
      redrawTemplate();
      redrawCommitted();
    }, [theme, template, redrawTemplate, redrawCommitted]);

    // Sync initial strokes when page loads asynchronously from IndexedDB
    useEffect(() => {
      strokesRef.current = initialStrokes;
      historyRef.current.clear();
      redrawCommitted();
      syncHistoryUi();
    }, [initialStrokes, redrawCommitted, syncHistoryUi]);

    // Push initial capability matrix once on mount
    useEffect(() => {
      setCapabilities(detectorRef.current.getCapabilities());
      setTelemetry(detectorRef.current.getTelemetry());
    }, [setCapabilities, setTelemetry]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          const next = historyRef.current.undo(strokesRef.current);
          if (next !== strokesRef.current) {
            strokesRef.current = next;
            redrawCommitted();
            syncHistoryUi();
            settingsRef.current.onStrokesChange(next);
          }
        },
        redo: () => {
          const next = historyRef.current.redo(strokesRef.current);
          if (next !== strokesRef.current) {
            strokesRef.current = next;
            redrawCommitted();
            syncHistoryUi();
            settingsRef.current.onStrokesChange(next);
          }
        },
        clearPage: () => {
          if (strokesRef.current.length === 0) return;
          historyRef.current.push({ type: 'clear-page', previous: [...strokesRef.current] });
          strokesRef.current = [];
          redrawCommitted();
          syncHistoryUi();
          settingsRef.current.onStrokesChange([]);
        },
        replaceStrokes: (strokes: Stroke[]) => {
          strokesRef.current = strokes;
          historyRef.current.clear();
          redrawCommitted();
          syncHistoryUi();
        },
      }),
      [redrawCommitted, syncHistoryUi]
    );

    const getCanvasPoint = useCallback((clientX: number, clientY: number, e: PointerEvent): StrokePoint => {
      const canvas = activeCanvasRef.current;
      const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width, height };
      const scaleX = canvas ? width / (rect.width || width) : 1;
      const scaleY = canvas ? height / (rect.height || height) : 1;
      const pressure = e.pointerType === 'pen' ? e.pressure : e.pressure > 0 ? e.pressure : 0.5;
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
        pressure,
        tiltX: e.tiltX || 0,
        tiltY: e.tiltY || 0,
        timestamp: e.timeStamp || Date.now(),
      };
    }, [width, height]);

    const eraseAt = useCallback(
      (x: number, y: number) => {
        const radius = settingsRef.current.eraserRadius;
        const current = strokesRef.current;
        const survivors: Stroke[] = [];
        let changed = false;

        for (let i = 0; i < current.length; i += 1) {
          const stroke = current[i];
          if (hitTestStroke(stroke, x, y, radius)) {
            erasedBatchRef.current.push({ stroke, index: i });
            changed = true;
          } else {
            survivors.push(stroke);
          }
        }

        if (changed) {
          strokesRef.current = survivors;
          redrawCommitted();
        }
      },
      [redrawCommitted]
    );

    // Attach native pointer + Safari touch listeners directly for non-passive preventDefault
    useEffect(() => {
      const canvas = activeCanvasRef.current;
      if (!canvas) return;

      const observeEvent = (e: PointerEvent, coalescedCount = 0) => {
        const result = detectorRef.current.observePointerEvent({
          pointerType: e.pointerType,
          pressure: e.pressure,
          tiltX: e.tiltX,
          tiltY: e.tiltY,
          twist: (e as PointerEvent & { twist?: number }).twist ?? 0,
          buttons: e.buttons,
          eventType: e.type,
          coalescedCount,
          timeStamp: e.timeStamp,
        });
        if (result.capabilitiesChanged) {
          setCapabilities(result.capabilities);
        }
        pushTelemetryThrottled(e.type === 'pointerdown' || e.type === 'pointerup');
      };

      const canDrawWithPointer = (pointerType: string): boolean => {
        const { inputMode: mode } = settingsRef.current;
        if (mode === 'pan') return false;
        if (pointerType === 'pen') return true;
        if (pointerType === 'mouse') return true;
        if (pointerType === 'touch') return mode === 'pen-and-touch';
        return false;
      };

      const handleTouchStart = (e: TouchEvent) => {
        const { inputMode: mode, palmRejection: rejectPalm } = settingsRef.current;
        if (mode === 'pan') return;

        let hasStylusTouch = false;
        for (let i = 0; i < e.touches.length; i += 1) {
          const t = e.touches[i] as WebKitTouch;
          if (t.touchType === 'stylus') {
            hasStylusTouch = true;
            break;
          }
        }

        if (mode === 'pen-and-touch') {
          if (e.cancelable) e.preventDefault();
          return;
        }

        // In 'pencil-only' mode:
        // - Prevent Safari scrolling/zooming when Apple Pencil touches the screen.
        // - If a pen is already actively writing and a palm/finger touches down, block it.
        if (hasStylusTouch) {
          if (e.cancelable) e.preventDefault();
        } else if (rejectPalm && activePenPointerIdRef.current !== null) {
          if (e.cancelable) e.preventDefault();
          detectorRef.current.incrementRejectedPalm();
          pushTelemetryThrottled();
        }
      };

      const handleTouchMove = (e: TouchEvent) => {
        const { inputMode: mode, palmRejection: rejectPalm } = settingsRef.current;
        if (mode === 'pan') return;

        let hasStylusTouch = false;
        for (let i = 0; i < e.touches.length; i += 1) {
          const t = e.touches[i] as WebKitTouch;
          if (t.touchType === 'stylus') {
            hasStylusTouch = true;
            break;
          }
        }

        if (
          mode === 'pen-and-touch' ||
          hasStylusTouch ||
          (rejectPalm && activePenPointerIdRef.current !== null)
        ) {
          if (e.cancelable) e.preventDefault();
        }
      };

      const handlePointerDown = (e: PointerEvent) => {
        activePointersSetRef.current.add(e.pointerId);
        detectorRef.current.setActivePointers(activePointersSetRef.current.size);
        observeEvent(e, 1);

        const {
          palmRejection: rejectPalm,
          tool: activeTool,
          color: activeColor,
          strokeWidth: activeWidth,
          opacity: activeOpacity,
          pageId: currentPageId,
        } = settingsRef.current;

        if (e.pointerType === 'pen') {
          activePenPointerIdRef.current = e.pointerId;
        }

        if (!canDrawWithPointer(e.pointerType)) {
          if (rejectPalm && activePenPointerIdRef.current !== null && e.pointerType === 'touch') {
            detectorRef.current.incrementRejectedPalm();
            pushTelemetryThrottled();
          }
          return;
        }

        // Ignore secondary touch while pen is already active
        if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
          if (e.pointerType === 'touch' && rejectPalm) {
            detectorRef.current.incrementRejectedPalm();
            pushTelemetryThrottled();
          }
          return;
        }

        if (e.button !== 0 && e.pointerType === 'mouse') return;

        e.preventDefault();
        activePointerIdRef.current = e.pointerId;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture may fail in synthetic test events
        }

        const point = getCanvasPoint(e.clientX, e.clientY, e);

        if (activeTool === 'eraser') {
          erasedBatchRef.current = [];
          eraseAt(point.x, point.y);
          return;
        }

        const newStroke: Stroke = {
          id: createId('str'),
          pageId: currentPageId,
          tool: activeTool as DrawingTool,
          color: activeColor,
          baseWidth: activeWidth,
          opacity: activeOpacity,
          points: [point],
          bbox: computeBoundingBox([point], activeWidth),
          createdAt: Date.now(),
        };

        activeStrokeRef.current = newStroke;
        scheduleActiveRender();
      };

      const handlePointerMove = (e: PointerEvent) => {
        const coalesced =
          typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
        const samples = coalesced.length > 0 ? coalesced : [e];

        observeEvent(e, samples.length);

        // Optional future Apple Pencil Pro hover hook (never fired unless real hover event occurs)
        if (e.pointerType === 'pen' && e.buttons === 0 && activePointerIdRef.current === null) {
          settingsRef.current.extensionAdapters?.onHover?.(
            e.clientX,
            e.clientY,
            e.tiltX,
            e.tiltY
          );
          return;
        }

        if (activePointerIdRef.current !== e.pointerId) return;

        e.preventDefault();

        const twist = (e as PointerEvent & { twist?: number }).twist ?? 0;
        if (e.pointerType === 'pen' && twist !== 0) {
          settingsRef.current.extensionAdapters?.onBarrelRoll?.(twist);
        }

        if (settingsRef.current.tool === 'eraser') {
          for (const sample of samples) {
            const p = getCanvasPoint(sample.clientX, sample.clientY, sample);
            eraseAt(p.x, p.y);
          }
          return;
        }

        const stroke = activeStrokeRef.current;
        if (!stroke) return;

        let appended = false;
        for (const sample of samples) {
          const nextPoint = getCanvasPoint(sample.clientX, sample.clientY, sample);
          const prevPoint = stroke.points[stroke.points.length - 1];
          if (shouldAcceptPoint(prevPoint, nextPoint, 0.7)) {
            stroke.points.push(nextPoint);
            appended = true;
          }
        }

        if (appended) {
          scheduleActiveRender();
        }
      };

      const finishPointer = (e: PointerEvent, cancelled: boolean) => {
        activePointersSetRef.current.delete(e.pointerId);
        detectorRef.current.setActivePointers(activePointersSetRef.current.size);

        if (activePenPointerIdRef.current === e.pointerId) {
          activePenPointerIdRef.current = null;
        }

        observeEvent(e, 0);

        if (activePointerIdRef.current !== e.pointerId) return;
        activePointerIdRef.current = null;

        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }

        if (settingsRef.current.tool === 'eraser') {
          const batch = erasedBatchRef.current;
          erasedBatchRef.current = [];
          if (batch.length > 0) {
            historyRef.current.push({ type: 'erase-strokes', removed: batch });
            syncHistoryUi();
            settingsRef.current.onStrokesChange([...strokesRef.current]);
          }
          return;
        }

        const completed = activeStrokeRef.current;
        activeStrokeRef.current = null;
        clearActiveCanvas();

        if (!completed || cancelled) return;

        completed.bbox = computeBoundingBox(completed.points, completed.baseWidth + 4);
        const nextStrokes = [...strokesRef.current, completed];
        strokesRef.current = nextStrokes;
        historyRef.current.push({ type: 'add-stroke', stroke: completed });

        // Fast incremental draw directly onto committed layer without full page repaint
        const committedCtx = committedCanvasRef.current?.getContext('2d');
        if (committedCtx) {
          committedCtx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
          renderStroke(committedCtx, completed, settingsRef.current.theme);
        }

        syncHistoryUi();
        settingsRef.current.onStrokesChange(nextStrokes);
      };

      const handlePointerUp = (e: PointerEvent) => finishPointer(e, false);
      const handlePointerCancel = (e: PointerEvent) => finishPointer(e, true);
      const handleLostCapture = (e: PointerEvent) => finishPointer(e, false);

      canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
      canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerCancel);
      canvas.addEventListener('lostpointercapture', handleLostCapture);

      return () => {
        canvas.removeEventListener('touchstart', handleTouchStart);
        canvas.removeEventListener('touchmove', handleTouchMove);
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerCancel);
        canvas.removeEventListener('lostpointercapture', handleLostCapture);
        if (rafIdRef.current !== null) window.cancelAnimationFrame(rafIdRef.current);
        if (telemetryRafRef.current !== null) window.cancelAnimationFrame(telemetryRafRef.current);
      };
    }, [
      clearActiveCanvas,
      eraseAt,
      getCanvasPoint,
      pushTelemetryThrottled,
      scheduleActiveRender,
      setCapabilities,
      syncHistoryUi,
    ]);

    const touchAction = inputMode === 'pen-and-touch' ? 'none' : 'pan-x pan-y';
    const cursor = inputMode === 'pan' ? 'grab' : tool === 'eraser' ? 'cell' : 'crosshair';

    return (
      <div className="nx-page-frame" style={{ width, height }}>
        <canvas ref={bgCanvasRef} className="nx-canvas-layer" aria-hidden="true" />
        <canvas ref={committedCanvasRef} className="nx-canvas-layer" aria-hidden="true" />
        <canvas
          ref={activeCanvasRef}
          className="nx-canvas-layer nx-canvas-interactive"
          style={{ touchAction, cursor }}
          aria-label="NEXORA el yazısı tuvali"
        />
      </div>
    );
  }
);

import React, { useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { useAppStore } from '../../../stores/useAppStore';
import { useStylusStore } from '../../../stores/useStylusStore';
import type { PageTemplate } from '../../../types/notebook';
import { createId } from '../../../utils/id';
import { StylusCapabilityDetector } from '../capabilities/detector';
import type { StylusExtensionAdapters } from '../capabilities/types';
import { hitTestStroke } from './hitTest';
import { HistoryManager } from './history';
import {
  findStrokesInPolygon,
  translateStroke,
  unionBoundingBoxes,
  type Point2D,
} from './lasso';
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
  deleteSelected: () => void;
  clearSelection: () => void;
  replaceStrokes: (strokes: Stroke[]) => void;
}

interface StylusCanvasProps {
  pageId: string;
  width: number;
  height: number;
  template: PageTemplate;
  initialStrokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
  onSelectionChange?: (count: number) => void;
  transparentPaper?: boolean;
  disabled?: boolean;
  extensionAdapters?: StylusExtensionAdapters;
}

export const StylusCanvas = React.forwardRef<StylusCanvasHandle, StylusCanvasProps>(
  function StylusCanvas(
    {
      pageId,
      width,
      height,
      template,
      initialStrokes,
      onStrokesChange,
      onSelectionChange,
      transparentPaper = false,
      disabled = false,
      extensionAdapters,
    },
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

    const strokesRef = useRef<Stroke[]>(initialStrokes);
    const historyRef = useRef<HistoryManager>(new HistoryManager(100));
    const detectorRef = useRef<StylusCapabilityDetector>(new StylusCapabilityDetector());
    const activeStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const activePenPointerIdRef = useRef<number | null>(null);
    const erasedBatchRef = useRef<Array<{ stroke: Stroke; index: number }>>([]);
    const lassoPolygonRef = useRef<Point2D[]>([]);
    const selectedIdsRef = useRef<Set<string>>(new Set());
    const dragStateRef = useRef<{
      startX: number;
      startY: number;
      lastX: number;
      lastY: number;
      totalDx: number;
      totalDy: number;
    } | null>(null);

    const rafIdRef = useRef<number | null>(null);
    const telemetryRafRef = useRef<number | null>(null);
    const lastTelemetryPushRef = useRef<number>(0);
    const frameCounterRef = useRef<{ count: number; lastTs: number }>({ count: 0, lastTs: 0 });
    const dprRef = useRef<number>(1);
    const activePointersSetRef = useRef<Set<number>>(new Set());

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
      transparentPaper,
      disabled,
      onStrokesChange,
      onSelectionChange,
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
      transparentPaper,
      disabled,
      onStrokesChange,
      onSelectionChange,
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
      if (settingsRef.current.transparentPaper) {
        ctx.clearRect(0, 0, width, height);
      } else {
        renderPageTemplate(ctx, width, height, template, settingsRef.current.theme);
      }
    }, [width, height, template]);

    const redrawCommitted = useCallback(() => {
      const canvas = committedCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      renderStrokeList(ctx, width, height, strokesRef.current, settingsRef.current.theme);
    }, [width, height]);

    const renderActiveOverlay = useCallback(() => {
      const canvas = activeCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (activeStrokeRef.current) {
        renderStroke(ctx, activeStrokeRef.current, settingsRef.current.theme);
      }

      const polygon = lassoPolygonRef.current;
      if (polygon.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#2563EB';
        ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(polygon[0].x, polygon[0].y);
        for (let i = 1; i < polygon.length; i += 1) {
          ctx.lineTo(polygon[i].x, polygon[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (selectedIdsRef.current.size > 0) {
        const selectedStrokes = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id));
        const box = unionBoundingBoxes(selectedStrokes);
        if (box) {
          ctx.save();
          ctx.strokeStyle = '#2563EB';
          ctx.fillStyle = 'rgba(37, 99, 235, 0.06)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(box.minX - 6, box.minY - 6, box.maxX - box.minX + 12, box.maxY - box.minY + 12);
          ctx.fillRect(box.minX - 6, box.minY - 6, box.maxX - box.minX + 12, box.maxY - box.minY + 12);
          ctx.restore();
        }
      }
    }, [width, height]);

    const flushActiveStrokeRender = useCallback(() => {
      rafIdRef.current = null;
      renderActiveOverlay();

      const now = performance.now();
      const fc = frameCounterRef.current;
      if (fc.lastTs === 0) fc.lastTs = now;
      fc.count += 1;
      if (now - fc.lastTs >= 400) {
        const fps = Math.round((fc.count * 1000) / (now - fc.lastTs));
        detectorRef.current.setFps(fps);
        fc.count = 0;
        fc.lastTs = now;
      }
    }, [renderActiveOverlay]);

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
      renderActiveOverlay();
    }, [width, height, redrawTemplate, redrawCommitted, renderActiveOverlay]);

    useEffect(() => {
      setupCanvases();
    }, [setupCanvases]);

    useEffect(() => {
      redrawTemplate();
      redrawCommitted();
      renderActiveOverlay();
    }, [theme, template, transparentPaper, redrawTemplate, redrawCommitted, renderActiveOverlay]);

    useEffect(() => {
      strokesRef.current = initialStrokes;
      selectedIdsRef.current.clear();
      lassoPolygonRef.current = [];
      historyRef.current.clear();
      redrawCommitted();
      renderActiveOverlay();
      syncHistoryUi();
      settingsRef.current.onSelectionChange?.(0);
    }, [initialStrokes, pageId, redrawCommitted, renderActiveOverlay, syncHistoryUi]);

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
            selectedIdsRef.current.clear();
            redrawCommitted();
            renderActiveOverlay();
            syncHistoryUi();
            settingsRef.current.onSelectionChange?.(0);
            settingsRef.current.onStrokesChange(next);
          }
        },
        redo: () => {
          const next = historyRef.current.redo(strokesRef.current);
          if (next !== strokesRef.current) {
            strokesRef.current = next;
            selectedIdsRef.current.clear();
            redrawCommitted();
            renderActiveOverlay();
            syncHistoryUi();
            settingsRef.current.onSelectionChange?.(0);
            settingsRef.current.onStrokesChange(next);
          }
        },
        clearPage: () => {
          if (strokesRef.current.length === 0) return;
          historyRef.current.push({ type: 'clear-page', previous: [...strokesRef.current] });
          strokesRef.current = [];
          selectedIdsRef.current.clear();
          redrawCommitted();
          renderActiveOverlay();
          syncHistoryUi();
          settingsRef.current.onSelectionChange?.(0);
          settingsRef.current.onStrokesChange([]);
        },
        deleteSelected: () => {
          if (selectedIdsRef.current.size === 0) return;
          const removed: Array<{ stroke: Stroke; index: number }> = [];
          const survivors: Stroke[] = [];
          strokesRef.current.forEach((s, index) => {
            if (selectedIdsRef.current.has(s.id)) removed.push({ stroke: s, index });
            else survivors.push(s);
          });
          if (removed.length === 0) return;
          strokesRef.current = survivors;
          selectedIdsRef.current.clear();
          historyRef.current.push({ type: 'erase-strokes', removed });
          redrawCommitted();
          renderActiveOverlay();
          syncHistoryUi();
          settingsRef.current.onSelectionChange?.(0);
          settingsRef.current.onStrokesChange(survivors);
        },
        clearSelection: () => {
          selectedIdsRef.current.clear();
          lassoPolygonRef.current = [];
          renderActiveOverlay();
          settingsRef.current.onSelectionChange?.(0);
        },
        replaceStrokes: (strokes: Stroke[]) => {
          strokesRef.current = strokes;
          selectedIdsRef.current.clear();
          historyRef.current.clear();
          redrawCommitted();
          renderActiveOverlay();
          syncHistoryUi();
          settingsRef.current.onSelectionChange?.(0);
        },
      }),
      [redrawCommitted, renderActiveOverlay, syncHistoryUi]
    );

    const getCanvasPoint = useCallback(
      (clientX: number, clientY: number, e: PointerEvent): StrokePoint => {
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
      },
      [width, height]
    );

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
        const { inputMode: mode, disabled: isDisabled } = settingsRef.current;
        if (isDisabled || mode === 'pan') return false;
        if (pointerType === 'pen') return true;
        if (pointerType === 'mouse') return true;
        if (pointerType === 'touch') return mode === 'pen-and-touch';
        return false;
      };

      const handleTouchStart = (e: TouchEvent) => {
        const { inputMode: mode, palmRejection: rejectPalm, disabled: isDisabled } = settingsRef.current;
        if (isDisabled || mode === 'pan') return;

        let hasStylusTouch = false;
        for (let i = 0; i < e.touches.length; i += 1) {
          const t = e.touches[i] as WebKitTouch;
          if (t.touchType === 'stylus') {
            hasStylusTouch = true;
            break;
          }
        }

        if (mode === 'pen-and-touch' || hasStylusTouch) {
          if (e.cancelable) e.preventDefault();
        } else if (rejectPalm && activePenPointerIdRef.current !== null) {
          if (e.cancelable) e.preventDefault();
          detectorRef.current.incrementRejectedPalm();
          pushTelemetryThrottled();
        }
      };

      const handleTouchMove = (e: TouchEvent) => {
        const { inputMode: mode, palmRejection: rejectPalm, disabled: isDisabled } = settingsRef.current;
        if (isDisabled || mode === 'pan') return;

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

        if (e.pointerType === 'pen') activePenPointerIdRef.current = e.pointerId;

        if (!canDrawWithPointer(e.pointerType)) {
          if (rejectPalm && activePenPointerIdRef.current !== null && e.pointerType === 'touch') {
            detectorRef.current.incrementRejectedPalm();
            pushTelemetryThrottled();
          }
          return;
        }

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
          // Ignore synthetic events
        }

        const point = getCanvasPoint(e.clientX, e.clientY, e);

        if (activeTool === 'eraser') {
          erasedBatchRef.current = [];
          eraseAt(point.x, point.y);
          return;
        }

        if (activeTool === 'lasso') {
          // Check if tapping inside existing selection box to drag it
          if (selectedIdsRef.current.size > 0) {
            const selected = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id));
            const box = unionBoundingBoxes(selected);
            if (
              box &&
              point.x >= box.minX - 8 &&
              point.x <= box.maxX + 8 &&
              point.y >= box.minY - 8 &&
              point.y <= box.maxY + 8
            ) {
              dragStateRef.current = {
                startX: point.x,
                startY: point.y,
                lastX: point.x,
                lastY: point.y,
                totalDx: 0,
                totalDy: 0,
              };
              return;
            }
          }

          selectedIdsRef.current.clear();
          settingsRef.current.onSelectionChange?.(0);
          lassoPolygonRef.current = [{ x: point.x, y: point.y }];
          scheduleActiveRender();
          return;
        }

        // Clear any lingering lasso selection when starting to draw
        if (selectedIdsRef.current.size > 0) {
          selectedIdsRef.current.clear();
          settingsRef.current.onSelectionChange?.(0);
        }

        activeStrokeRef.current = {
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

        scheduleActiveRender();
      };

      const handlePointerMove = (e: PointerEvent) => {
        const coalesced =
          typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
        const samples = coalesced.length > 0 ? coalesced : [e];

        observeEvent(e, samples.length);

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

        if (settingsRef.current.tool === 'lasso') {
          const p = getCanvasPoint(e.clientX, e.clientY, e);
          if (dragStateRef.current) {
            const dx = p.x - dragStateRef.current.lastX;
            const dy = p.y - dragStateRef.current.lastY;
            dragStateRef.current.lastX = p.x;
            dragStateRef.current.lastY = p.y;
            dragStateRef.current.totalDx += dx;
            dragStateRef.current.totalDy += dy;
            if (dx !== 0 || dy !== 0) {
              strokesRef.current = strokesRef.current.map((s) =>
                selectedIdsRef.current.has(s.id) ? translateStroke(s, dx, dy) : s
              );
              redrawCommitted();
              scheduleActiveRender();
            }
          } else {
            lassoPolygonRef.current.push({ x: p.x, y: p.y });
            scheduleActiveRender();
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
        if (appended) scheduleActiveRender();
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

        if (settingsRef.current.tool === 'lasso') {
          if (dragStateRef.current) {
            const { totalDx, totalDy } = dragStateRef.current;
            dragStateRef.current = null;
            if (Math.abs(totalDx) > 0.5 || Math.abs(totalDy) > 0.5) {
              historyRef.current.push({
                type: 'move-strokes',
                ids: Array.from(selectedIdsRef.current),
                dx: totalDx,
                dy: totalDy,
              });
              syncHistoryUi();
              settingsRef.current.onStrokesChange([...strokesRef.current]);
            }
            renderActiveOverlay();
            return;
          }

          const polygon = lassoPolygonRef.current;
          lassoPolygonRef.current = [];
          const found = findStrokesInPolygon(strokesRef.current, polygon);
          selectedIdsRef.current = new Set(found);
          settingsRef.current.onSelectionChange?.(found.length);
          renderActiveOverlay();
          return;
        }

        const completed = activeStrokeRef.current;
        activeStrokeRef.current = null;
        renderActiveOverlay();

        if (!completed || cancelled) return;

        completed.bbox = computeBoundingBox(completed.points, completed.baseWidth + 4);
        const nextStrokes = [...strokesRef.current, completed];
        strokesRef.current = nextStrokes;
        historyRef.current.push({ type: 'add-stroke', stroke: completed });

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
      eraseAt,
      getCanvasPoint,
      pushTelemetryThrottled,
      redrawCommitted,
      renderActiveOverlay,
      scheduleActiveRender,
      setCapabilities,
      syncHistoryUi,
    ]);

    const touchAction = inputMode === 'pen-and-touch' ? 'none' : 'pan-x pan-y';
    const cursor =
      disabled
        ? 'default'
        : inputMode === 'pan'
          ? 'grab'
          : tool === 'eraser'
            ? 'cell'
            : tool === 'lasso'
              ? 'crosshair'
              : 'crosshair';

    return (
      <div
        className={transparentPaper ? '' : 'nx-page-frame'}
        style={{
          width,
          height,
          position: transparentPaper ? 'absolute' : 'relative',
          inset: transparentPaper ? 0 : undefined,
          pointerEvents: disabled ? 'none' : 'auto',
        }}
      >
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

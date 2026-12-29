import { describe, expect, it } from 'vitest';
import {
  computeBoundingBox,
  computeStrokeOpacity,
  computeStrokeWidth,
  shouldAcceptPoint,
} from '../smoothing';

describe('stylus smoothing helpers', () => {
  it('modulates fountain pen width strongly with pressure and smooths via EMA', () => {
    const light = computeStrokeWidth('fountain', 4, 0.15);
    const heavy = computeStrokeWidth('fountain', 4, 0.95);
    expect(heavy).toBeGreaterThan(light * 2);

    const smoothed = computeStrokeWidth('fountain', 4, 0.95, light);
    expect(smoothed).toBeGreaterThan(light);
    expect(smoothed).toBeLessThan(heavy);
  });

  it('keeps highlighter width nearly constant across pressures', () => {
    const light = computeStrokeWidth('highlighter', 18, 0.1);
    const heavy = computeStrokeWidth('highlighter', 18, 1.0);
    expect(heavy / light).toBeLessThan(1.15);
  });

  it('modulates pencil opacity with pressure', () => {
    const lightAlpha = computeStrokeOpacity('pencil', 0.8, 0.15);
    const heavyAlpha = computeStrokeOpacity('pencil', 0.8, 0.95);
    expect(heavyAlpha).toBeGreaterThan(lightAlpha);
  });

  it('filters micro-jitter points below threshold', () => {
    const p1 = { x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 1 };
    const close = { x: 10.2, y: 10.3, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 2 };
    const far = { x: 12, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 3 };

    expect(shouldAcceptPoint(undefined, p1)).toBe(true);
    expect(shouldAcceptPoint(p1, close, 0.8)).toBe(false);
    expect(shouldAcceptPoint(p1, far, 0.8)).toBe(true);
  });

  it('computes padded bounding box accurately', () => {
    const bbox = computeBoundingBox(
      [
        { x: 10, y: 50, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 1 },
        { x: 80, y: 20, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 2 },
        { x: 40, y: 90, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 3 },
      ],
      5
    );
    expect(bbox).toEqual({ minX: 5, minY: 15, maxX: 85, maxY: 95 });
  });
});

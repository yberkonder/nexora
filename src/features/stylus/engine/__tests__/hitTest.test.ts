import { describe, expect, it } from 'vitest';
import { hitTestStroke, pointToSegmentDistance } from '../hitTest';
import { computeBoundingBox } from '../smoothing';
import type { Stroke } from '../types';

function makeStroke(points: Array<[number, number]>): Stroke {
  const strokePoints = points.map(([x, y], idx) => ({
    x,
    y,
    pressure: 0.5,
    tiltX: 0,
    tiltY: 0,
    timestamp: idx,
  }));
  return {
    id: 'str_test',
    pageId: 'page_1',
    tool: 'fountain',
    color: '#0F1B2D',
    baseWidth: 4,
    opacity: 1,
    points: strokePoints,
    bbox: computeBoundingBox(strokePoints, 4),
    createdAt: 1,
  };
}

describe('hitTest', () => {
  it('computes exact distance to segment and endpoints', () => {
    expect(pointToSegmentDistance(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
    expect(pointToSegmentDistance(-3, 4, 0, 0, 10, 0)).toBeCloseTo(5);
    expect(pointToSegmentDistance(2, 2, 2, 2, 2, 2)).toBeCloseTo(0);
  });

  it('hits strokes inside eraser radius and rejects distant points via AABB', () => {
    const stroke = makeStroke([
      [10, 10],
      [110, 10],
    ]);

    expect(hitTestStroke(stroke, 60, 18, 12)).toBe(true);
    expect(hitTestStroke(stroke, 60, 80, 12)).toBe(false);
    expect(hitTestStroke(stroke, 500, 500, 12)).toBe(false);
  });
});

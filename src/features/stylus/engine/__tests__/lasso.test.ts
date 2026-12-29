import { describe, expect, it } from 'vitest';
import {
  findStrokesInPolygon,
  isPointInPolygon,
  translateStroke,
  unionBoundingBoxes,
} from '../lasso';
import { computeBoundingBox } from '../smoothing';
import type { Stroke } from '../types';

function makeStroke(id: string, points: Array<[number, number]>): Stroke {
  const pts = points.map(([x, y], i) => ({
    x,
    y,
    pressure: 0.5,
    tiltX: 0,
    tiltY: 0,
    timestamp: i,
  }));
  return {
    id,
    pageId: 'p1',
    tool: 'fountain',
    color: '#0F1B2D',
    baseWidth: 3,
    opacity: 1,
    points: pts,
    bbox: computeBoundingBox(pts, 4),
    createdAt: 1,
  };
}

describe('lasso helpers', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];

  it('detects point inside/outside polygon', () => {
    expect(isPointInPolygon({ x: 50, y: 50 }, square)).toBe(true);
    expect(isPointInPolygon({ x: 150, y: 50 }, square)).toBe(false);
    expect(isPointInPolygon({ x: 50, y: 50 }, [{ x: 0, y: 0 }, { x: 10, y: 10 }])).toBe(false);
  });

  it('selects only strokes intersecting lasso polygon and translates them', () => {
    const inside = makeStroke('in', [[20, 20], [40, 40]]);
    const outside = makeStroke('out', [[200, 200], [220, 220]]);

    const found = findStrokesInPolygon([inside, outside], square);
    expect(found).toEqual(['in']);

    const moved = translateStroke(inside, 15, -5);
    expect(moved.points[0].x).toBe(35);
    expect(moved.points[0].y).toBe(15);

    const union = unionBoundingBoxes([inside, outside]);
    expect(union).not.toBeNull();
    expect(union!.minX).toBe(16);
    expect(union!.maxX).toBe(224);
  });
});

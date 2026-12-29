import type { Stroke } from './types';

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }

  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;

  return Math.hypot(px - projX, py - projY);
}

/**
 * Fast AABB reject followed by exact point-to-segment distance check.
 */
export function hitTestStroke(
  stroke: Stroke,
  x: number,
  y: number,
  eraserRadius: number
): boolean {
  const threshold = eraserRadius + stroke.baseWidth * 0.65;
  const { bbox, points } = stroke;

  if (
    x < bbox.minX - threshold ||
    x > bbox.maxX + threshold ||
    y < bbox.minY - threshold ||
    y > bbox.maxY + threshold
  ) {
    return false;
  }

  if (points.length === 0) return false;
  if (points.length === 1) {
    return Math.hypot(x - points[0].x, y - points[0].y) <= threshold;
  }

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (pointToSegmentDistance(x, y, a.x, a.y, b.x, b.y) <= threshold) {
      return true;
    }
  }

  return false;
}

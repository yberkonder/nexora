import type { BoundingBox, DrawingTool, StrokePoint } from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes effective stroke width from tool character, base width, and pen pressure.
 * Uses exponential moving average (EMA) smoothing when prevWidth is provided so ink
 * transitions stay fluid without jitter.
 */
export function computeStrokeWidth(
  tool: DrawingTool,
  baseWidth: number,
  rawPressure: number,
  prevWidth?: number
): number {
  const pressure = rawPressure > 0 ? clamp(rawPressure, 0.05, 1) : 0.5;
  let target: number;

  switch (tool) {
    case 'fountain':
      // Expressive pressure modulation with gentle non-linear curve
      target = baseWidth * (0.35 + Math.pow(pressure, 0.85) * 1.35);
      break;
    case 'ballpoint':
      // Subtle modulation, crisp consistent feel
      target = baseWidth * (0.78 + pressure * 0.42);
      break;
    case 'pencil':
      // Responsive soft graphite stroke
      target = baseWidth * (0.55 + pressure * 0.9);
      break;
    case 'highlighter':
      // Flat chisel marker — nearly constant width
      target = baseWidth * (0.94 + pressure * 0.12);
      break;
  }

  if (prevWidth === undefined) {
    return target;
  }

  const smoothingFactor = tool === 'fountain' ? 0.38 : 0.48;
  return prevWidth + (target - prevWidth) * smoothingFactor;
}

/**
 * Computes per-segment opacity modulation (most noticeable for graphite pencil).
 */
export function computeStrokeOpacity(
  tool: DrawingTool,
  baseOpacity: number,
  rawPressure: number
): number {
  const pressure = rawPressure > 0 ? clamp(rawPressure, 0.1, 1) : 0.55;
  if (tool === 'pencil') {
    return clamp(baseOpacity * (0.45 + pressure * 0.65), 0.15, 1);
  }
  return clamp(baseOpacity, 0.05, 1);
}

/**
 * Filters noisy micro-jitter points while keeping intentional detail.
 */
export function shouldAcceptPoint(
  prev: StrokePoint | undefined,
  next: StrokePoint,
  minDistance = 0.8
): boolean {
  if (!prev) return true;
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  return dx * dx + dy * dy >= minDistance * minDistance;
}

/**
 * Fast Axis-Aligned Bounding Box (AABB) computation for stroke hit-testing & culling.
 */
export function computeBoundingBox(points: StrokePoint[], padding = 4): BoundingBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }

  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = points[0].x;
  let maxY = points[0].y;

  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  return {
    minX: minX - padding,
    minY: minY - padding,
    maxX: maxX + padding,
    maxY: maxY + padding,
  };
}

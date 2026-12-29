import { computeBoundingBox } from './smoothing';
import type { BoundingBox, Stroke } from './types';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Ray-casting algorithm for testing whether a point lies inside a polygon.
 */
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonBoundingBox(polygon: Point2D[]): BoundingBox {
  if (polygon.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = polygon[0].x;
  let minY = polygon[0].y;
  let maxX = polygon[0].x;
  let maxY = polygon[0].y;
  for (let i = 1; i < polygon.length; i += 1) {
    const p = polygon[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function boxesOverlap(a: BoundingBox, b: BoundingBox): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

/**
 * Returns IDs of strokes that have at least one point (or center) inside the lasso polygon.
 */
export function findStrokesInPolygon(strokes: Stroke[], polygon: Point2D[]): string[] {
  if (polygon.length < 3) return [];
  const polyBox = polygonBoundingBox(polygon);
  const selected: string[] = [];

  for (const stroke of strokes) {
    if (!boxesOverlap(stroke.bbox, polyBox)) continue;
    const step = Math.max(1, Math.floor(stroke.points.length / 20));
    let hit = false;
    for (let i = 0; i < stroke.points.length; i += step) {
      if (isPointInPolygon(stroke.points[i], polygon)) {
        hit = true;
        break;
      }
    }
    if (!hit && stroke.points.length > 0) {
      hit = isPointInPolygon(stroke.points[stroke.points.length - 1], polygon);
    }
    if (hit) selected.push(stroke.id);
  }

  return selected;
}

export function translateStroke(stroke: Stroke, dx: number, dy: number): Stroke {
  const points = stroke.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  return {
    ...stroke,
    points,
    bbox: computeBoundingBox(points, stroke.baseWidth + 4),
  };
}

export function unionBoundingBoxes(strokes: Stroke[]): BoundingBox | null {
  if (strokes.length === 0) return null;
  let minX = strokes[0].bbox.minX;
  let minY = strokes[0].bbox.minY;
  let maxX = strokes[0].bbox.maxX;
  let maxY = strokes[0].bbox.maxY;
  for (let i = 1; i < strokes.length; i += 1) {
    const b = strokes[i].bbox;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return { minX, minY, maxX, maxY };
}

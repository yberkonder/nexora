import type { PageTemplate } from '../../../types/notebook';
import type { ThemeMode } from '../../../types/navigation';
import { computeStrokeOpacity, computeStrokeWidth } from './smoothing';
import type { Stroke } from './types';

function readCssColor(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return value || fallback;
}

export function renderPageTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PageTemplate,
  theme: ThemeMode
): void {
  const paperBg = readCssColor('--nx-bg-paper', theme === 'dark' ? '#131F33' : '#FFFFFF');
  const lineColor = readCssColor('--nx-paper-line', theme === 'dark' ? '#213450' : '#DCE6F2');
  const dotColor = readCssColor('--nx-paper-dot', theme === 'dark' ? '#31496D' : '#BCCBE0');
  const marginColor = readCssColor('--nx-paper-margin', theme === 'dark' ? '#6E3841' : '#F2B8B5');

  ctx.save();
  ctx.fillStyle = paperBg;
  ctx.fillRect(0, 0, width, height);

  if (template === 'ruled') {
    const spacing = 34;
    const topOffset = 88;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = topOffset; y < height - 40; y += spacing) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // Subtle vertical margin line
    ctx.strokeStyle = marginColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(84.5, 0);
    ctx.lineTo(84.5, height);
    ctx.stroke();
  } else if (template === 'grid') {
    const step = 28;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (template === 'dotted') {
    const step = 28;
    ctx.fillStyle = dotColor;
    for (let y = step; y < height - step / 2; y += step) {
      for (let x = step; x < width - step / 2; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Renders a single stroke using smooth quadratic Bézier midpoints and variable width.
 * For highlighters on light paper, uses 'multiply' so underlying ink remains crisp.
 */
export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  theme: ThemeMode
): void {
  const { points, tool, color, baseWidth, opacity } = stroke;
  if (points.length === 0) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = tool === 'highlighter' ? 'butt' : 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (tool === 'highlighter') {
    ctx.globalCompositeOperation = theme === 'light' ? 'multiply' : 'screen';
    ctx.globalAlpha = theme === 'light' ? opacity : Math.min(opacity, 0.28);
    ctx.lineWidth = baseWidth;

    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, baseWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i += 1) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Variable-width ink & pencil rendering
  if (points.length === 1) {
    const p = points[0];
    const w = computeStrokeWidth(tool, baseWidth, p.pressure);
    ctx.globalAlpha = computeStrokeOpacity(tool, opacity, p.pressure);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  let prevWidth = computeStrokeWidth(tool, baseWidth, points[0].pressure);
  let prevMidX = points[0].x;
  let prevMidY = points[0].y;

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = i === points.length - 1 ? curr.x : (prev.x + curr.x) / 2;
    const midY = i === points.length - 1 ? curr.y : (prev.y + curr.y) / 2;
    const width = computeStrokeWidth(tool, baseWidth, curr.pressure, prevWidth);

    ctx.lineWidth = width;
    ctx.globalAlpha = computeStrokeOpacity(tool, opacity, curr.pressure);
    ctx.beginPath();
    ctx.moveTo(prevMidX, prevMidY);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.stroke();

    prevWidth = width;
    prevMidX = midX;
    prevMidY = midY;
  }

  ctx.restore();
}

export function renderStrokeList(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
  theme: ThemeMode
): void {
  ctx.clearRect(0, 0, width, height);
  for (let i = 0; i < strokes.length; i += 1) {
    renderStroke(ctx, strokes[i], theme);
  }
}

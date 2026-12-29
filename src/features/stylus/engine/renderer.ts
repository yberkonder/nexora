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
  const headingColor = readCssColor('--nx-text-muted', theme === 'dark' ? '#6C7F99' : '#76859B');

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
  } else if (template === 'cornell') {
    const cueX = Math.round(width * 0.28);
    const headerY = 92;
    const summaryY = Math.round(height * 0.82);

    ctx.strokeStyle = marginColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, headerY + 0.5);
    ctx.lineTo(width, headerY + 0.5);
    ctx.moveTo(cueX + 0.5, headerY);
    ctx.lineTo(cueX + 0.5, summaryY);
    ctx.moveTo(0, summaryY + 0.5);
    ctx.lineTo(width, summaryY + 0.5);
    ctx.stroke();

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = headerY + 34; y < summaryY - 12; y += 34) {
      ctx.moveTo(cueX + 12, y + 0.5);
      ctx.lineTo(width - 28, y + 0.5);
    }
    for (let y = summaryY + 48; y < height - 28; y += 32) {
      ctx.moveTo(28, y + 0.5);
      ctx.lineTo(width - 28, y + 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = headingColor;
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('KONU / TARİH', 28, 36);
    ctx.fillText('ANAHTAR KELİMELER / SORULAR', 28, headerY + 24);
    ctx.fillText('NOTLAR', cueX + 16, headerY + 24);
    ctx.fillText('ÖZET', 28, summaryY + 24);
  } else if (template === 'weekly-planner') {
    const days = ['PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ', 'PAZAR', 'HEDEF / NOTLAR'];
    const padX = 32;
    const padTop = 86;
    const cols = 2;
    const rows = 4;
    const gap = 16;
    const cellW = (width - padX * 2 - gap) / cols;
    const cellH = (height - padTop - 36 - gap * (rows - 1)) / rows;

    ctx.fillStyle = headingColor;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('HAFTALIK PLANLAYICI', padX, 52);

    days.forEach((label, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cellW + gap);
      const y = padTop + row * (cellH + gap);

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.fillStyle = headingColor;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(label, x + 12, y + 22);

      ctx.beginPath();
      for (let ly = y + 52; ly < y + cellH - 12; ly += 28) {
        ctx.moveTo(x + 12, ly + 0.5);
        ctx.lineTo(x + cellW - 12, ly + 0.5);
      }
      ctx.stroke();
    });
  } else if (template === 'daily-planner') {
    const padX = 34;
    const splitX = Math.round(width * 0.54);
    ctx.fillStyle = headingColor;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('GÜNLÜK PLANLAYICI', padX, 52);
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('SAATLİK PROGRAM', padX, 92);
    ctx.fillText('ÖNCELİKLER', splitX + 18, 92);
    ctx.fillText('YAPILACAKLAR', splitX + 18, 340);
    ctx.fillText('NOTLAR', splitX + 18, 720);

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 78);
    ctx.lineTo(splitX, height - 36);
    for (let hour = 7; hour <= 22; hour += 1) {
      const y = 114 + (hour - 7) * 66;
      ctx.moveTo(padX, y + 0.5);
      ctx.lineTo(splitX - 18, y + 0.5);
    }
    for (let y = 118; y < 300; y += 36) {
      ctx.moveTo(splitX + 18, y + 0.5);
      ctx.lineTo(width - padX, y + 0.5);
    }
    for (let y = 368; y < 680; y += 34) {
      ctx.moveTo(splitX + 18, y + 0.5);
      ctx.lineTo(width - padX, y + 0.5);
    }
    for (let y = 748; y < height - 36; y += 34) {
      ctx.moveTo(splitX + 18, y + 0.5);
      ctx.lineTo(width - padX, y + 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = headingColor;
    ctx.font = '500 11px ui-monospace, Menlo, monospace';
    for (let hour = 7; hour <= 22; hour += 1) {
      const y = 114 + (hour - 7) * 66;
      ctx.fillText(`${String(hour).padStart(2, '0')}:00`, padX, y - 6);
    }
  } else if (template === 'meeting-notes') {
    const padX = 36;
    ctx.fillStyle = headingColor;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('TOPLANTI NOTU', padX, 52);

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(padX, 74, width - padX * 2, 108);
    ctx.beginPath();
    ctx.moveTo(padX, 128);
    ctx.lineTo(width - padX, 128);
    ctx.moveTo(width / 2, 74);
    ctx.lineTo(width / 2, 128);
    ctx.stroke();

    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('BAŞLIK', padX + 12, 94);
    ctx.fillText('TARİH / KATILIMCILAR', width / 2 + 12, 94);
    ctx.fillText('GÜNDEM', padX + 12, 148);
    ctx.fillText('NOTLAR & KARARLAR', padX, 214);
    ctx.fillText('AKSİYON MADDELERİ', padX, Math.round(height * 0.74));

    ctx.beginPath();
    for (let y = 238; y < Math.round(height * 0.71); y += 34) {
      ctx.moveTo(padX, y + 0.5);
      ctx.lineTo(width - padX, y + 0.5);
    }
    for (let y = Math.round(height * 0.76) + 12; y < height - 40; y += 36) {
      ctx.rect(padX, y - 12, 14, 14);
      ctx.moveTo(padX + 26, y + 0.5);
      ctx.lineTo(width - padX, y + 0.5);
    }
    ctx.stroke();
  } else if (template === 'freeform') {
    const step = 48;
    ctx.fillStyle = dotColor;
    ctx.globalAlpha = 0.5;
    for (let y = step; y < height; y += step) {
      for (let x = step; x < width; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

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

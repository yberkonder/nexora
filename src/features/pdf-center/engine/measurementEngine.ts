import type {
  MeasurementUnit,
  PdfMeasurement,
  PdfScaleCalibration,
  PdfTechnicalSymbol,
} from '../../../types/pdf';
import { createId } from '../../../utils/id';

export interface TechnicalSymbolDef {
  key: string;
  glyph: string;
  label: string;
  category: 'GD&T' | 'Datum' | 'Yüzey' | 'Ölçü' | 'Kontrol';
}

export const TECHNICAL_SYMBOL_LIBRARY: TechnicalSymbolDef[] = [
  { key: 'flatness', glyph: '⏥', label: 'Düzlemsellik', category: 'GD&T' },
  { key: 'straightness', glyph: '—', label: 'Doğrusallık', category: 'GD&T' },
  { key: 'circularity', glyph: '○', label: 'Dairesellik', category: 'GD&T' },
  { key: 'cylindricity', glyph: '⌭', label: 'Silindiriklik', category: 'GD&T' },
  { key: 'parallelism', glyph: '∥', label: 'Paralellik', category: 'GD&T' },
  { key: 'perpendicularity', glyph: '⊥', label: 'Diklik', category: 'GD&T' },
  { key: 'concentricity', glyph: '◎', label: 'Eşmerkezlilik', category: 'GD&T' },
  { key: 'position', glyph: '⌖', label: 'Konum Toleransı', category: 'GD&T' },
  { key: 'runout', glyph: '↗', label: 'Salgı (Runout)', category: 'GD&T' },
  { key: 'datum-a', glyph: '△A', label: 'Datum A', category: 'Datum' },
  { key: 'datum-b', glyph: '△B', label: 'Datum B', category: 'Datum' },
  { key: 'roughness', glyph: '√Ra', label: 'Yüzey Pürüzlülüğü', category: 'Yüzey' },
  { key: 'diameter', glyph: 'Ø', label: 'Çap', category: 'Ölçü' },
  { key: 'radius', glyph: 'R', label: 'Yarıçap', category: 'Ölçü' },
  { key: 'centerline', glyph: '┼', label: 'Merkez Çizgisi', category: 'Ölçü' },
  { key: 'balloon', glyph: '①', label: 'Kontrol Balonu', category: 'Kontrol' },
];

export function calibrateScale(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  realDistance: number,
  unit: MeasurementUnit
): PdfScaleCalibration {
  const pxDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (pxDist <= 0.5) {
    throw new Error('Kalibrasyon noktaları birbirine çok yakın.');
  }
  if (!Number.isFinite(realDistance) || realDistance <= 0) {
    throw new Error('Geçerli bir pozitif gerçek mesafe girin.');
  }
  return {
    p1,
    p2,
    realDistance,
    unit,
    pixelsPerUnit: pxDist / realDistance,
    calibratedAt: Date.now(),
  };
}

function assertCalibrated(cal: PdfScaleCalibration | undefined): PdfScaleCalibration {
  if (!cal || !Number.isFinite(cal.pixelsPerUnit) || cal.pixelsPerUnit <= 0) {
    throw new Error('Ölçüm için önce bu sayfada iki nokta ile ölçek kalibrasyonu yapılmalıdır.');
  }
  return cal;
}

export function measureDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  cal: PdfScaleCalibration | undefined,
  color = '#DC2626'
): PdfMeasurement {
  const c = assertCalibrated(cal);
  const px = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const val = Number((px / c.pixelsPerUnit).toFixed(2));
  return {
    id: createId('msr'),
    kind: 'distance',
    points: [p1, p2],
    value: val,
    unit: c.unit,
    label: `${val} ${c.unit}`,
    color,
    layerId: 'layer-measurements',
  };
}

export function measureDiameterRadius(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  kind: 'diameter' | 'radius',
  cal: PdfScaleCalibration | undefined,
  color = '#2563EB'
): PdfMeasurement {
  const c = assertCalibrated(cal);
  const px = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const raw = px / c.pixelsPerUnit;
  const val = Number((kind === 'diameter' ? raw : raw / 2).toFixed(2));
  const prefix = kind === 'diameter' ? 'Ø' : 'R';
  return {
    id: createId('msr'),
    kind,
    points: [p1, p2],
    value: val,
    unit: c.unit,
    label: `${prefix}${val} ${c.unit}`,
    color,
    layerId: 'layer-measurements',
  };
}

export function measureAngleDegrees(
  p1: { x: number; y: number },
  vertex: { x: number; y: number },
  p2: { x: number; y: number },
  color = '#0D9488'
): PdfMeasurement {
  const v1x = p1.x - vertex.x;
  const v1y = p1.y - vertex.y;
  const v2x = p2.x - vertex.x;
  const v2y = p2.y - vertex.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  const cos = mag > 0 ? Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag)) : 1;
  const deg = Number(((Math.acos(cos) * 180) / Math.PI).toFixed(1));
  return {
    id: createId('msr'),
    kind: 'angle',
    points: [p1, vertex, p2],
    value: deg,
    unit: '°',
    label: `${deg}°`,
    color,
    layerId: 'layer-measurements',
  };
}

/**
 * Shoelace formula for polygon area + perimeter using calibrated pixelsPerUnit.
 */
export function measurePolygonAreaPerimeter(
  points: Array<{ x: number; y: number }>,
  cal: PdfScaleCalibration | undefined,
  mode: 'area' | 'perimeter' = 'area',
  color = '#7C3AED'
): PdfMeasurement {
  const c = assertCalibrated(cal);
  if (points.length < 3) {
    throw new Error('Alan/çevre hesabı için en az 3 nokta gerekir.');
  }

  let areaPx = 0;
  let perimPx = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    areaPx += a.x * b.y - b.x * a.y;
    perimPx += Math.hypot(b.x - a.x, b.y - a.y);
  }

  const area = Number((Math.abs(areaPx) / 2 / (c.pixelsPerUnit * c.pixelsPerUnit)).toFixed(2));
  const perim = Number((perimPx / c.pixelsPerUnit).toFixed(2));

  if (mode === 'perimeter') {
    return {
      id: createId('msr'),
      kind: 'perimeter',
      points,
      value: perim,
      unit: c.unit,
      label: `Çevre: ${perim} ${c.unit}`,
      color,
      layerId: 'layer-measurements',
    };
  }

  return {
    id: createId('msr'),
    kind: 'area',
    points,
    value: area,
    unit: `${c.unit}²`,
    label: `${area} ${c.unit}²`,
    color,
    layerId: 'layer-measurements',
  };
}

export function buildTechnicalInspectionReport(
  pdfTitle: string,
  pageNumber: number,
  calibration: PdfScaleCalibration | undefined,
  measurements: PdfMeasurement[],
  symbols: PdfTechnicalSymbol[]
): string {
  const lines = [
    `# Teknik İnceleme Raporu — ${pdfTitle}`,
    `**Sayfa:** ${pageNumber}`,
    `**Tarih:** ${new Date().toLocaleDateString('tr-TR')}`,
    calibration
      ? `**Ölçek Kalibrasyonu:** 1 ${calibration.unit} = ${calibration.pixelsPerUnit.toFixed(2)} px`
      : '**Ölçek Kalibrasyonu:** Yapılmadı (uyarı: yalnızca açı ölçümleri kesindir)',
    '',
    '## Ölçümler',
  ];

  if (measurements.length === 0) {
    lines.push('- Ölçüm kaydı bulunmuyor.');
  } else {
    lines.push('| # | Tür | Değer | Birim |', '| --- | --- | --- | --- |');
    measurements.forEach((m, i) => {
      lines.push(`| ${i + 1} | ${m.kind} | ${m.value} | ${m.unit} |`);
    });
  }

  lines.push('', '## Teknik Semboller & Kontrol Notları');
  if (symbols.length === 0) {
    lines.push('- Sembol kaydı bulunmuyor.');
  } else {
    symbols.forEach((s, i) => {
      lines.push(`- **${i + 1}. ${s.glyph} ${s.label}**: ${s.note || '—'}`);
    });
  }

  return lines.join('\n');
}

export type DrawingTool = 'fountain' | 'ballpoint' | 'pencil' | 'highlighter';
export type StrokeTool = DrawingTool | 'eraser' | 'lasso';
export type InputMode = 'pencil-only' | 'pen-and-touch' | 'pan';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  timestamp: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Stroke {
  id: string;
  pageId: string;
  tool: DrawingTool;
  color: string;
  baseWidth: number;
  opacity: number;
  points: StrokePoint[];
  bbox: BoundingBox;
  createdAt: number;
}

export const INK_COLORS = [
  { id: 'navy', label: 'Koyu Lacivert', value: '#0F1B2D' },
  { id: 'blue', label: 'NEXORA Mavi', value: '#2563EB' },
  { id: 'ice', label: 'Buz Mavisi', value: '#0EA5E9' },
  { id: 'graphite', label: 'Grafit', value: '#475569' },
  { id: 'crimson', label: 'Bordo', value: '#BE123C' },
  { id: 'amber', label: 'Fosfor Sarı', value: '#FACC15' },
  { id: 'teal', label: 'Zümrüt', value: '#0D9488' },
] as const;

export const DEFAULT_TOOL_CONFIG: Record<DrawingTool, { width: number; opacity: number }> = {
  fountain: { width: 3.2, opacity: 0.96 },
  ballpoint: { width: 2.2, opacity: 1 },
  pencil: { width: 2.6, opacity: 0.72 },
  highlighter: { width: 18, opacity: 0.34 },
};

import { describe, expect, it } from 'vitest';
import { HistoryManager } from '../history';
import type { Stroke } from '../types';

function makeStroke(id: string): Stroke {
  return {
    id,
    pageId: 'p1',
    tool: 'ballpoint',
    color: '#0F1B2D',
    baseWidth: 2,
    opacity: 1,
    points: [{ x: 0, y: 0, pressure: 0.5, tiltX: 0, tiltY: 0, timestamp: 1 }],
    bbox: { minX: -2, minY: -2, maxX: 2, maxY: 2 },
    createdAt: 1,
  };
}

describe('HistoryManager', () => {
  it('undoes and redoes add-stroke entries', () => {
    const history = new HistoryManager(10);
    const s1 = makeStroke('s1');
    const s2 = makeStroke('s2');

    let strokes: Stroke[] = [s1];
    history.push({ type: 'add-stroke', stroke: s1 });
    strokes = [s1, s2];
    history.push({ type: 'add-stroke', stroke: s2 });

    expect(history.canUndo()).toBe(true);
    strokes = history.undo(strokes);
    expect(strokes.map((s) => s.id)).toEqual(['s1']);

    expect(history.canRedo()).toBe(true);
    strokes = history.redo(strokes);
    expect(strokes.map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('restores erased strokes at their original indices', () => {
    const history = new HistoryManager(10);
    const s1 = makeStroke('s1');
    const s2 = makeStroke('s2');
    const s3 = makeStroke('s3');

    let strokes = [s1, s3];
    history.push({ type: 'erase-strokes', removed: [{ stroke: s2, index: 1 }] });

    strokes = history.undo(strokes);
    expect(strokes.map((s) => s.id)).toEqual(['s1', 's2', 's3']);

    strokes = history.redo(strokes);
    expect(strokes.map((s) => s.id)).toEqual(['s1', 's3']);
  });

  it('handles clear-page undo/redo and bounds history depth', () => {
    const history = new HistoryManager(2);
    const s1 = makeStroke('s1');
    const s2 = makeStroke('s2');
    const s3 = makeStroke('s3');

    history.push({ type: 'add-stroke', stroke: s1 });
    history.push({ type: 'add-stroke', stroke: s2 });
    history.push({ type: 'add-stroke', stroke: s3 });

    let strokes = [s1, s2, s3];
    strokes = history.undo(strokes);
    strokes = history.undo(strokes);
    expect(history.canUndo()).toBe(false);

    history.push({ type: 'clear-page', previous: [s1] });
    strokes = [];
    strokes = history.undo(strokes);
    expect(strokes.map((s) => s.id)).toEqual(['s1']);
  });
});

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Stroke } from '../../../features/stylus/engine/types';
import { resetDbConnection } from '../db';
import { clearPageStrokes, loadPageStrokes, savePageStrokes } from '../strokeRepository';

function makeStroke(id: string, pageId: string, createdAt: number): Stroke {
  return {
    id,
    pageId,
    tool: 'fountain',
    color: '#0F1B2D',
    baseWidth: 3,
    opacity: 0.95,
    points: [
      { x: 10, y: 10, pressure: 0.4, tiltX: 5, tiltY: 0, timestamp: createdAt },
      { x: 30, y: 20, pressure: 0.7, tiltX: 8, tiltY: 2, timestamp: createdAt + 10 },
    ],
    bbox: { minX: 6, minY: 6, maxX: 34, maxY: 24 },
    createdAt,
  };
}

describe('strokeRepository (IndexedDB)', () => {
  beforeEach(async () => {
    await resetDbConnection();
    await clearPageStrokes('page-a');
    await clearPageStrokes('page-b');
  });

  it('saves and loads strokes isolated by pageId in chronological order', async () => {
    const s1 = makeStroke('s1', 'page-a', 100);
    const s2 = makeStroke('s2', 'page-a', 200);
    const other = makeStroke('s3', 'page-b', 150);

    await savePageStrokes('page-a', [s2, s1]);
    await savePageStrokes('page-b', [other]);

    const loadedA = await loadPageStrokes('page-a');
    const loadedB = await loadPageStrokes('page-b');

    expect(loadedA.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(loadedB.map((s) => s.id)).toEqual(['s3']);
  });

  it('atomically replaces deleted strokes when saving updated page list', async () => {
    const s1 = makeStroke('s1', 'page-a', 100);
    const s2 = makeStroke('s2', 'page-a', 200);

    await savePageStrokes('page-a', [s1, s2]);
    await savePageStrokes('page-a', [s2]);

    const loaded = await loadPageStrokes('page-a');
    expect(loaded.map((s) => s.id)).toEqual(['s2']);

    await clearPageStrokes('page-a');
    expect(await loadPageStrokes('page-a')).toEqual([]);
  });
});

import { translateStroke } from './lasso';
import type { Stroke } from './types';

export type HistoryEntry =
  | { type: 'add-stroke'; stroke: Stroke }
  | { type: 'erase-strokes'; removed: Array<{ stroke: Stroke; index: number }> }
  | { type: 'move-strokes'; ids: string[]; dx: number; dy: number }
  | { type: 'clear-page'; previous: Stroke[] };

export class HistoryManager {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private readonly maxDepth: number;

  constructor(maxDepth = 100) {
    this.maxDepth = maxDepth;
  }

  public push(entry: HistoryEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(currentStrokes: Stroke[]): Stroke[] {
    const entry = this.undoStack.pop();
    if (!entry) return currentStrokes;

    this.redoStack.push(entry);

    switch (entry.type) {
      case 'add-stroke':
        return currentStrokes.filter((s) => s.id !== entry.stroke.id);

      case 'erase-strokes': {
        const next = [...currentStrokes];
        const sorted = [...entry.removed].sort((a, b) => a.index - b.index);
        for (const item of sorted) {
          const insertAt = Math.min(Math.max(item.index, 0), next.length);
          next.splice(insertAt, 0, item.stroke);
        }
        return next;
      }

      case 'move-strokes': {
        const idSet = new Set(entry.ids);
        return currentStrokes.map((s) =>
          idSet.has(s.id) ? translateStroke(s, -entry.dx, -entry.dy) : s
        );
      }

      case 'clear-page':
        return [...entry.previous];
    }
  }

  public redo(currentStrokes: Stroke[]): Stroke[] {
    const entry = this.redoStack.pop();
    if (!entry) return currentStrokes;

    this.undoStack.push(entry);

    switch (entry.type) {
      case 'add-stroke':
        return [...currentStrokes, entry.stroke];

      case 'erase-strokes': {
        const removedIds = new Set(entry.removed.map((item) => item.stroke.id));
        return currentStrokes.filter((s) => !removedIds.has(s.id));
      }

      case 'move-strokes': {
        const idSet = new Set(entry.ids);
        return currentStrokes.map((s) =>
          idSet.has(s.id) ? translateStroke(s, entry.dx, entry.dy) : s
        );
      }

      case 'clear-page':
        return [];
    }
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}

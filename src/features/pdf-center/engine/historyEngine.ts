import type { PdfPageAnnotation } from '../../../types/pdf';
import { createId } from '../../../utils/id';

export interface HistoryRevision {
  id: string;
  label: string;
  timestamp: number;
  snapshot: string;
}

export interface HistoryCheckpoint {
  id: string;
  label: string;
  timestamp: number;
  snapshot: string;
}

/**
 * Operation/snapshot-based history engine for PDF annotations & edits.
 * Never duplicates raw PDF binary bytes — keeps memory lean on iPad Air 4.
 */
export class PdfHistoryEngine {
  private revisions: HistoryRevision[] = [];
  private cursor = -1;
  private checkpoints: HistoryCheckpoint[] = [];
  private readonly maxDepth: number;

  constructor(maxDepth = 60) {
    this.maxDepth = maxDepth;
  }

  public init(initial: PdfPageAnnotation, label = 'Başlangıç'): void {
    const snap = JSON.stringify(initial);
    this.revisions = [{ id: createId('rev'), label, timestamp: Date.now(), snapshot: snap }];
    this.cursor = 0;
  }

  public push(state: PdfPageAnnotation, label: string): void {
    const snap = JSON.stringify(state);
    if (this.cursor >= 0 && this.revisions[this.cursor]?.snapshot === snap) return;

    if (this.cursor < this.revisions.length - 1) {
      this.revisions = this.revisions.slice(0, this.cursor + 1);
    }
    this.revisions.push({ id: createId('rev'), label, timestamp: Date.now(), snapshot: snap });
    if (this.revisions.length > this.maxDepth) {
      this.revisions.shift();
    }
    this.cursor = this.revisions.length - 1;
  }

  public canUndo(): boolean {
    return this.cursor > 0;
  }

  public canRedo(): boolean {
    return this.cursor >= 0 && this.cursor < this.revisions.length - 1;
  }

  public undo(): PdfPageAnnotation | null {
    if (!this.canUndo()) return null;
    this.cursor -= 1;
    return JSON.parse(this.revisions[this.cursor].snapshot) as PdfPageAnnotation;
  }

  public redo(): PdfPageAnnotation | null {
    if (!this.canRedo()) return null;
    this.cursor += 1;
    return JSON.parse(this.revisions[this.cursor].snapshot) as PdfPageAnnotation;
  }

  public jumpTo(index: number): PdfPageAnnotation | null {
    if (index < 0 || index >= this.revisions.length) return null;
    this.cursor = index;
    return JSON.parse(this.revisions[this.cursor].snapshot) as PdfPageAnnotation;
  }

  public getCursor(): number {
    return this.cursor;
  }

  public listEntries(): Array<{ id: string; label: string; timestamp: number; isCurrent: boolean }> {
    return this.revisions.map((r, idx) => ({
      id: r.id,
      label: r.label,
      timestamp: r.timestamp,
      isCurrent: idx === this.cursor,
    }));
  }

  public createCheckpoint(state: PdfPageAnnotation, label: string): HistoryCheckpoint {
    const cp: HistoryCheckpoint = {
      id: createId('cp'),
      label: label.trim() || `Kayıt Noktası ${this.checkpoints.length + 1}`,
      timestamp: Date.now(),
      snapshot: JSON.stringify(state),
    };
    this.checkpoints.unshift(cp);
    return cp;
  }

  public listCheckpoints(): Array<{ id: string; label: string; timestamp: number }> {
    return this.checkpoints.map((c) => ({ id: c.id, label: c.label, timestamp: c.timestamp }));
  }

  public restoreCheckpoint(id: string): PdfPageAnnotation | null {
    const found = this.checkpoints.find((c) => c.id === id);
    if (!found) return null;
    const state = JSON.parse(found.snapshot) as PdfPageAnnotation;
    this.push(state, `Geri Yüklendi: ${found.label}`);
    return state;
  }
}

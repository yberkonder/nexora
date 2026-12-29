import { createId } from '../../../utils/id';

export interface EditableBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
}

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export function alignObjects<T extends EditableBox>(
  items: T[],
  selectedIds: string[],
  mode: AlignMode
): T[] {
  const idSet = new Set(selectedIds);
  const targets = items.filter((i) => idSet.has(i.id) && !i.locked);
  if (targets.length < 2) return items;

  const minX = Math.min(...targets.map((t) => t.x));
  const maxX = Math.max(...targets.map((t) => t.x + t.width));
  const minY = Math.min(...targets.map((t) => t.y));
  const maxY = Math.max(...targets.map((t) => t.y + t.height));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  return items.map((item) => {
    if (!idSet.has(item.id) || item.locked) return item;
    switch (mode) {
      case 'left':
        return { ...item, x: minX };
      case 'right':
        return { ...item, x: maxX - item.width };
      case 'center-x':
        return { ...item, x: midX - item.width / 2 };
      case 'top':
        return { ...item, y: minY };
      case 'bottom':
        return { ...item, y: maxY - item.height };
      case 'center-y':
        return { ...item, y: midY - item.height / 2 };
    }
  });
}

export function distributeObjects<T extends EditableBox>(
  items: T[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical'
): T[] {
  const idSet = new Set(selectedIds);
  const targets = items.filter((i) => idSet.has(i.id) && !i.locked);
  if (targets.length < 3) return items;

  const sorted = [...targets].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const posMap = new Map<string, number>();

  if (axis === 'horizontal') {
    const span = last.x - first.x;
    const step = span / (sorted.length - 1);
    sorted.forEach((t, i) => posMap.set(t.id, first.x + step * i));
    return items.map((item) => (posMap.has(item.id) ? { ...item, x: posMap.get(item.id)! } : item));
  }

  const span = last.y - first.y;
  const step = span / (sorted.length - 1);
  sorted.forEach((t, i) => posMap.set(t.id, first.y + step * i));
  return items.map((item) => (posMap.has(item.id) ? { ...item, y: posMap.get(item.id)! } : item));
}

export function reorderZIndex<T extends EditableBox>(
  items: T[],
  id: string,
  direction: 'front' | 'back'
): T[] {
  const maxZ = items.reduce((m, i) => Math.max(m, i.zIndex ?? 0), 0);
  const minZ = items.reduce((m, i) => Math.min(m, i.zIndex ?? 0), 0);
  return items.map((item) =>
    item.id === id ? { ...item, zIndex: direction === 'front' ? maxZ + 1 : minZ - 1 } : item
  );
}

export function groupObjects<T extends EditableBox>(items: T[], selectedIds: string[]): { items: T[]; groupId: string } {
  const groupId = createId('grp');
  const idSet = new Set(selectedIds);
  return {
    groupId,
    items: items.map((i) => (idSet.has(i.id) ? { ...i, groupId } : i)),
  };
}

export function ungroupObjects<T extends EditableBox>(items: T[], groupId: string): T[] {
  return items.map((i) => (i.groupId === groupId ? { ...i, groupId: undefined } : i));
}

export function toggleLockObjects<T extends EditableBox>(items: T[], ids: string[]): T[] {
  const idSet = new Set(ids);
  return items.map((i) => (idSet.has(i.id) ? { ...i, locked: !i.locked } : i));
}

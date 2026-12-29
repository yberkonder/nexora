import type { WorkspacePreset } from '../../types/workspace';
import { getDb } from './db';

const LAST_WORKSPACE_KEY = '__last_workspace__';

export async function listWorkspacePresets(): Promise<WorkspacePreset[]> {
  const db = await getDb();
  const all = await db.getAll('workspaces');
  return all
    .filter((item) => item.id !== LAST_WORKSPACE_KEY)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveWorkspacePreset(preset: WorkspacePreset): Promise<WorkspacePreset> {
  const db = await getDb();
  const updated: WorkspacePreset = { ...preset, updatedAt: Date.now() };
  await db.put('workspaces', updated);
  return updated;
}

export async function deleteWorkspacePreset(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('workspaces', id);
}

export async function saveLastWorkspaceState(
  state: Omit<WorkspacePreset, 'id' | 'name' | 'category' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.put('workspaces', {
    id: LAST_WORKSPACE_KEY,
    name: 'Son Çalışma Alanı',
    category: 'Genel Notlar',
    ...state,
    createdAt: now,
    updatedAt: now,
  });
}

export async function loadLastWorkspaceState(): Promise<WorkspacePreset | null> {
  const db = await getDb();
  const found = await db.get('workspaces', LAST_WORKSPACE_KEY);
  return found ?? null;
}

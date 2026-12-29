import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from '../db';
import {
  deleteWorkspacePreset,
  listWorkspacePresets,
  loadLastWorkspaceState,
  saveLastWorkspaceState,
  saveWorkspacePreset,
} from '../workspaceRepository';

describe('workspaceRepository (IndexedDB v3)', () => {
  beforeEach(async () => {
    await resetDbConnection();
  });

  it('saves, lists, and deletes workspace presets separately from last session state', async () => {
    await saveLastWorkspaceState({
      layout: 'split',
      splitRatio: 0.45,
      panes: [
        { id: 'pane-left', tabIds: ['t1'], activeTabId: 't1' },
        { id: 'pane-right', tabIds: ['t2'], activeTabId: 't2' },
      ],
      tabs: [
        { id: 't1', docType: 'pdf', docId: 'p1', title: 'CNC.pdf', pageNumber: 3, zoom: 1.1, rotation: 0, lastOpenedAt: 10 },
        { id: 't2', docType: 'notebook', docId: 'n1', title: 'Mühendislik', pageNumber: 1, zoom: 1, rotation: 0, lastOpenedAt: 11 },
      ],
    });

    const last = await loadLastWorkspaceState();
    expect(last?.splitRatio).toBeCloseTo(0.45);
    expect(last?.tabs).toHaveLength(2);

    await saveWorkspacePreset({
      id: 'ws_cnc',
      name: 'CNC Çalışma Alanı',
      category: 'CNC Çalışma Alanı',
      layout: 'split',
      splitRatio: 0.5,
      panes: last!.panes,
      tabs: last!.tabs,
      createdAt: 100,
      updatedAt: 100,
    });

    const presets = await listWorkspacePresets();
    expect(presets.map((p) => p.id)).toContain('ws_cnc');
    expect(presets.map((p) => p.id)).not.toContain('__last_workspace__');

    await deleteWorkspacePreset('ws_cnc');
    expect((await listWorkspacePresets()).map((p) => p.id)).not.toContain('ws_cnc');
  });
});

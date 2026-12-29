import { describe, expect, it } from 'vitest';
import { GoogleDriveProvider, mapDriveHttpError } from '../googleDriveProvider';
import { hasRemoteFileUpdated } from '../types';

describe('GoogleDriveProvider', () => {
  it('requires configuration before connecting and never fakes connection', async () => {
    const provider = new GoogleDriveProvider();
    expect(provider.isConfigured()).toBe(false);
    expect(provider.isConnected()).toBe(false);
    await expect(provider.connect()).rejects.toThrow(/OAuth Client ID/i);
  });

  it('detects remote Drive file modifications accurately', () => {
    expect(hasRemoteFileUpdated('2026-01-01T10:00:00.000Z', '2026-01-02T10:00:00.000Z')).toBe(true);
    expect(hasRemoteFileUpdated('2026-01-02T10:00:00.000Z', '2026-01-02T10:00:00.000Z')).toBe(false);
    expect(hasRemoteFileUpdated('2026-01-03T10:00:00.000Z', '2026-01-02T10:00:00.000Z')).toBe(false);
  });

  it('maps Drive HTTP errors to clear Turkish user messages', () => {
    expect(mapDriveHttpError(401).message).toMatch(/oturumunuz sona erdi/i);
    expect(mapDriveHttpError(403, 'kitap.pdf').message).toMatch(/erişim izni/i);
    expect(mapDriveHttpError(404, 'kitap.pdf').message).toMatch(/bulunamadı/i);
  });
});

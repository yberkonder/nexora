import { googleDriveProvider } from './googleDriveProvider';
import type { CloudProviderId, CloudStorageProvider } from './types';

const registry = new Map<CloudProviderId, CloudStorageProvider>([
  ['google-drive', googleDriveProvider],
]);

export function getCloudStorageProvider(id: CloudProviderId): CloudStorageProvider | undefined {
  return registry.get(id);
}

export function listCloudStorageProviders(): CloudStorageProvider[] {
  return Array.from(registry.values());
}

export { googleDriveProvider };
export type { CloudFileMeta, CloudProviderId, CloudStorageProvider } from './types';
export { hasRemoteFileUpdated } from './types';

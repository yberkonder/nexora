export type CloudProviderId = 'google-drive' | 'icloud-drive';

export interface CloudFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  modifiedTime: string;
  provider: CloudProviderId;
}

export interface CloudStorageProvider {
  readonly id: CloudProviderId;
  readonly label: string;
  isConfigured(): boolean;
  isConnected(): boolean;
  connect(): Promise<void>;
  disconnect(): void;
  pickPdfFiles(): Promise<CloudFileMeta[]>;
  getFileMetadata(fileId: string): Promise<CloudFileMeta>;
  downloadFile(fileId: string, onProgress?: (loaded: number, total: number) => void): Promise<ArrayBuffer>;
  backupAnnotations(fileId: string, payloadJson: string): Promise<string>;
  restoreAnnotations(fileId: string): Promise<string | null>;
}

export function hasRemoteFileUpdated(
  storedModifiedTime: string | undefined,
  remoteModifiedTime: string
): boolean {
  if (!storedModifiedTime) return false;
  return new Date(remoteModifiedTime).getTime() > new Date(storedModifiedTime).getTime();
}

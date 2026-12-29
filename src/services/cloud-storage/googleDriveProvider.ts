import type { CloudFileMeta, CloudStorageProvider } from './types';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GooglePickerDoc {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  lastEditedUtc?: number;
}

interface GooglePickerData {
  action: string;
  docs?: GooglePickerDoc[];
}

interface GooglePickerBuilderInstance {
  addView: (view: unknown) => GooglePickerBuilderInstance;
  setOAuthToken: (token: string) => GooglePickerBuilderInstance;
  setDeveloperKey: (key: string) => GooglePickerBuilderInstance;
  enableFeature: (feature: string) => GooglePickerBuilderInstance;
  setCallback: (cb: (data: GooglePickerData) => void) => GooglePickerBuilderInstance;
  build: () => { setVisible: (visible: boolean) => void };
}

interface GoogleWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GoogleTokenResponse) => void;
          error_callback?: (err: { type?: string }) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        revoke?: (token: string, done?: () => void) => void;
      };
    };
    picker?: {
      ViewId: { DOCS: string };
      Action: { PICKED: string; CANCEL: string };
      Feature: { MULTISELECT_ENABLED: string };
      DocsView: new (viewId: string) => {
        setIncludeFolders: (v: boolean) => unknown;
        setMimeTypes: (types: string) => unknown;
      };
      PickerBuilder: new () => GooglePickerBuilderInstance;
    };
  };
  gapi?: {
    load: (api: string, cb: () => void) => void;
  };
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Google SDK yüklenemedi: ${src}`));
    document.head.appendChild(script);
  });
}

export function mapDriveHttpError(status: number, fileName?: string): Error {
  const label = fileName ? `"${fileName}"` : 'Dosya';
  if (status === 401) {
    return new Error('Google Drive oturumunuz sona erdi. Lütfen tekrar bağlanın.');
  }
  if (status === 403) {
    return new Error(`${label} için Google Drive erişim izni kaldırıldı veya yetersiz.`);
  }
  if (status === 404) {
    return new Error(`${label} Google Drive üzerinde bulunamadı veya silindi.`);
  }
  return new Error(`Google Drive isteği başarısız oldu (HTTP ${status}).`);
}

export class GoogleDriveProvider implements CloudStorageProvider {
  public readonly id = 'google-drive' as const;
  public readonly label = 'Google Drive';

  private clientId = '';
  private pickerApiKey = '';
  private accessToken: string | null = null;
  private expiresAt = 0;

  public configure(clientId: string, pickerApiKey: string): void {
    this.clientId = clientId.trim();
    this.pickerApiKey = pickerApiKey.trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.clientId && this.pickerApiKey);
  }

  public isConnected(): boolean {
    return Boolean(this.accessToken && Date.now() < this.expiresAt);
  }

  private assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new Error(
        'Google Drive ayarları eksik. Lütfen Settings bölümünden OAuth Client ID ve Picker API Key girin.'
      );
    }
  }

  public async connect(): Promise<void> {
    this.assertConfigured();
    if (!navigator.onLine) {
      throw new Error('İnternet bağlantısı yok. Google Drive için çevrimiçi olmalısınız.');
    }

    await Promise.all([
      loadScriptOnce('https://accounts.google.com/gsi/client'),
      loadScriptOnce('https://apis.google.com/js/api.js'),
    ]);

    const win = window as GoogleWindow;
    if (!win.google?.accounts?.oauth2) {
      throw new Error('Google OAuth 2.0 istemcisi başlatılamadı.');
    }

    await new Promise<void>((resolve, reject) => {
      const tokenClient = win.google!.accounts!.oauth2!.initTokenClient({
        client_id: this.clientId,
        scope: DRIVE_SCOPE,
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error || 'Google Drive yetkilendirmesi reddedildi.'));
            return;
          }
          this.accessToken = resp.access_token;
          this.expiresAt = Date.now() + ((resp.expires_in ?? 3500) - 60) * 1000;
          resolve();
        },
        error_callback: () => {
          reject(new Error('Google yetkilendirme penceresi kapatıldı veya engellendi.'));
        },
      });
      tokenClient.requestAccessToken({ prompt: this.accessToken ? '' : 'consent' });
    });

    if (win.gapi) {
      await new Promise<void>((resolve) => {
        win.gapi!.load('picker', () => resolve());
      });
    }
  }

  public disconnect(): void {
    const win = window as GoogleWindow;
    if (this.accessToken && win.google?.accounts?.oauth2?.revoke) {
      try {
        win.google.accounts.oauth2.revoke(this.accessToken);
      } catch {
        // Ignore revoke error
      }
    }
    this.accessToken = null;
    this.expiresAt = 0;
  }

  private async ensureToken(): Promise<string> {
    if (!this.isConnected()) {
      await this.connect();
    }
    if (!this.accessToken) {
      throw new Error('Google Drive erişim anahtarı alınamadı.');
    }
    return this.accessToken;
  }

  public async pickPdfFiles(): Promise<CloudFileMeta[]> {
    const token = await this.ensureToken();
    const win = window as GoogleWindow;
    const pickerApi = win.google?.picker;
    if (!pickerApi) {
      throw new Error('Google Picker API yüklenemedi. Sayfayı yenileyip tekrar deneyin.');
    }

    return new Promise<CloudFileMeta[]>((resolve, reject) => {
      try {
        const docsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
        docsView.setIncludeFolders(true);
        docsView.setMimeTypes('application/pdf');

        const picker = new pickerApi.PickerBuilder()
          .addView(docsView)
          .setOAuthToken(token)
          .setDeveloperKey(this.pickerApiKey)
          .enableFeature(pickerApi.Feature.MULTISELECT_ENABLED)
          .setCallback((data) => {
            if (data.action === pickerApi.Action.CANCEL) {
              resolve([]);
              return;
            }
            if (data.action === pickerApi.Action.PICKED && Array.isArray(data.docs)) {
              resolve(
                data.docs.map((doc) => ({
                  id: doc.id,
                  name: doc.name,
                  mimeType: doc.mimeType || 'application/pdf',
                  size: Number(doc.sizeBytes ?? 0),
                  modifiedTime: doc.lastEditedUtc
                    ? new Date(doc.lastEditedUtc).toISOString()
                    : new Date().toISOString(),
                  provider: 'google-drive',
                }))
              );
            }
          })
          .build();
        picker.setVisible(true);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Google Picker açılamadı.'));
      }
    });
  }

  public async getFileMetadata(fileId: string): Promise<CloudFileMeta> {
    const token = await this.ensureToken();
    const url = `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw mapDriveHttpError(res.status);
    const json = (await res.json()) as {
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      modifiedTime?: string;
    };
    return {
      id: json.id,
      name: json.name,
      mimeType: json.mimeType,
      size: Number(json.size ?? 0),
      modifiedTime: json.modifiedTime ?? new Date().toISOString(),
      provider: 'google-drive',
    };
  }

  public async downloadFile(
    fileId: string,
    onProgress?: (loaded: number, total: number) => void
  ): Promise<ArrayBuffer> {
    const token = await this.ensureToken();
    const url = `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw mapDriveHttpError(res.status);

    const total = Number(res.headers.get('content-length') ?? 0);
    if (!res.body || !onProgress) {
      return res.arrayBuffer();
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress(loaded, total);
      }
    }

    const combined = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined.buffer;
  }

  public async backupAnnotations(fileId: string, payloadJson: string): Promise<string> {
    const token = await this.ensureToken();
    const backupName = `nexora-annotations-${fileId}.json`;

    const searchUrl = `${DRIVE_API}/files?q=${encodeURIComponent(
      `name='${backupName}' and trashed=false`
    )}&fields=files(id)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!searchRes.ok) throw mapDriveHttpError(searchRes.status);
    const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
    const existingId = searchData.files?.[0]?.id;

    const metadata = { name: backupName, mimeType: 'application/json' };
    const boundary = 'nexora_drive_boundary';
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${payloadJson}\r\n--${boundary}--`;

    const endpoint = existingId
      ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(existingId)}?uploadType=multipart`
      : `${DRIVE_UPLOAD_API}/files?uploadType=multipart`;
    const res = await fetch(endpoint, {
      method: existingId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!res.ok) throw mapDriveHttpError(res.status);
    const result = (await res.json()) as { id: string };
    return result.id;
  }

  public async restoreAnnotations(fileId: string): Promise<string | null> {
    const token = await this.ensureToken();
    const backupName = `nexora-annotations-${fileId}.json`;
    const searchUrl = `${DRIVE_API}/files?q=${encodeURIComponent(
      `name='${backupName}' and trashed=false`
    )}&fields=files(id)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!searchRes.ok) throw mapDriveHttpError(searchRes.status);
    const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
    const backupId = searchData.files?.[0]?.id;
    if (!backupId) return null;

    const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(backupId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw mapDriveHttpError(res.status);
    return res.text();
  }

  /**
   * Uploads an edited PDF as a brand new file on Google Drive (never overwrites source).
   */
  public async uploadNewPdfFile(
    fileName: string,
    pdfBytes: Uint8Array
  ): Promise<CloudFileMeta> {
    const token = await this.ensureToken();
    const boundary = 'nexora_pdf_upload_boundary';
    const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    const metadata = JSON.stringify({ name: safeName, mimeType: 'application/pdf' });

    const encoder = new TextEncoder();
    const part1 = encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`
    );
    const part3 = encoder.encode(`\r\n--${boundary}--`);

    const combined = new Uint8Array(part1.length + pdfBytes.length + part3.length);
    combined.set(part1, 0);
    combined.set(pdfBytes, part1.length);
    combined.set(part3, part1.length + pdfBytes.length);

    const res = await fetch(
      `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: combined,
      }
    );
    if (!res.ok) throw mapDriveHttpError(res.status, safeName);
    const json = (await res.json()) as {
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      modifiedTime?: string;
    };
    return {
      id: json.id,
      name: json.name,
      mimeType: json.mimeType || 'application/pdf',
      size: Number(json.size ?? pdfBytes.byteLength),
      modifiedTime: json.modifiedTime ?? new Date().toISOString(),
      provider: 'google-drive',
    };
  }
}

export const googleDriveProvider = new GoogleDriveProvider();

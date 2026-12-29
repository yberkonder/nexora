import type { InputMode } from '../../features/stylus/engine/types';
import type { ThemeMode } from '../../types/navigation';
import type { PageTemplate } from '../../types/notebook';
import { getDb } from './db';

export interface UserSettings {
  theme: ThemeMode;
  inputMode: InputMode;
  palmRejection: boolean;
  pageTemplate: PageTemplate;
  showDiagnostics: boolean;
  /** Public OAuth Client ID for Google Drive Picker (never a secret key) */
  googleClientId: string;
  /** Public browser-restricted Google API Key for Picker API */
  googlePickerApiKey: string;
  /** User-configured secure backend/local OpenAI-compatible proxy URL */
  aiProxyUrl: string;
  /** Optional model identifier sent to the AI proxy */
  aiModel: string;
  /** Optional custom translation proxy URL */
  translateProxyUrl: string;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'light',
  inputMode: 'pencil-only',
  palmRejection: true,
  pageTemplate: 'ruled',
  showDiagnostics: false,
  googleClientId: '',
  googlePickerApiKey: '',
  aiProxyUrl: '',
  aiModel: '',
  translateProxyUrl: '',
};

const SETTINGS_KEY = 'user_preferences';

export async function loadUserSettings(): Promise<UserSettings> {
  try {
    const db = await getDb();
    const record = await db.get('settings', SETTINGS_KEY);
    if (!record || typeof record.value !== 'object' || record.value === null) {
      return { ...DEFAULT_USER_SETTINGS };
    }
    return {
      ...DEFAULT_USER_SETTINGS,
      ...(record.value as Partial<UserSettings>),
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export async function saveUserSettings(settings: UserSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', {
    key: SETTINGS_KEY,
    value: settings,
    updatedAt: Date.now(),
  });
}

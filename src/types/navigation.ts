export type NavSection =
  | 'library'
  | 'notes'
  | 'pdf-center'
  | 'dictionary'
  | 'ai-assistant'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline-saved' | 'error';

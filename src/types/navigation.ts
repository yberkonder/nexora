export type NavSection =
  | 'workspace'
  | 'library'
  | 'notes'
  | 'pdf-center'
  | 'knowledge'
  | 'dictionary'
  | 'ai-assistant'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline-saved' | 'error';

/**
 * P3 Audio Notes — Future-ready data model for synchronized voice recording + note timestamps.
 */
export interface AudioTimestampMarker {
  id: string;
  offsetMs: number;
  pageId: string;
  noteSnippet?: string;
  createdAt: number;
}

export interface AudioNoteSession {
  id: string;
  notebookId: string;
  pageId: string;
  title: string;
  durationMs: number;
  mimeType: string;
  transcript?: string;
  summary?: string;
  markers: AudioTimestampMarker[];
  createdAt: number;
}

import type { AudioNoteSession } from '../../types/audio';

/**
 * Audio Notes & Transcription Service Abstraction (P3 Roadmap).
 * Keeps voice recording, timestamp sync, transcription, and AI summarization decoupled.
 */
export interface AudioTranscriptionProvider {
  readonly id: string;
  transcribe(audioBlob: Blob, language?: string): Promise<string>;
}

export interface AudioNotesRepository {
  listByNotebook(notebookId: string): Promise<AudioNoteSession[]>;
  save(session: AudioNoteSession): Promise<void>;
  remove(id: string): Promise<void>;
}

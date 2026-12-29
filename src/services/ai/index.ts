/**
 * AI Provider Abstraction — Phase 7.
 * Decouples study assistant features from any single model vendor.
 * API credentials must be managed on a backend/serverless proxy.
 */
export interface AiStudyProvider {
  readonly id: string;
  readonly label: string;
  complete(prompt: string, context?: string): Promise<string>;
}

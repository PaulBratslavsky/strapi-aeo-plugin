import type { ProviderConfig, ProviderId } from '../../config';

export interface Citation {
  url: string;
  title?: string;
}

export interface Answer {
  text: string;
  model: string;
  citations: Citation[];
  searches: number;
  inputTokens: number;
  outputTokens: number;
}

export interface AskOptions {
  prompt: string;
  config: ProviderConfig;
  country?: string;
  signal: AbortSignal;
}

export interface Provider {
  id: ProviderId;
  label: string;
  /** Whether answers come with live web search and cited pages. */
  webSearch: boolean;
  envVar: string;
  ask(options: AskOptions): Promise<Answer>;
}

export const REQUEST_TIMEOUT_MS = 5 * 60 * 1000;

/** The model replied, but not with a usable answer. */
export class NoAnswerError extends Error {}

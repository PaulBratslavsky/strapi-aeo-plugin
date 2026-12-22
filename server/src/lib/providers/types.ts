import type { ProviderConfig, ProviderId } from '../../config';

export interface Page {
  url: string;
  title?: string;
}

export interface Citation extends Page {
  /** The passage the model took from the page, when the provider returns it. */
  quote?: string;
  /** Where in the answer text the claim this citation backs starts and ends. */
  start?: number;
  end?: number;
}

export interface Answer {
  text: string;
  model: string;
  citations: Citation[];
  /** What the model typed into web search, in order. */
  queries: string[];
  /** Every page the searches returned, cited or not. */
  found: Page[];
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

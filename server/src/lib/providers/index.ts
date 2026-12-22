import type { ProviderId } from '../../config';
import { anthropic } from './anthropic';
import { gemini } from './gemini';
import { openai } from './openai';
import type { Provider } from './types';

export const PROVIDERS: Record<ProviderId, Provider> = { anthropic, gemini, openai };
export * from './types';

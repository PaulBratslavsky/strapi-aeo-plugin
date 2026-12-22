import { GoogleGenAI } from '@google/genai';

import { NoAnswerError, REQUEST_TIMEOUT_MS, type Provider } from './types';

/**
 * Gemini runs without Google Search on purpose. Google's Gemini API terms do not allow
 * storing or analyzing search-grounded answers, or collecting the links in them, and
 * this plugin does exactly that. See "Why Gemini has no web search" in the README.
 */
export const gemini: Provider = {
  id: 'gemini',
  label: 'Gemini',
  webSearch: false,
  envVar: 'GEMINI_API_KEY',
  async ask({ prompt, config, signal }) {
    const client = new GoogleGenAI({
      apiKey: config.apiKey,
      httpOptions: { timeout: REQUEST_TIMEOUT_MS, ...(config.baseURL ? { baseUrl: config.baseURL } : {}) },
    });
    const response = await client.models.generateContent({
      model: config.model,
      contents: prompt,
      config: { abortSignal: signal, maxOutputTokens: 16000 },
    });
    const text = response.text?.trim();
    if (!text) {
      const why = response.promptFeedback?.blockReason ?? response.candidates?.[0]?.finishReason ?? 'unknown reason';
      throw new NoAnswerError(`Gemini sent back no answer text (${why}).`);
    }
    const usage = response.usageMetadata;
    return {
      text,
      model: response.modelVersion ?? config.model,
      citations: [],
      queries: [],
      found: [],
      searches: 0,
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
    };
  },
};

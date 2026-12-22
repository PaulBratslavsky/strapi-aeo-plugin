import OpenAI from 'openai';

import { cleanUrl, isHttp } from '../urls';
import { NoAnswerError, REQUEST_TIMEOUT_MS, type Citation, type Provider } from './types';

export const openai: Provider = {
  id: 'openai',
  label: 'OpenAI',
  webSearch: true,
  envVar: 'OPENAI_API_KEY',
  async ask({ prompt, config, country, signal }) {
    const client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
      maxRetries: 3,
      timeout: REQUEST_TIMEOUT_MS,
    });
    const response = await client.responses.create(
      {
        model: config.model,
        input: prompt,
        store: false,
        max_output_tokens: 16000,
        tools: [
          {
            type: 'web_search',
            ...(country ? { user_location: { type: 'approximate' as const, country } } : {}),
          },
        ],
      },
      { signal }
    );

    let text = '';
    let searches = 0;
    const citations: Citation[] = [];
    for (const item of response.output) {
      if (item.type === 'web_search_call' && item.action?.type === 'search') searches += 1;
      if (item.type !== 'message') continue;
      for (const part of item.content) {
        if (part.type === 'refusal') throw new NoAnswerError('OpenAI declined to answer this prompt.');
        if (part.type !== 'output_text') continue;
        text += part.text;
        for (const a of part.annotations ?? []) {
          if (a.type === 'url_citation' && isHttp(a.url)) {
            citations.push({ url: cleanUrl(a.url), title: a.title });
          }
        }
      }
    }
    if (!text.trim()) {
      const why = response.error?.message ?? response.incomplete_details?.reason ?? response.status;
      throw new NoAnswerError(`OpenAI sent back no answer text (${why}).`);
    }
    return {
      text: text.trim(),
      model: response.model,
      citations,
      searches,
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
  },
};

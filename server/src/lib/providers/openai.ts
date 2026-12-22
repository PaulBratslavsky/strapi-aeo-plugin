import OpenAI from 'openai';

import { claimBefore, cleanPages, cleanQueries, settle } from '../search';
import { cleanUrl, hostOf, isHttp } from '../urls';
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
        // Without this the reply leaves out the pages each search returned.
        include: ['web_search_call.action.sources'],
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
    const queries: unknown[] = [];
    const pages: { url?: unknown }[] = [];
    for (const item of response.output) {
      if (item.type === 'web_search_call' && item.action?.type === 'search') {
        searches += 1;
        queries.push(...(item.action.queries ?? []), item.action.query);
        pages.push(...(item.action.sources ?? []));
      }
      if (item.type !== 'message') continue;
      for (const part of item.content) {
        if (part.type === 'refusal') throw new NoAnswerError('OpenAI declined to answer this prompt.');
        if (part.type !== 'output_text') continue;
        const base = text.length;
        text += part.text;
        for (const a of part.annotations ?? []) {
          if (a.type !== 'url_citation' || !isHttp(a.url)) continue;
          // Trust the position only when the source link really sits there.
          const host = hostOf(a.url);
          const marked = !!host && part.text.slice(a.start_index, a.end_index).includes(host);
          const at = marked ? a.start_index : part.text.indexOf(a.url);
          const claim = at >= 0 ? claimBefore(part.text, at) : null;
          citations.push({ url: cleanUrl(a.url), title: a.title, ...(claim ? { start: base + claim[0], end: base + claim[1] } : {}) });
        }
      }
    }
    if (!text.trim()) {
      const why = response.error?.message ?? response.incomplete_details?.reason ?? response.status;
      throw new NoAnswerError(`OpenAI sent back no answer text (${why}).`);
    }
    return {
      ...settle(text, citations),
      model: response.model,
      queries: cleanQueries(queries),
      found: cleanPages(pages),
      searches,
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
  },
};

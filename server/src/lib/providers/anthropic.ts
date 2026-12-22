import Anthropic from '@anthropic-ai/sdk';

import { cleanPages, cleanQueries, settle, shorten } from '../search';
import { cleanUrl, isHttp } from '../urls';
import { NoAnswerError, REQUEST_TIMEOUT_MS, type Citation, type Provider } from './types';

const MAX_RESUMES = 5;

export const anthropic: Provider = {
  id: 'anthropic',
  label: 'Claude',
  webSearch: true,
  envVar: 'ANTHROPIC_API_KEY',
  async ask({ prompt, config, country, signal }) {
    const client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
      maxRetries: 3,
      timeout: REQUEST_TIMEOUT_MS,
    });
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: prompt }];
    const blocks: Anthropic.ContentBlock[] = [];
    let searches = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let model = config.model;

    for (let turn = 0; ; turn += 1) {
      const response = await client.messages.create(
        {
          model: config.model,
          max_tokens: 16000,
          output_config: { effort: 'medium' },
          tools: [
            {
              type: 'web_search_20260318',
              name: 'web_search',
              // Search directly, so every result and citation comes back in the reply.
              allowed_callers: ['direct'],
              max_uses: config.maxSearches ?? 5,
              ...(country ? { user_location: { type: 'approximate' as const, country } } : {}),
            },
          ],
          messages,
        },
        { signal }
      );
      model = response.model;
      blocks.push(...response.content);
      inputTokens +=
        response.usage.input_tokens +
        (response.usage.cache_creation_input_tokens ?? 0) +
        (response.usage.cache_read_input_tokens ?? 0);
      outputTokens += response.usage.output_tokens;
      searches += response.usage.server_tool_use?.web_search_requests ?? 0;

      if (response.stop_reason === 'refusal') throw new NoAnswerError('Claude declined to answer this prompt.');
      // A long search turn can pause. Sending the reply back unchanged continues it.
      if (response.stop_reason !== 'pause_turn') break;
      if (turn >= MAX_RESUMES) throw new NoAnswerError('Claude kept pausing and did not finish.');
      messages.push({ role: 'assistant', content: response.content as Anthropic.ContentBlockParam[] });
    }

    // Text before the last search is Claude saying what it will look up, not the answer.
    const lastSearch = blocks.map((b) => b.type).lastIndexOf('web_search_tool_result');
    const afterSearch = blocks.slice(lastSearch + 1);
    const answerBlocks = afterSearch.some((b) => b.type === 'text' && b.text.trim()) ? afterSearch : blocks;
    const citations: Citation[] = [];
    let text = '';
    for (const block of answerBlocks) {
      if (block.type !== 'text') continue;
      const start = text.length;
      text += block.text;
      // Claude attaches its sources to the exact stretch of text they back.
      for (const c of block.citations ?? []) {
        if (c.type === 'web_search_result_location' && isHttp(c.url)) {
          const quote = c.cited_text ? shorten(c.cited_text) : '';
          citations.push({ url: cleanUrl(c.url), title: c.title ?? undefined, ...(quote ? { quote } : {}), start, end: text.length });
        }
      }
    }
    if (!text.trim()) throw new NoAnswerError('Claude sent back no answer text.');
    const queries: unknown[] = [];
    const pages: { url?: unknown; title?: unknown }[] = [];
    for (const block of blocks) {
      if (block.type === 'server_tool_use' && block.name === 'web_search') queries.push((block.input as any)?.query);
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) pages.push(...block.content);
    }
    return { ...settle(text, citations), model, queries: cleanQueries(queries), found: cleanPages(pages), searches, inputTokens, outputTokens };
  },
};

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';

import { anthropic } from '../src/lib/providers/anthropic';
import { openai } from '../src/lib/providers/openai';

/** A stand-in for the provider, so the reply shape is tested without a key or a bill. */
async function standIn(reply: unknown, run: (baseURL: string, sent: () => any) => Promise<void>) {
  let body = '';
  const server = createServer((req, res) => {
    req.on('data', (c) => (body += c));
    req.on('end', () => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply)));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, () => JSON.parse(body));
  } finally {
    server.close();
  }
}
const signal = new AbortController().signal;
const config = (baseURL: string) => ({ apiKey: 'test', model: 'm', baseURL }) as any;

test('Claude: queries, returned pages, quoted passages and the text each source backs', async () => {
  const hit = (url: string, title: string) => ({ type: 'web_search_result', url, title, page_age: null, encrypted_content: 'x' });
  const cite = (url: string, cited_text: string) => ({ type: 'web_search_result_location', url, title: 'T', cited_text, encrypted_index: 'i' });
  const reply = {
    id: 'msg', type: 'message', role: 'assistant', model: 'claude-test', stop_reason: 'end_turn',
    usage: { input_tokens: 10, output_tokens: 5, server_tool_use: { web_search_requests: 1 } },
    content: [
      { type: 'text', text: 'Let me look that up.', citations: null },
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'best open source headless cms' }, caller: { type: 'direct' } },
      { type: 'web_search_tool_result', tool_use_id: 's1', caller: { type: 'direct' }, content: [hit('https://strapi.io/pricing?utm_source=x', 'Pricing'), hit('https://payloadcms.com/docs', 'Payload docs')] },
      { type: 'text', text: '\n\nTwo stand out. ', citations: null },
      { type: 'text', text: 'Payload is code-first.', citations: [cite('https://payloadcms.com/docs', 'Payload is a code-first CMS.')] },
      { type: 'text', text: ' Strapi has a visual builder.', citations: null },
    ],
  };
  await standIn(reply, async (baseURL) => {
    const a = await anthropic.ask({ prompt: 'q', config: config(baseURL), signal });
    assert.equal(a.text, 'Two stand out. Payload is code-first. Strapi has a visual builder.');
    assert.deepEqual(a.queries, ['best open source headless cms']);
    assert.deepEqual(a.found, [{ url: 'https://strapi.io/pricing', title: 'Pricing' }, { url: 'https://payloadcms.com/docs', title: 'Payload docs' }]);
    assert.equal(a.citations.length, 1);
    assert.equal(a.citations[0].quote, 'Payload is a code-first CMS.');
    assert.equal(a.text.slice(a.citations[0].start, a.citations[0].end), 'Payload is code-first.');
  });
});

test('OpenAI: asks for returned pages, and reads queries and the claim before each link', async () => {
  const text = 'Two stand out.\nPayload is code-first ([payloadcms.com](https://payloadcms.com/docs?utm_source=openai)). Strapi has a visual builder.';
  const start = text.indexOf('([payloadcms');
  const reply = {
    id: 'resp', object: 'response', model: 'gpt-test', status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
    output: [
      { type: 'web_search_call', id: 'w1', status: 'completed', action: { type: 'search', query: 'headless cms', queries: ['headless cms', 'payload vs strapi'], sources: [{ type: 'url', url: 'https://strapi.io/pricing' }, { type: 'url', url: 'https://payloadcms.com/docs' }] } },
      { type: 'web_search_call', id: 'w2', status: 'completed', action: { type: 'open_page', url: 'https://payloadcms.com/docs' } },
      { type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [{ type: 'url_citation', url: 'https://payloadcms.com/docs?utm_source=openai', title: 'Payload', start_index: start + 1, end_index: text.indexOf('))') + 1 }] }] },
    ],
  };
  await standIn(reply, async (baseURL, sent) => {
    const a = await openai.ask({ prompt: 'q', config: config(baseURL), signal });
    assert.deepEqual(sent().include, ['web_search_call.action.sources']);
    assert.deepEqual(a.queries, ['headless cms', 'payload vs strapi']);
    assert.deepEqual(a.found, [{ url: 'https://strapi.io/pricing' }, { url: 'https://payloadcms.com/docs' }]);
    assert.equal(a.searches, 1);
    assert.deepEqual(a.citations.map((c) => [c.url, a.text.slice(c.start, c.end)]), [['https://payloadcms.com/docs', 'Payload is code-first']]);
  });
});

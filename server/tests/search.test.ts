import assert from 'node:assert/strict';
import { test } from 'node:test';

import { claimBefore, cleanPages, cleanQueries, settle } from '../src/lib/search';
import { searchStats, type AnswerRow } from '../src/lib/stats';

const brands = [
  { id: 'o', name: 'Strapi', website: 'strapi.io', isOwn: true },
  { id: 'r', name: 'Payload', website: 'payloadcms.com', isOwn: false },
];
const answer = (over: Partial<AnswerRow>): AnswerRow => ({
  promptId: 'p', provider: 'anthropic', askedAt: '2026-12-22T18:00:00.000Z', webSearch: true, searches: 1,
  mentions: [], sentiments: {}, others: [], citations: [], queries: [], found: [], ...over,
});

test('queries and pages are cleaned and listed once', () => {
  assert.deepEqual(cleanQueries([' best  headless CMS ', 'Best headless cms', undefined, '', 'open source cms']), ['best headless CMS', 'open source cms']);
  assert.deepEqual(cleanPages([{ url: 'https://strapi.io/x?utm_source=openai', title: ' Strapi ' }, { url: 'https://strapi.io/x' }, { url: 'ftp://x' }, {}]), [{ url: 'https://strapi.io/x', title: 'Strapi' }]);
});

test('the claim is the text before a source link', () => {
  const text = 'Intro line.\nStrapi is open source. Payload uses code-first config ([payloadcms.com](https://payloadcms.com/docs)). More.';
  const at = text.indexOf('([payloadcms');
  const [start, end] = claimBefore(text, at)!;
  assert.equal(text.slice(start, end), 'Payload uses code-first config');
  const ended = 'First. Strapi has a REST API. ([strapi.io](https://strapi.io))';
  const [a, b] = claimBefore(ended, ended.indexOf('(['))!;
  assert.equal(ended.slice(a, b), 'Strapi has a REST API.');
  assert.equal(claimBefore('([x.com](https://x.com))', 0), null);
});

test('trimming the answer keeps citation positions on the same words', () => {
  const raw = '\n\n  Strapi is open source. ';
  const start = raw.indexOf('Strapi');
  const out = settle(raw, [{ url: 'https://a.com/', start, end: start + 6 }, { url: 'https://b.com/' }]);
  assert.equal(out.text.slice(out.citations[0].start, out.citations[0].end), 'Strapi');
  assert.deepEqual(out.citations[1], { url: 'https://b.com/' });
});

test('search results show what was searched and which own pages were passed over', () => {
  const s = searchStats(
    [
      answer({
        queries: ['best headless cms', 'Best headless CMS '],
        found: [{ url: 'https://strapi.io/pricing' }, { url: 'https://docs.strapi.io/cms/intro', title: 'Intro' }, { url: 'https://payloadcms.com/' }],
        citations: [{ url: 'https://docs.strapi.io/cms/intro', quote: 'Strapi is open source.' }, { url: 'https://docs.strapi.io/cms/intro', quote: 'Strapi is open source.' }],
      }),
      answer({ provider: 'openai', queries: ['best headless cms'], found: [{ url: 'https://strapi.io/pricing' }], citations: [{ url: 'https://payloadcms.com/' }] }),
      // Saved before search details existed: must not count as "nothing found".
      answer({ queries: null, found: null, citations: [{ url: 'https://strapi.io/' }] }),
      answer({ webSearch: false, queries: [], found: [] }),
    ],
    brands
  );
  assert.equal(s.answers, 2);
  assert.deepEqual([s.ownFound, s.ownCited], [2, 1]);
  assert.deepEqual(s.queries, [{ query: 'best headless cms', answers: 2 }]);
  assert.deepEqual(s.passedOver, [{ url: 'https://strapi.io/pricing', answers: 2 }]);
  assert.deepEqual(s.quotes, [{ url: 'https://docs.strapi.io/cms/intro', title: undefined, quote: 'Strapi is open source.', answers: 1 }]);
});

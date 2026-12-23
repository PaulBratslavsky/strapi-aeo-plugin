import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextActions } from '../src/lib/actions';
import type { AnswerRow } from '../src/lib/stats';

const own = { id: 'o', name: 'Strapi', website: 'strapi.io', isOwn: true };
const rival = { id: 'r', name: 'WordPress', website: 'wordpress.org', isOwn: false };
const labels = { anthropic: 'Claude', openai: 'OpenAI' };
const answer = (over: Partial<AnswerRow>): AnswerRow => ({
  promptId: 'p', provider: 'anthropic', askedAt: '2026-12-22T18:00:00.000Z', webSearch: true, searches: 1,
  mentions: [], sentiments: {}, others: [], citations: [], ...over,
});
const m = (...ids: string[]) => ids.map((brandId, i) => ({ brandId, position: i + 1 }));
const titles = (input: Parameters<typeof nextActions>[0]) => nextActions(input).map((a) => `${a.area}: ${a.title}`);

test('nothing to act on gives no list', () => {
  assert.deepEqual(nextActions({ brands: [own, rival], answers: [], prompts: [], labels }), []);
  assert.deepEqual(nextActions({ brands: [rival], answers: [answer({})], prompts: [], labels }), []);
  assert.deepEqual(nextActions({ brands: [own, rival], answers: [answer({ mentions: m('o'), citations: [{ url: 'https://strapi.io/a' }] })], prompts: [{ text: 'q', total: 1, hits: 1 }], labels }), []);
});

test('weak prompts, gap sites and setup fixes are ranked by answers touched', () => {
  const gap = { mentions: m('r'), citations: [{ url: 'https://reddit.com/a' }, { url: 'https://wordpress.com/pricing' }] };
  const answers = [
    ...Array.from({ length: 6 }, () => answer(gap)),
    answer({ mentions: m('o', 'r'), sentiments: { o: 'negative' }, citations: [{ url: 'https://reddit.com/a' }], found: [{ url: 'https://strapi.io/docs' }], queries: ['cms'] }),
    answer({ provider: 'openai', mentions: m('o'), citations: [{ url: 'https://strapi.io/x' }], others: ['Ghost'] }),
  ];
  const list = nextActions({
    brands: [own, rival],
    answers,
    labels,
    prompts: [
      { text: 'Best CMS?', total: 8, hits: 2, top: { name: 'WordPress', hits: 7 } },
      { text: 'Is Strapi good?', total: 4, hits: 0, namesOwn: true },
      { text: 'Fine one', total: 4, hits: 3 },
    ],
  });
  assert.deepEqual(list.map((a) => [a.area, a.title, a.score]), [
    ['Other sites', 'Get Strapi mentioned on reddit.com', 6],
    ['Your content', 'Publish or improve a page that answers “Best CMS?”', 6],
    ['Your site', 'Make your pages easier for Claude to quote', 3.5],
    ['Tracking', 'Add wordpress.com to the other domains of WordPress', 1.5],
    ['Your content', 'Read the 1 answer that describes Strapi negatively', 1],
    ['Your content', 'Rework https://strapi.io/docs', 1],
  ]);
  assert.equal(list[1].why, 'Strapi is named in 2 of 8 answers. WordPress is in 7.');
  assert.match(list[0].why, /^Cited in 6 answers that named WordPress and not Strapi\. Start with https:\/\/reddit\.com\/a$/);
  assert.match(list[2].why, /though its searches returned one in 1\.$/);
});

test('a missing website and a name that keeps coming up are setup steps', () => {
  const answers = Array.from({ length: 4 }, () => answer({ mentions: m('o'), others: ['Ghost'] }));
  assert.deepEqual(titles({ brands: [{ ...own, website: null }, rival], answers, prompts: [], labels }), ['Tracking: Add a website to Strapi', 'Tracking: Start tracking Ghost']);
});

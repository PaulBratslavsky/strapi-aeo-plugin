import assert from 'node:assert/strict';
import { test } from 'node:test';

import { safeMessage, stopsProvider } from '../src/lib/errors';
import { brandStats, dailySeries, dayFormatter, gapStats, likelyRange, siteStats, untrackedNames, type AnswerRow } from '../src/lib/stats';
import { cleanUrl } from '../src/lib/urls';

const own = { id: 'o', name: 'Strapi', website: 'strapi.io', isOwn: true };
const rival = { id: 'r', name: 'Contentful', website: 'contentful.com', isOwn: false };
const answer = (over: Partial<AnswerRow>): AnswerRow => ({
  promptId: 'p', provider: 'anthropic', askedAt: '2026-12-20T18:00:00.000Z', webSearch: true, searches: 1,
  mentions: [], sentiments: {}, others: [], citations: [], ...over,
});
const m = (...ids: string[]) => ids.map((brandId, i) => ({ brandId, position: i + 1 }));

test('visibility, place, tone and change', () => {
  const now = [
    answer({ mentions: m('r', 'o'), sentiments: { o: 'positive' } }),
    answer({ mentions: m('o'), sentiments: { o: 'negative' } }),
    answer({ mentions: m('r'), provider: 'openai' }),
    answer({ provider: 'openai' }),
  ];
  const s = brandStats(own, now, [answer({ mentions: m('o') }), answer({}), answer({}), answer({})], ['anthropic', 'openai']);
  assert.equal(s.visibility, 0.5);
  assert.equal(s.position, 1.5);
  assert.equal(s.positive, 0.5);
  assert.equal(s.change, 0.25);
  assert.deepEqual(s.byProvider, { anthropic: 1, openai: 0 });
});
test('nothing saved gives no number, not zero', () => {
  const s = brandStats(own, [], [], ['anthropic']);
  assert.equal(s.visibility, null);
  assert.equal(s.change, null);
  assert.equal(s.range, null);
});
test('the likely range narrows as answers add up', () => {
  const [a, b] = likelyRange(5, 10)!;
  const [c, d] = likelyRange(500, 1000)!;
  assert.ok(a > 0.23 && a < 0.24 && b > 0.76 && b < 0.77);
  assert.ok(d - c < 0.07);
});
test('days follow the viewer time zone', () => {
  const rows = [answer({ askedAt: '2026-12-21T05:00:00.000Z', mentions: m('o') }), answer({ askedAt: '2026-12-21T18:00:00.000Z' })];
  assert.deepEqual(dailySeries(rows, [own], dayFormatter('America/Los_Angeles')).map((d) => [d.day, d.share.o]), [['2026-12-20', 1], ['2026-12-21', 0]]);
});
test('citations count answers once per site and leave out models without search', () => {
  const s = siteStats(
    [
      answer({ mentions: m('o'), citations: [{ url: 'https://docs.strapi.io/a' }, { url: 'https://docs.strapi.io/b' }, { url: 'https://docs.strapi.io/a' }] }),
      answer({ citations: [{ url: 'https://www.contentful.com/' }] }),
      answer({ webSearch: false, searches: 0 }),
    ],
    [own, rival]
  );
  assert.equal(s.answers, 2);
  assert.equal(s.ownRate, 0.5);
  assert.deepEqual(s.sites.map((x) => [x.host, x.kind, x.answers, x.pages.length]), [['contentful.com', 'Competitor', 1, 1], ['docs.strapi.io', 'Yours', 1, 2]]);
});
test('untracked names merge spellings and skip tracked brands', () => {
  assert.deepEqual(untrackedNames([answer({ others: ['Hygraph', 'strapi'] }), answer({ others: ['hygraph'] })], [own]), [{ name: 'Hygraph', answers: 2 }]);
});
test('keys never reach an error message', () => {
  assert.equal(safeMessage(new Error('Incorrect API key provided: sk-proj-ab**yz. Also topsecret'), ['topsecret']), 'Incorrect API key provided: [key] Also [key]');
  assert.ok(stopsProvider({ status: 401 }) && !stopsProvider({ status: 500 }) && !stopsProvider(new Error('x')));
});
test('tracking tags are dropped from cited pages', () => {
  assert.equal(cleanUrl('https://strapi.io/x?utm_source=openai&id=1#top'), 'https://strapi.io/x?id=1');
});
test('a brand can own more than one domain', () => {
  const rivalTwo = { ...rival, domains: ['contentful.dev', 'https://www.ctfl.io/'] };
  const s = siteStats(
    [answer({ citations: [{ url: 'https://blog.strapi.dev/a' }, { url: 'https://docs.contentful.dev/x' }, { url: 'https://ctfl.io/y' }] })],
    [{ ...own, domains: ['strapi.dev'] }, rivalTwo]
  );
  assert.equal(s.ownRate, 1);
  assert.deepEqual(s.sites.map((x) => [x.host, x.kind]), [['blog.strapi.dev', 'Yours'], ['ctfl.io', 'Competitor'], ['docs.contentful.dev', 'Competitor']]);
});
test('gaps list outside sites cited when a competitor is named and you are not', () => {
  const g = gapStats(
    [
      answer({ mentions: m('r'), citations: [{ url: 'https://reddit.com/a' }, { url: 'https://reddit.com/b' }, { url: 'https://contentful.com/' }, { url: 'https://g2.com/x' }] }),
      answer({ mentions: m('r'), citations: [{ url: 'https://reddit.com/a' }] }),
      answer({ mentions: m('r', 'o'), citations: [{ url: 'https://reddit.com/a' }, { url: 'https://dev.to/z' }] }),
      answer({ citations: [{ url: 'https://g2.com/x' }] }),
      answer({ mentions: m('r'), webSearch: false, citations: [{ url: 'https://medium.com/q' }] }),
    ],
    [own, rival]
  );
  assert.equal(g.answers, 4);
  assert.equal(g.missing, 2);
  assert.deepEqual(g.sites.map((s) => [s.host, s.kind, s.missing, s.answers]), [['reddit.com', 'Community', 2, 3], ['g2.com', 'Reviews', 1, 2]]);
  assert.deepEqual(g.sites[0].rivals, [{ name: 'Contentful', answers: 2 }]);
  assert.deepEqual(g.sites[0].pages.map((p) => [p.url, p.answers]), [['https://reddit.com/a', 2], ['https://reddit.com/b', 1]]);
  assert.deepEqual(gapStats([answer({ mentions: m('r') })], [own]).sites, []);
});

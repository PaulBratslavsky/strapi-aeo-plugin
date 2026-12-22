import assert from 'node:assert/strict';
import { test } from 'node:test';

import { summarize, type RunAnswer } from '../src/lib/summary';

const brands = [
  { id: 'o', name: 'Strapi', website: 'strapi.io', isOwn: true },
  { id: 'r', name: 'Payload', website: 'payloadcms.com', isOwn: false },
];
const labels = { anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI' };
const answer = (promptId: string, provider: string, ids: string[], over: Partial<RunAnswer> = {}): RunAnswer => ({
  promptId, promptText: `Question ${promptId}?`, provider, askedAt: '2026-12-22T18:00:00.000Z', webSearch: provider !== 'gemini', searches: 1,
  mentions: ids.map((brandId, i) => ({ brandId, position: i + 1 })), sentiments: {}, others: [], citations: [], cost: 0.05, ...over,
});
const run = (answers: RunAnswer[], over = {}) => summarize({ brands, answers, failed: [], previous: [], labels, namesOwn: () => false, ...over });
const find = (sections: ReturnType<typeof run>, title: string) => sections.find((s) => s.title === title);

test('a run without answers has no report', () => assert.deepEqual(run([]), []));

test('the report says where you lead and where you are missing', () => {
  const s = run([
    answer('a', 'anthropic', ['o', 'r']), answer('a', 'openai', ['o']),
    answer('b', 'anthropic', ['o', 'r']), answer('b', 'openai', ['r']),
    answer('c', 'anthropic', ['r']), answer('c', 'openai', ['r']),
  ]);
  assert.match(find(s, 'Overall')!.text![0], /^Strapi is named in 50% of 6 answers, which makes it number 2 of 2 tracked brands/);
  assert.deepEqual(find(s, 'Where Strapi does well')!.bullets, ['“Question a?”: named in 2 of 2 answers.']);
  assert.deepEqual(find(s, 'Where Strapi is missing')!.bullets, [
    '“Question c?”: named in 0 of 2 answers. Payload is in 2.',
    '“Question b?”: named in 1 of 2 answers. Never named by OpenAI. Payload is in 2.',
  ]);
});

test('runs are compared only on questions they share', () => {
  const text = (previous: RunAnswer[]) => find(run([answer('a', 'anthropic', ['o']), answer('new', 'anthropic', [])], { previous }), 'Overall')!.text!.join(' ');
  assert.match(text([answer('a', 'anthropic', []), answer('old', 'anthropic', ['o'])]), /went from 0% to 100%\. With this many answers, that could be chance/);
  assert.doesNotMatch(text([answer('old', 'anthropic', ['o'])]), /went from/);
});

test('a changed model is not compared, and demo or skipped calls are stated', () => {
  const now = [answer('a', 'anthropic', ['o'], { model: 'new' })];
  const overall = (previous: RunAnswer[]) => find(run(now, { previous }), 'Overall')!.text!.join(' ');
  assert.doesNotMatch(overall([answer('a', 'anthropic', [], { model: 'old' })]), /went from/);
  assert.match(overall([answer('a', 'anthropic', [], { model: 'new' })]), /went from 0% to 100%/);
  const notes = find(run(now, { demo: true, skipped: { calls: 2, note: 'Claude stopped early. {"error":{"code":429}}' } }), 'Good to know')!.bullets!.join(' ');
  assert.match(notes, /made-up sample answers/);
  assert.doesNotMatch(notes, /AI companies/);
  assert.match(notes, /2 calls were never made\. Claude stopped early\./);
});

test('failed calls, missing prices and prompts naming you are pointed out', () => {
  const s = run([answer('a', 'gemini', ['o'], { cost: null }), answer('a', 'anthropic', ['o'])], { failed: [{ provider: 'gemini', error: 'x' }], namesOwn: () => true });
  const notes = find(s, 'Good to know')!.bullets!.join(' ');
  assert.match(notes, /1 Gemini call failed/);
  assert.match(notes, /\$0\.05\. This leaves out Gemini/);
  assert.equal(find(s, 'Where Strapi does well'), undefined);
  assert.deepEqual(find(s, 'Other prompts')!.bullets, ['“Question a?”: named in 2 of 2 answers. The prompt itself names Strapi.']);
});

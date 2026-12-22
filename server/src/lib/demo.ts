import type { ProviderId } from '../config';
import type { Answer } from './providers/types';
import type { Sentiment } from './classifier';

/** Made-up answers for demo mode. Nothing here measures any real product. */
export function random(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const ODDS = [0.5, 0.6, 0.53, 0.36, 0.27, 0.3, 0.14, 0.12, 0.44, 0.16];
const SITES: [string, number][] = [
  ['https://www.reddit.com/r/webdev/', 0.55],
  ['https://www.g2.com/categories/headless-cms', 0.42],
  ['https://strapi.io/', 0.31],
  ['https://www.contentful.com/', 0.34],
  ['https://www.sanity.io/', 0.27],
  ['https://dev.to/', 0.24],
  ['https://en.wikipedia.org/wiki/Headless_content_management_system', 0.18],
];

export function demoAnswer(
  prompt: string,
  brands: { id: string; name: string }[],
  provider: ProviderId,
  webSearch: boolean,
  rnd: () => number,
  lift = 0
): Answer & { sentiments: Record<string, Sentiment>; others: string[] } {
  const open = /open source|self-hosted/i.test(prompt);
  const named = brands
    .map((b, i) => ({ b, odds: (ODDS[i] ?? 0.2) + (i === 0 ? lift + (open ? 0.25 : 0) + (provider === 'openai' ? -0.08 : 0) : open ? -0.12 : 0) }))
    .filter(({ odds }) => rnd() < Math.min(0.96, Math.max(0.03, odds)))
    .map(({ b }) => b)
    .sort(() => rnd() - 0.5);
  const [first, ...rest] = named;
  const text = first
    ? `Sample answer. For this I would start with **${first.name}**.${rest.length ? `\n\nOther options to look at:\n${rest.map((b) => `- **${b.name}**`).join('\n')}` : ''}\n\nThe right pick depends on hosting, budget and how your editors work.`
    : 'Sample answer. There are many tools of this kind, and the right one depends on your stack, budget and team size.';
  return {
    text,
    model: 'demo',
    citations: webSearch ? SITES.filter(([, p]) => rnd() < p).map(([url]) => ({ url })) : [],
    queries: [],
    found: [],
    searches: webSearch ? 1 : 0,
    inputTokens: 0,
    outputTokens: 0,
    sentiments: Object.fromEntries(named.map((b) => [b.id, rnd() < 0.62 ? 'positive' : rnd() < 0.75 ? 'neutral' : 'negative'])),
    others: rnd() < 0.3 ? ['Example CMS'] : [],
  };
}

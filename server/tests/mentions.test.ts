import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findMentions, findSpans } from '../src/lib/mentions';
import { SEED_BRANDS } from '../src/seed';

const brands = SEED_BRANDS.map((b) => ({ id: b.name, ...b }));
const named = (text: string) => findMentions(text, brands).map((m) => m.brandId);

test('names come back in the order they first appear', () => {
  assert.deepEqual(named('Try Sanity or Strapi. Strapi is open source. contentful is hosted.'), ['Sanity', 'Strapi', 'Contentful']);
});
test('ordinary words are not brands', () => {
  assert.deepEqual(named('Keep the payload small and your sanity intact. Do a Sanity check. Largest Contentful Paint matters. Payload size counts.'), []);
  assert.deepEqual(named('Payload is code-first, and Sanity has Sanity Studio.'), ['Payload', 'Sanity']);
});
test('aliases, possessives, bold text and links with a real label count', () => {
  assert.deepEqual(named("**AEM** costs more. Strapi's editor. [Craft CMS](https://craftcms.com) and WordPress.com"), ['Adobe Experience Manager', 'Strapi', 'Craft CMS', 'WordPress']);
});
test('a cited address is a citation, not a mention', () => {
  assert.deepEqual(named('Many teams like it ([strapi.io](https://strapi.io/blog)). See https://www.contentful.com/pricing.'), []);
});
test('parts of longer words do not count', () => {
  assert.deepEqual(named('Strapify and MyWordPressSite'), []);
});
test('spans point at the original text', () => {
  const text = 'See [Strapi docs](https://docs.strapi.io) or **Payload CMS**';
  assert.deepEqual(findSpans(text, brands).map((s) => text.slice(s.start, s.end)), ['Strapi', 'Payload CMS']);
});

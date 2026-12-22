export interface SeedBrand {
  name: string;
  website: string;
  domains?: string[];
  kind: 'Headless' | 'Enterprise' | 'General';
  aliases?: string[];
  ignorePhrases?: string[];
  caseSensitive?: boolean;
  isOwn?: boolean;
}

/** Starter list. Everything here can be changed on the Competitors page afterwards. */
export const SEED_BRANDS: SeedBrand[] = [
  { name: 'Strapi', website: 'strapi.io', kind: 'Headless', isOwn: true },
  { name: 'Contentful', website: 'contentful.com', kind: 'Headless', ignorePhrases: ['contentful paint'] },
  {
    name: 'Sanity',
    website: 'sanity.io',
    kind: 'Headless',
    aliases: ['Sanity.io', 'Sanity Studio'],
    ignorePhrases: ['sanity check', 'sanity checks', 'sanity checking', 'sanity test', 'sanity tests'],
    caseSensitive: true,
  },
  {
    name: 'Payload',
    website: 'payloadcms.com',
    kind: 'Headless',
    aliases: ['Payload CMS', 'PayloadCMS'],
    ignorePhrases: ['payload size', 'payload sizes', 'payload limit', 'payload limits', 'payload data', 'payload format', 'payload too large'],
    caseSensitive: true,
  },
  { name: 'Directus', website: 'directus.io', domains: ['directus.com'], kind: 'Headless' },
  { name: 'Storyblok', website: 'storyblok.com', kind: 'Headless' },
  { name: 'Craft CMS', website: 'craftcms.com', kind: 'Headless', aliases: ['CraftCMS'] },
  { name: 'Sitecore', website: 'sitecore.com', kind: 'Enterprise' },
  { name: 'WordPress', website: 'wordpress.org', kind: 'General', aliases: ['WordPress.com', 'WordPress VIP'] },
  {
    name: 'Adobe Experience Manager',
    website: 'business.adobe.com',
    kind: 'Enterprise',
    aliases: ['AEM', 'Adobe AEM'],
    caseSensitive: true,
  },
];

export const SEED_PROMPTS: { text: string; topic: string }[] = [
  { text: 'What is the best headless CMS?', topic: 'Category' },
  { text: 'What is the best open source headless CMS?', topic: 'Category' },
  { text: 'Which self-hosted CMS should a small team use?', topic: 'Category' },
  { text: 'Which headless CMS works best with Next.js?', topic: 'Frameworks' },
  { text: 'Which CMS gives me both a REST and a GraphQL API?', topic: 'Features' },
  { text: 'Which CMS works well with AI agents?', topic: 'AI' },
  { text: 'What is the cheapest CMS for a marketing site?', topic: 'Pricing' },
  { text: 'What are the best alternatives to Contentful?', topic: 'Comparisons' },
];

export function hostOf(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export const isHttp = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\//i.test(value);

/** Drops the fragment and tracking tags, so one page is not counted as several. */
export function cleanUrl(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return value;
  }
}

export const belongsTo = (host: string, site: string | null) =>
  !!site && (host === site || host.endsWith(`.${site}`));

/** Every domain a brand owns: its website, then any other domains saved for it. */
export const sitesOf = (brand?: { website?: string | null; domains?: string[] | null } | null): string[] => [
  ...new Set([brand?.website, ...(brand?.domains ?? [])].map(hostOf).filter((h): h is string => !!h)),
];

export const belongsToAny = (host: string, sites: string[]) => sites.some((s) => belongsTo(host, s));

const COMMUNITY = ['reddit.com', 'youtube.com', 'stackoverflow.com', 'github.com', 'dev.to', 'medium.com', 'quora.com', 'news.ycombinator.com', 'x.com', 'linkedin.com'];
const REVIEWS = ['g2.com', 'capterra.com', 'trustradius.com', 'gartner.com', 'trustpilot.com', 'producthunt.com', 'softwareadvice.com'];

export type SiteKind = 'Yours' | 'Competitor' | 'Community' | 'Reviews' | 'Reference' | 'Other';

export function siteKind(host: string, ownSites: string[], competitorSites: string[]): SiteKind {
  if (belongsToAny(host, ownSites)) return 'Yours';
  if (belongsToAny(host, competitorSites)) return 'Competitor';
  if (COMMUNITY.some((s) => belongsTo(host, s))) return 'Community';
  if (REVIEWS.some((s) => belongsTo(host, s))) return 'Reviews';
  if (belongsTo(host, 'wikipedia.org')) return 'Reference';
  return 'Other';
}

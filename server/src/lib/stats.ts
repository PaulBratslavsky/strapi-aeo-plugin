import type { Citation, Page } from './providers/types';
import type { Mention } from './mentions';
import type { Sentiment } from './classifier';
import { belongsToAny, hostOf, siteKind, sitesOf, type SiteKind } from './urls';

export interface BrandRow {
  id: string;
  name: string;
  website?: string | null;
  /** Other domains the brand owns, such as a second address for the same site. */
  domains?: string[] | null;
  kind?: string | null;
  isOwn: boolean;
}

export interface AnswerRow {
  promptId: string;
  provider: string;
  askedAt: string;
  webSearch: boolean;
  searches: number;
  mentions: Mention[] | null;
  sentiments: Record<string, Sentiment> | null;
  others: string[] | null;
  citations: Citation[] | null;
  /** Not saved on answers from before search details were added. */
  queries?: string[] | null;
  found?: Page[] | null;
}

export const names = (a: AnswerRow, brandId: string) => (a.mentions ?? []).some((m) => m.brandId === brandId);
const share = (part: number, whole: number) => (whole ? part / whole : null);

/** 95% Wilson range: where the true share likely sits, given how few answers there are. */
export function likelyRange(hits: number, total: number): [number, number] | null {
  if (!total) return null;
  const z = 1.96;
  const p = hits / total;
  const d = 1 + (z * z) / total;
  const mid = (p + (z * z) / (2 * total)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export function brandStats(brand: BrandRow, now: AnswerRow[], before: AnswerRow[], providers: string[]) {
  const named = now.filter((a) => names(a, brand.id));
  const visibility = share(named.length, now.length);
  const earlier = share(before.filter((a) => names(a, brand.id)).length, before.length);
  const positions = named.map((a) => a.mentions!.find((m) => m.brandId === brand.id)!.position);
  const tones = named.map((a) => a.sentiments?.[brand.id]).filter(Boolean) as Sentiment[];
  const count = (t: Sentiment) => tones.filter((x) => x === t).length;
  return {
    ...brand,
    answers: named.length,
    visibility,
    range: likelyRange(named.length, now.length),
    change: visibility !== null && earlier !== null ? visibility - earlier : null,
    position: positions.length ? positions.reduce((a, b) => a + b, 0) / positions.length : null,
    tone: { positive: count('positive'), neutral: count('neutral'), negative: count('negative') },
    positive: share(count('positive'), tones.length),
    byProvider: Object.fromEntries(
      providers.map((p) => {
        const mine = now.filter((a) => a.provider === p);
        return [p, share(mine.filter((a) => names(a, brand.id)).length, mine.length)];
      })
    ),
  };
}

export const dayFormatter = (timeZone: string) => {
  // en-CA writes dates as YYYY-MM-DD, which also sorts in order.
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (iso: string | number | Date) => format.format(new Date(iso));
};

/** Share of answers naming each brand, per day. Days with no answers are left out. */
export function dailySeries(answers: AnswerRow[], brands: BrandRow[], dayOf: (iso: string) => string) {
  const days = new Map<string, AnswerRow[]>();
  for (const a of answers) {
    const day = dayOf(a.askedAt);
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(a);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, rows]) => ({
      day,
      answers: rows.length,
      share: Object.fromEntries(brands.map((b) => [b.id, rows.filter((a) => names(a, b.id)).length / rows.length])),
    }));
}

export function promptMatrix(answers: AnswerRow[], prompts: { id: string }[], brands: BrandRow[]) {
  return prompts.map((p) => {
    const rows = answers.filter((a) => a.promptId === p.id);
    return {
      ...p,
      answers: rows.length,
      share: Object.fromEntries(
        brands.map((b) => [b.id, share(rows.filter((a) => names(a, b.id)).length, rows.length)])
      ) as Record<string, number | null>,
    };
  });
}

export interface SiteStats {
  host: string;
  kind: SiteKind;
  answers: number;
  rate: number;
  ownNamed: number;
  pages: { url: string; title?: string; answers: number }[];
}

/** Only answers that could search the web count here, so other models don't water it down. */
export function siteStats(answers: AnswerRow[], brands: BrandRow[]) {
  const own = brands.find((b) => b.isOwn);
  const ownSites = sitesOf(own);
  const rivals = brands.filter((b) => !b.isOwn).flatMap(sitesOf);
  const searchable = answers.filter((a) => a.webSearch);
  const sites = new Map<string, { hits: AnswerRow[]; pages: Map<string, { title?: string; answers: number }> }>();
  for (const a of searchable) {
    const pages = new Map((a.citations ?? []).map((c) => [c.url, c.title]));
    const hosts = new Set<string>();
    for (const [url, title] of pages) {
      const host = hostOf(url);
      if (!host) continue;
      if (!sites.has(host)) sites.set(host, { hits: [], pages: new Map() });
      const site = sites.get(host)!;
      const page = site.pages.get(url) ?? { title, answers: 0 };
      page.answers += 1;
      site.pages.set(url, page);
      hosts.add(host);
    }
    for (const host of hosts) sites.get(host)!.hits.push(a);
  }
  const rows: SiteStats[] = [...sites.entries()].map(([host, { hits, pages }]) => ({
    host,
    kind: siteKind(host, ownSites, rivals),
    answers: hits.length,
    rate: hits.length / searchable.length,
    ownNamed: own ? hits.filter((a) => names(a, own.id)).length / hits.length : 0,
    pages: [...pages.entries()]
      .map(([url, p]) => ({ url, ...p }))
      .sort((a, b) => b.answers - a.answers)
      .slice(0, 50),
  }));
  rows.sort((a, b) => b.answers - a.answers || a.host.localeCompare(b.host));
  const ownCited = searchable.filter((a) =>
    (a.citations ?? []).some((c) => {
      const host = hostOf(c.url);
      return !!host && belongsToAny(host, ownSites);
    })
  ).length;
  return {
    answers: searchable.length,
    searched: searchable.filter((a) => a.searches > 0).length,
    ownRate: ownSites.length ? share(ownCited, searchable.length) : null,
    sites: rows,
  };
}

export function untrackedNames(answers: AnswerRow[], brands: BrandRow[]) {
  const tracked = new Set(brands.map((b) => b.name.toLowerCase()));
  const counts = new Map<string, { name: string; answers: number }>();
  for (const a of answers) {
    for (const name of new Set(a.others ?? [])) {
      const key = name.toLowerCase();
      if (tracked.has(key)) continue;
      const entry = counts.get(key) ?? { name, answers: 0 };
      entry.answers += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.answers - a.answers).slice(0, 12);
}

/**
 * What the models searched for, and how your own pages fared in those searches.
 * Only answers saved with search details count, so older answers do not read as "nothing found".
 */
export function searchStats(answers: AnswerRow[], brands: BrandRow[]) {
  const ownSites = sitesOf(brands.find((b) => b.isOwn));
  const isOwn = (url: string) => {
    const host = hostOf(url);
    return !!host && belongsToAny(host, ownSites);
  };
  const detailed = answers.filter((a) => a.webSearch && ((a.queries?.length ?? 0) > 0 || (a.found?.length ?? 0) > 0));
  const queries = new Map<string, { query: string; answers: number }>();
  const passedOver = new Map<string, { url: string; title?: string; answers: number }>();
  const quotes = new Map<string, { url: string; title?: string; quote: string; answers: number }>();
  let ownFound = 0;
  let ownCited = 0;
  for (const a of detailed) {
    const asked = new Map((a.queries ?? []).map((q) => [q.trim().toLowerCase(), q.trim()] as const).reverse());
    for (const [key, query] of asked) {
      if (!key) continue;
      const entry = queries.get(key) ?? { query, answers: 0 };
      entry.answers += 1;
      queries.set(key, entry);
    }
    const cited = new Set((a.citations ?? []).map((c) => c.url));
    const mine = (a.found ?? []).filter((p) => isOwn(p.url));
    if (mine.length) ownFound += 1;
    // Counted among the answers that found a page, so the two numbers can be read together.
    if (mine.length && [...cited].some(isOwn)) ownCited += 1;
    for (const page of mine) {
      if (cited.has(page.url)) continue;
      const entry = passedOver.get(page.url) ?? { ...page, answers: 0 };
      entry.answers += 1;
      passedOver.set(page.url, entry);
    }
    const seen = new Set<string>();
    for (const c of a.citations ?? []) {
      if (!c.quote || !isOwn(c.url)) continue;
      const key = `${c.url} ${c.quote}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = quotes.get(key) ?? { url: c.url, title: c.title, quote: c.quote, answers: 0 };
      entry.answers += 1;
      quotes.set(key, entry);
    }
  }
  const top = <T extends { answers: number }>(rows: Map<string, T>, limit: number) => [...rows.values()].sort((a, b) => b.answers - a.answers).slice(0, limit);
  return {
    answers: detailed.length,
    hasOwnSite: ownSites.length > 0,
    ownFound,
    ownCited,
    queries: top(queries, 50),
    passedOver: top(passedOver, 50),
    quotes: top(quotes, 20),
  };
}

export interface GapSite {
  host: string;
  kind: SiteKind;
  /** Answers that cite the site. */
  answers: number;
  /** Of those, the answers that name a competitor and leave your brand out. */
  missing: number;
  rivals: { name: string; answers: number }[];
  pages: { url: string; title?: string; answers: number }[];
}

/**
 * Sites the models lean on in answers that name a competitor but not you.
 * This reads the answers, not the cited page, so it shows where to look, not what the page says.
 * Your own and your competitors' sites are left out, because you cannot earn a mention there.
 */
export function gapStats(answers: AnswerRow[], brands: BrandRow[]) {
  const own = brands.find((b) => b.isOwn);
  const rivals = brands.filter((b) => !b.isOwn);
  const searchable = answers.filter((a) => a.webSearch);
  if (!own || !rivals.length) return { answers: searchable.length, missing: 0, sites: [] as GapSite[] };
  const ownSites = sitesOf(own);
  const rivalSites = rivals.flatMap(sitesOf);
  const sites = new Map<string, { kind: SiteKind; answers: number; missing: number; rivals: Map<string, number>; pages: Map<string, { title?: string; answers: number }> }>();
  let missing = 0;
  for (const a of searchable) {
    const named = rivals.filter((r) => names(a, r.id));
    const gap = named.length > 0 && !names(a, own.id);
    if (gap) missing += 1;
    const pages = new Map((a.citations ?? []).map((c) => [c.url, c.title]));
    const hosts = new Set<string>();
    for (const [url, title] of pages) {
      const host = hostOf(url);
      if (!host) continue;
      const kind = siteKind(host, ownSites, rivalSites);
      if (kind === 'Yours' || kind === 'Competitor') continue;
      if (!sites.has(host)) sites.set(host, { kind, answers: 0, missing: 0, rivals: new Map(), pages: new Map() });
      hosts.add(host);
      if (!gap) continue;
      const page = sites.get(host)!.pages.get(url) ?? { title, answers: 0 };
      page.answers += 1;
      sites.get(host)!.pages.set(url, page);
    }
    for (const host of hosts) {
      const site = sites.get(host)!;
      site.answers += 1;
      if (!gap) continue;
      site.missing += 1;
      for (const r of named) site.rivals.set(r.name, (site.rivals.get(r.name) ?? 0) + 1);
    }
  }
  const rows: GapSite[] = [...sites.entries()]
    .filter(([, s]) => s.missing > 0)
    .map(([host, s]) => ({
      host,
      kind: s.kind,
      answers: s.answers,
      missing: s.missing,
      rivals: [...s.rivals.entries()].map(([name, n]) => ({ name, answers: n })).sort((a, b) => b.answers - a.answers || a.name.localeCompare(b.name)),
      pages: [...s.pages.entries()].map(([url, p]) => ({ url, ...p })).sort((a, b) => b.answers - a.answers).slice(0, 20),
    }))
    .sort((a, b) => b.missing - a.missing || b.missing / b.answers - a.missing / a.answers || a.host.localeCompare(b.host));
  return { answers: searchable.length, missing, sites: rows.slice(0, 50) };
}

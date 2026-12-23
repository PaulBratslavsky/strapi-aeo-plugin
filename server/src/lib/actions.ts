import { gapStats, names, searchStats, siteStats, untrackedNames, type AnswerRow, type BrandRow } from './stats';
import { belongsToAny, hostOf, sitesOf } from './urls';

export type ActionArea = 'Your content' | 'Other sites' | 'Your site' | 'Tracking';

export interface Action {
  area: ActionArea;
  title: string;
  why: string;
  /** Roughly the number of answers the action touches. Setup fixes count for less. */
  score: number;
}

export interface PromptResult {
  text: string;
  total: number;
  hits: number;
  /** The competitor named most for this prompt. */
  top?: { name: string; hits: number };
  /** The prompt itself names your brand, so its result says little. */
  namesOwn?: boolean;
}

interface Input {
  brands: BrandRow[];
  answers: AnswerRow[];
  prompts: PromptResult[];
  labels: Record<string, string>;
}

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A competitor whose name is a part of the address, such as WordPress for wordpress.com. */
const lookalike = (host: string, rivals: BrandRow[]) => {
  const labels = host.split('.').slice(0, -1);
  return rivals.find((r) => key(r.name).length > 2 && labels.includes(key(r.name)));
};

/**
 * A ranked to-do list, worked out from saved answers by fixed rules. No API calls,
 * and the same answers always give the same list.
 */
export function nextActions({ brands, answers, prompts, labels }: Input, limit = 8): Action[] {
  const own = brands.find((b) => b.isOwn);
  if (!own || !answers.length) return [];
  const rivals = brands.filter((b) => !b.isOwn);
  const ownSites = sitesOf(own);
  const label = (id: string) => labels[id] ?? id;
  const actions: Action[] = [];

  const weak = prompts
    .filter((p) => !p.namesOwn && p.total > 0 && p.hits / p.total < 0.5)
    .sort((a, b) => b.total - b.hits - (a.total - a.hits) || a.text.localeCompare(b.text));
  for (const p of weak.slice(0, 3)) {
    actions.push({
      area: 'Your content',
      title: `Publish or improve a page that answers “${p.text}”`,
      why: `${own.name} is named in ${p.hits} of ${many(p.total, 'answer')}.${p.top && p.top.hits > p.hits ? ` ${p.top.name} is in ${p.top.hits}.` : ''}`,
      score: p.total - p.hits,
    });
  }

  const search = searchStats(answers, brands);
  for (const page of search.passedOver.slice(0, 2)) {
    actions.push({
      area: 'Your content',
      title: `Rework ${page.url}`,
      why: `Web searches returned this page in ${many(page.answers, 'answer')} that did not cite it. A direct answer near the top of the page gives a model something to quote.`,
      score: page.answers,
    });
  }

  const negative = answers.filter((a) => a.sentiments?.[own.id] === 'negative').length;
  if (negative) {
    actions.push({
      area: 'Your content',
      title: `Read the ${many(negative, 'answer')} that ${negative === 1 ? 'describes' : 'describe'} ${own.name} negatively`,
      why: 'Open each prompt to read them. If they repeat one criticism, answer it on a page of your own.',
      score: negative,
    });
  }

  const gaps = gapStats(answers, brands);
  const outside = gaps.sites.filter((s) => !lookalike(s.host, rivals));
  for (const site of outside.slice(0, 3)) {
    actions.push({
      area: 'Other sites',
      title: `Get ${own.name} mentioned on ${site.host}`,
      why: `Cited in ${many(site.missing, 'answer')} that named ${list(site.rivals.slice(0, 3).map((r) => r.name))} and not ${own.name}.${site.pages[0] ? ` Start with ${site.pages[0].url}` : ''}`,
      score: site.missing,
    });
  }

  if (ownSites.length) {
    const cites = (pages: { url: string }[] | null | undefined) =>
      (pages ?? []).some((p) => {
        const host = hostOf(p.url);
        return !!host && belongsToAny(host, ownSites);
      });
    for (const provider of Object.keys(labels)) {
      const searched = answers.filter((a) => a.provider === provider && a.webSearch && (a.citations?.length ?? 0) > 0);
      if (searched.length < 5 || searched.some((a) => cites(a.citations))) continue;
      const found = searched.filter((a) => cites(a.found)).length;
      actions.push({
        area: 'Your site',
        title: found ? `Make your pages easier for ${label(provider)} to quote` : `Check that ${label(provider)} can read ${ownSites[0]}`,
        why: found
          ? `None of its ${many(searched.length, 'answer')} with cited pages cited one of yours, though its searches returned one in ${found}.`
          : `None of its ${many(searched.length, 'answer')} with cited pages cited one of yours, and its searches did not return one either. Make sure robots.txt and your firewall let its crawler in.`,
        score: searched.length / 2,
      });
    }
  } else {
    actions.push({
      area: 'Tracking',
      title: `Add a website to ${own.name}`,
      why: 'Without it, no cited page can be counted as yours.',
      score: answers.length / 4,
    });
  }

  const sites = siteStats(answers, brands);
  for (const site of sites.sites.filter((s) => s.kind !== 'Yours' && s.kind !== 'Competitor')) {
    const brand = lookalike(site.host, rivals);
    if (!brand) continue;
    actions.push({
      area: 'Tracking',
      title: `Add ${site.host} to the other domains of ${brand.name}`,
      why: `It looks like a ${brand.name} site, and it is counted as an outside site in ${many(site.answers, 'answer')}.`,
      score: site.answers / 4,
    });
  }

  const floor = Math.max(3, answers.length / 10);
  for (const other of untrackedNames(answers, brands).filter((o) => o.answers >= floor).slice(0, 2)) {
    actions.push({
      area: 'Tracking',
      title: `Start tracking ${other.name}`,
      why: `Named in ${many(other.answers, 'answer')}. Adding it as a competitor counts it in past answers too.`,
      score: other.answers / 4,
    });
  }

  return actions.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}

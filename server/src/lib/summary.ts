import { nextActions } from './actions';
import { gapStats, brandStats, likelyRange, names, searchStats, siteStats, untrackedNames, type AnswerRow, type BrandRow } from './stats';

export interface RunAnswer extends AnswerRow {
  promptText: string;
  /** The exact model that answered, as the provider reported it. */
  model?: string | null;
  cost: number | null;
}

export interface Section {
  title: string;
  text?: string[];
  bullets?: string[];
  table?: { head: string[]; rows: string[][] };
}

interface Input {
  brands: BrandRow[];
  answers: RunAnswer[];
  failed: { provider: string; error: string | null }[];
  /** The finished run before this one, when there is one. */
  previous: RunAnswer[];
  /** Name of each AI model provider, by id. */
  labels: Record<string, string>;
  /** Prompts that name your own brand, which is then bound to come up. */
  namesOwn: (prompt: string) => boolean;
  /** Made-up sample answers, not answers from any AI model. */
  demo?: boolean;
  /** Calls the run never made, because a model was dropped or the run was stopped, and why. */
  skipped?: { calls: number; note: string | null };
}

const pct = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`);
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const list = (items: string[], word = 'and') => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`);
/** A run note can end in a provider's raw error. Keep the readable start. */
const plain = (note: string) => {
  const text = note.split(/\s*[{[]/)[0].replace(/\s+/g, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 239)}…` : text;
};
const unique = <T>(items: T[]) => [...new Set(items)];

/** Compares only the prompts and exact AI models that both runs asked, so a changed list or model does not look like a change in results. */
function compare(own: BrandRow, answers: RunAnswer[], previous: RunAnswer[]): string | null {
  const key = (a: RunAnswer) => `${a.provider} ${a.model ?? ''} ${a.promptId}`;
  const [nowKeys, oldKeys] = [new Set(answers.map(key)), new Set(previous.map(key))];
  const now = answers.filter((a) => oldKeys.has(key(a)));
  const old = previous.filter((a) => nowKeys.has(key(a)));
  if (!now.length || !old.length) return null;
  const hits = (rows: RunAnswer[]) => rows.filter((a) => names(a, own.id)).length;
  const [a, b] = [hits(old) / old.length, hits(now) / now.length];
  const [ra, rb] = [likelyRange(hits(old), old.length)!, likelyRange(hits(now), now.length)!];
  const overlap = ra[0] <= rb[1] && rb[0] <= ra[1];
  const same = Math.round(a * 100) === Math.round(b * 100);
  return `On the questions both this run and the one before asked the same AI models, ${own.name} went from ${pct(a)} to ${pct(b)}.${same ? '' : overlap ? ' With this many answers, that could be chance.' : ' That is more than chance would usually explain.'}`;
}

/** A plain written report of one run. Made from saved answers in code, so it makes no API calls. */
export function summarize({ brands, answers, failed, previous, labels, namesOwn, demo, skipped }: Input): Section[] {
  const own = brands.find((b) => b.isOwn);
  if (!own || !answers.length) return [];
  const label = (id: string) => labels[id] ?? id;
  const providers = Object.keys(labels).filter((p) => answers.some((a) => a.provider === p));
  const ranked = brands.map((b) => brandStats(b, answers, [], providers)).sort((a, b) => b.visibility! - a.visibility! || Number(b.isOwn) - Number(a.isOwn));
  const mine = ranked.find((b) => b.isOwn)!;
  const place = 1 + ranked.filter((b) => b.visibility! > mine.visibility!).length;
  const rival = ranked.find((b) => !b.isOwn);
  const sections: Section[] = [];

  const overall = [
    `${own.name} is named in ${pct(mine.visibility)} of ${many(answers.length, 'answer')}, which makes it number ${place} of ${many(brands.length, 'tracked brand')}. With this many answers, the true share likely sits between ${pct(mine.range![0])} and ${pct(mine.range![1])}.`,
  ];
  if (rival?.answers) overall.push(`${rival.name} is the most named competitor, at ${pct(rival.visibility)}.`);
  const tones = mine.tone.positive + mine.tone.neutral + mine.tone.negative;
  if (tones) overall.push(`Where tone was scored, ${own.name} was described positively ${many(mine.tone.positive, 'time')}, neutrally ${many(mine.tone.neutral, 'time')} and negatively ${many(mine.tone.negative, 'time')}.`);
  const change = compare(own, answers, previous);
  if (change) overall.push(change);
  sections.push({ title: 'Overall', text: overall });

  sections.push({
    title: 'Brands',
    table: {
      head: ['Brand', 'Named in', ...providers.map(label), 'Average place', 'Positive tone'],
      rows: ranked.map((b) => [
        b.isOwn ? `${b.name} (you)` : b.name,
        pct(b.visibility),
        ...providers.map((p) => pct(b.byProvider[p])),
        b.position ? b.position.toFixed(1) : '–',
        pct(b.positive),
      ]),
    },
  });

  const prompts = unique(answers.map((a) => a.promptId)).map((id) => {
    const rows = answers.filter((a) => a.promptId === id);
    const hits = rows.filter((a) => names(a, own.id)).length;
    const never = providers.filter((p) => {
      const theirs = rows.filter((a) => a.provider === p);
      return theirs.length > 0 && !theirs.some((a) => names(a, own.id));
    });
    const top = brands
      .filter((b) => !b.isOwn)
      .map((b) => ({ name: b.name, hits: rows.filter((a) => names(a, b.id)).length }))
      .sort((a, b) => b.hits - a.hits)[0];
    return { text: rows[0].promptText, total: rows.length, hits, share: hits / rows.length, never, top };
  });
  const missing = prompts.filter((p) => p.share < 0.5 || p.never.length).sort((a, b) => a.share - b.share);
  const strong = prompts.filter((p) => !missing.includes(p) && p.share >= 0.8 && !namesOwn(p.text)).sort((a, b) => b.share - a.share);
  if (strong.length) {
    sections.push({ title: `Where ${own.name} does well`, bullets: strong.map((p) => `“${p.text}”: named in ${p.hits} of ${many(p.total, 'answer')}.`) });
  }
  if (missing.length) {
    sections.push({
      title: `Where ${own.name} is missing`,
      bullets: missing.map((p) => {
        const who = p.hits && p.never.length ? ` Never named by ${list(p.never.map(label), 'or')}.` : '';
        const lead = p.top && p.top.hits > p.hits ? ` ${p.top.name} is in ${p.top.hits}.` : '';
        return `“${p.text}”: named in ${p.hits} of ${many(p.total, 'answer')}.${who}${lead}`;
      }),
    });
  }

  const rest = prompts.filter((p) => !missing.includes(p) && !strong.includes(p)).sort((a, b) => b.share - a.share);
  if (rest.length) {
    sections.push({
      title: 'Other prompts',
      bullets: rest.map((p) => `“${p.text}”: named in ${p.hits} of ${many(p.total, 'answer')}.${namesOwn(p.text) ? ` The prompt itself names ${own.name}.` : ''}`),
    });
  }

  const sites = siteStats(answers, brands);
  if (sites.sites.length) {
    sections.push({
      title: 'Sites the answers cite',
      text: sites.ownRate === null ? undefined : [`${pct(sites.ownRate)} of the ${many(sites.answers, 'answer')} that could search the web cite ${own.website}.`],
      table: { head: ['Site', 'Kind', 'Answers citing it'], rows: sites.sites.slice(0, 10).map((s) => [s.host, s.kind, String(s.answers)]) },
    });
  }

  const gaps = gapStats(answers, brands);
  if (gaps.sites.length) {
    sections.push({
      title: `Sites cited where ${own.name} is left out`,
      text: [
        `${many(gaps.missing, 'answer')} of the ${gaps.answers} that could search the web named a competitor and not ${own.name}. These are the outside sites those answers cited most. A mention on one of them is a way into such answers. This is read from the answers, not from the pages themselves.`,
      ],
      table: {
        head: ['Site', 'Kind', `Answers without ${own.name}`, 'Answers citing it', 'Competitors named'],
        rows: gaps.sites.slice(0, 10).map((s) => [s.host, s.kind, String(s.missing), String(s.answers), s.rivals.slice(0, 3).map((r) => r.name).join(', ')]),
      },
    });
  }

  const search = searchStats(answers, brands);
  if (search.queries.length) {
    sections.push({
      title: 'What the models searched for',
      text: [`Before answering, the models searched the web. These are the searches they ran most, across ${many(search.answers, 'answer')}.`],
      bullets: search.queries.slice(0, 10).map((q) => `“${q.query}”: ${many(q.answers, 'answer')}`),
    });
  }
  if (search.answers && search.hasOwnSite) {
    const bullets = [
      ...search.passedOver.slice(0, 5).map((p) => `Found but not cited in ${many(p.answers, 'answer')}: ${p.url}`),
      ...search.quotes.slice(0, 3).map((q) => `Quoted from ${q.url}: “${q.quote}”`),
    ];
    sections.push({
      title: `${own.name} pages in those searches`,
      text: [`The searches returned a page from ${own.website} in ${search.ownFound} of ${many(search.answers, 'answer')}. ${search.ownCited} of those answers went on to cite one.`],
      bullets: bullets.length ? bullets : undefined,
    });
  }

  const actions = nextActions({
    brands,
    answers,
    labels,
    prompts: prompts.map((p) => ({ text: p.text, total: p.total, hits: p.hits, top: p.top, namesOwn: namesOwn(p.text) })),
  });
  if (actions.length) {
    // Second, right after the headline numbers, so the reader sees what to do before the detail.
    sections.splice(1, 0, {
      title: 'What to do next',
      text: ['Ranked by how many answers each step touches. The list is worked out from the saved answers by fixed rules, with no AI call, so treat it as where to look first.'],
      table: { head: ['#', 'Do this', 'Why', 'Area'], rows: actions.map((a, i) => [String(i + 1), a.title, a.why, a.area]) },
    });
  }

  const others = untrackedNames(answers, brands);
  if (others.length) {
    sections.push({ title: 'Names you do not track', text: ['These came up too. Add one as a competitor to count it in past answers as well.'], bullets: others.map((o) => `${o.name}: ${many(o.answers, 'answer')}`) });
  }

  const notes = [demo ? 'These are made-up sample answers from demo mode. No AI model was asked.' : 'These are answers from the AI companies’ APIs. Their apps can answer differently.'];
  const fewest = Math.min(...prompts.map((p) => p.total));
  if (fewest < 10) notes.push(`Some prompts have only ${many(fewest, 'answer')}, so treat results for a single prompt as an early sign.`);
  for (const p of unique(failed.map((f) => f.provider))) {
    const theirs = failed.filter((f) => f.provider === p);
    notes.push(`${many(theirs.length, `${label(p)} call`)} failed, so ${label(p)} counts for less here.`);
  }
  if (skipped && skipped.calls > 0) notes.push(`${many(skipped.calls, 'call')} ${skipped.calls === 1 ? 'was' : 'were'} never made.${skipped.note ? ` ${plain(skipped.note)}` : ''}`);
  const silent = providers.filter((p) => !answers.some((a) => a.provider === p && a.webSearch));
  if (silent.length) notes.push(`${list(silent.map(label))} answered without web search, so no cited pages are counted for it.`);
  const priced = answers.filter((a) => typeof a.cost === 'number');
  const cost = priced.reduce((sum, a) => sum + a.cost!, 0);
  const unpriced = providers.filter((p) => answers.some((a) => a.provider === p && typeof a.cost !== 'number'));
  if (cost > 0) notes.push(`Estimated cost: $${cost.toFixed(2)}.${unpriced.length ? ` This leaves out ${list(unpriced.map(label))}, which has no price set.` : ''}`);
  sections.push({ title: 'Good to know', bullets: notes });
  return sections;
}

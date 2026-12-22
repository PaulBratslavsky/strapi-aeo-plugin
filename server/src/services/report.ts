import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { PluginConfig, ProviderId } from '../config';
import { findMentions, findSpans } from '../lib/mentions';
import { PROVIDERS } from '../lib/providers';
import { brandStats, dailySeries, dayFormatter, gapStats, promptMatrix, searchStats, siteStats, untrackedNames, type AnswerRow } from '../lib/stats';
import { summarize } from '../lib/summary';
import { PLUGIN_ID, UID } from '../pluginId';

const { ValidationError, NotFoundError } = errors;
const DAY = 86_400_000;
const PAGE = 5000;
const COLUMNS = ['id', 'promptId', 'provider', 'askedAt', 'webSearch', 'searches', 'mentions', 'sentiments', 'others', 'citations', 'queries', 'found', 'cost'];

export interface Filters {
  days: number;
  provider?: string;
  topic?: string;
  /** "plain" leaves out prompts that name a brand, "branded" keeps only those. */
  wording?: string;
  timezone: string;
}

export function readFilters(query: any): Filters {
  const days = Number(query.days ?? 30);
  if (![7, 14, 30, 90].includes(days)) throw new ValidationError('days must be 7, 14, 30 or 90');
  if (query.provider && !(query.provider in PROVIDERS)) throw new ValidationError('Unknown provider');
  let timezone = typeof query.timezone === 'string' ? query.timezone : 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    timezone = 'UTC';
  }
  return {
    days,
    timezone,
    provider: query.provider || undefined,
    topic: typeof query.topic === 'string' && query.topic ? query.topic : undefined,
    wording: ['plain', 'branded'].includes(query.wording) ? query.wording : undefined,
  };
}

const report = ({ strapi }: { strapi: Core.Strapi }) => {
  const saved = () => strapi.plugin(PLUGIN_ID).service('settings');
  const catalog = () => strapi.plugin(PLUGIN_ID).service('catalog');
  const answers = () => strapi.db.query(UID.answer as any);

  async function load(filters: Filters, periods = 1) {
    const [brands, allPrompts] = await Promise.all([catalog().brands(), catalog().prompts()]);
    const prompts = allPrompts.filter(
      (p: any) => (!filters.topic || p.topic === filters.topic) && (!filters.wording || p.branded === (filters.wording === 'branded'))
    );
    const wanted = new Set(prompts.map((p: any) => p.id));
    const demo: boolean = await saved().demo();
    const end = Date.now();
    const start = end - filters.days * DAY;
    const rows: AnswerRow[] = [];
    let lastId = 0;
    for (;;) {
      const batch = await answers().findMany({
        select: COLUMNS,
        where: {
          id: { $gt: lastId },
          ok: true,
          demo,
          askedAt: { $gte: new Date(end - filters.days * DAY * periods).toISOString() },
          ...(filters.provider ? { provider: filters.provider } : {}),
        },
        orderBy: { id: 'asc' },
        limit: PAGE,
      });
      rows.push(...batch.filter((r: any) => wanted.has(r.promptId)));
      if (batch.length < PAGE) break;
      lastId = batch[batch.length - 1].id;
    }
    const time = (r: AnswerRow) => new Date(r.askedAt).getTime();
    return { brands, prompts, demo, now: rows.filter((r) => time(r) >= start), before: rows.filter((r) => time(r) < start) };
  }

  return {
    async overview(filters: Filters) {
      const { brands, prompts, now, before } = await load(filters, 2);
      const providers = Object.keys(PROVIDERS).filter((p) => now.some((a) => a.provider === p));
      const sites = siteStats(now, brands);
      const costs = now.map((a: any) => a.cost).filter((c) => typeof c === 'number');
      return {
        answers: now.length,
        providers,
        brands: brands.map((b: any) => brandStats(b, now, before, providers)),
        series: dailySeries(now, brands, dayFormatter(filters.timezone)),
        matrix: promptMatrix(now, prompts, brands),
        ownCitationRate: sites.ownRate,
        topSites: sites.sites.slice(0, 5).map(({ pages, ...s }) => s),
        untracked: untrackedNames(now, brands),
        cost: { total: costs.reduce((a, b) => a + b, 0), priced: costs.length, answers: now.length },
      };
    },

    async citations(filters: Filters) {
      const { brands, now } = await load(filters);
      return { ...siteStats(now, brands), search: searchStats(now, brands), gaps: gapStats(now, brands) };
    },

    async prompts(filters: Filters) {
      const { brands, prompts, now } = await load(filters);
      return { brands, prompts: promptMatrix(now, prompts, brands) };
    },

    async prompt(id: string, filters: Filters, page: number) {
      const { brands, prompts, now, demo } = await load({ ...filters, topic: undefined, wording: undefined });
      const prompt = prompts.find((p: any) => p.id === id);
      if (!prompt) throw new NotFoundError('Prompt not found');
      const mine = now.filter((a) => a.promptId === id);
      const pageSize = 10;
      const [rows, total] = await answers().findWithCount({
        where: {
          promptId: id,
          demo,
          askedAt: { $gte: new Date(Date.now() - filters.days * DAY).toISOString() },
          ...(filters.provider ? { provider: filters.provider } : {}),
        },
        orderBy: { id: 'desc' },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      return {
        prompt,
        answers: mine.length,
        brands: brands.map((b: any) => brandStats(b, mine, [], [])),
        page,
        pages: Math.max(1, Math.ceil(total / pageSize)),
        items: rows.map((r: any) => ({
          id: r.documentId, provider: r.provider, model: r.model, askedAt: r.askedAt, attempt: r.attempt,
          ok: r.ok, error: r.error, text: r.text ?? '', webSearch: r.webSearch, searches: r.searches,
          citations: r.citations ?? [], queries: r.queries ?? [], found: r.found ?? [], sentiments: r.sentiments ?? {}, spans: findSpans(r.text ?? '', brands),
        })),
      };
    },

    /** A written report of one run, or of the latest one. */
    async run(id?: string) {
      const demo: boolean = await saved().demo();
      const runs = strapi.db.query(UID.run as any);
      const run = await runs.findOne({ where: { demo, ...(id ? { documentId: id } : {}) }, orderBy: { id: 'desc' } });
      if (!run) {
        if (id) throw new NotFoundError('Run not found');
        return null;
      }
      const before = await runs.findOne({ where: { demo, status: 'finished', id: { $lt: run.id } }, orderBy: { id: 'desc' } });
      const of = (runId?: string) => (runId ? answers().findMany({ select: [...COLUMNS, 'promptText', 'model', 'ok', 'error'], where: { runId }, orderBy: { id: 'asc' } }) : []);
      const [brands, rows, previous] = await Promise.all([catalog().brands(), of(run.documentId), of(before?.documentId)]);
      const own = brands.filter((b: any) => b.isOwn);
      const good = rows.filter((r: any) => r.ok);
      const running = run.status === 'running';
      // A finished run also counts the calls it never made. A running one only knows its saved answers.
      const failed = running ? rows.length - good.length : Math.max(run.failed ?? 0, rows.length - good.length);
      const skipped = Math.max(0, failed - (rows.length - good.length));
      const notices: string[] = [];
      if (demo) notices.push('Demo data. These answers are made-up samples, not answers from any AI model.');
      if (running) notices.push(`This run was still going when this report was made (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC). It covers the answers so far.`);
      else if (run.status !== 'finished') notices.push(`This run did not complete (${run.status}). It covers the answers saved before that.`);
      return {
        run: { id: run.documentId, status: run.status, startedAt: run.startedAt, total: run.total, succeeded: good.length, failed, demo },
        notices,
        brand: own[0]?.name ?? null,
        sections: summarize({
          brands,
          answers: good,
          failed: rows.filter((r: any) => !r.ok),
          previous: previous.filter((r: any) => r.ok),
          labels: Object.fromEntries(Object.values(PROVIDERS).map((p) => [p.id, p.label])),
          namesOwn: (prompt) => findMentions(prompt, own).length > 0,
          demo,
          skipped: { calls: skipped, note: run.note ?? null },
        }),
      };
    },

    /** What the admin may know about the config. Keys never leave the server, only whether one is set. */
    async settings() {
      const c: PluginConfig = await saved().config();
      const ready: ProviderId[] = strapi.plugin(PLUGIN_ID).service('runner').readyIn(c);
      const prompts = await catalog().prompts();
      const active = prompts.filter((p: any) => p.active).length;
      const averages = await Promise.all(
        ready.map(async (provider) => {
          const last = await answers().findMany({ select: ['cost'], where: { provider, ok: true, demo: false }, orderBy: { id: 'desc' }, limit: 50 });
          const costs = last.map((r: any) => r.cost).filter((x: any) => typeof x === 'number');
          return costs.length ? costs.reduce((a: number, b: number) => a + b, 0) / costs.length : null;
        })
      );
      return {
        demo: c.demo,
        providers: Object.values(PROVIDERS).map((p) => ({
          id: p.id, label: p.label, envVar: p.envVar, webSearch: p.webSearch,
          model: c.providers[p.id]?.model, enabled: !!c.providers[p.id]?.enabled, hasKey: !!c.providers[p.id]?.apiKey, ready: ready.includes(p.id),
        })),
        runsPerPrompt: c.runsPerPrompt,
        maxCallsPerRun: c.maxCallsPerRun,
        schedule: c.schedule,
        classifier: { enabled: c.classifier.enabled && !!c.providers.anthropic?.apiKey, model: c.classifier.model },
        country: c.country ?? null,
        activePrompts: active,
        topics: [...new Set(prompts.map((p: any) => p.topic))].sort(),
        callsPerRun: active * c.runsPerPrompt * ready.length,
        /** From real answers already saved. null until every ready model has at least one. */
        costPerRun: averages.length && averages.every((a) => a !== null) ? averages.reduce((sum, a) => sum! + a! * active * c.runsPerPrompt, 0) : null,
      };
    },
  };
};

export default report;

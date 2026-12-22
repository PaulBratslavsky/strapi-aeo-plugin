import { randomBytes } from 'node:crypto';

import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { PluginConfig, Price, ProviderId } from '../config';
import { classify } from '../lib/classifier';
import { demoAnswer, random } from '../lib/demo';
import { safeMessage, stopsProvider } from '../lib/errors';
import { findMentions } from '../lib/mentions';
import { PROVIDERS } from '../lib/providers';
import { PLUGIN_ID, UID } from '../pluginId';
import type { Brand } from './catalog';

const { ApplicationError, ValidationError } = errors;
/** After this many failures in a row, stop spending on that provider for this run. */
const GIVE_UP_AFTER = 5;
/** Keeps the made-up answers to a sensible number on a long prompt list. */
const DEMO_PROMPTS = 50;

interface Job {
  prompt: { id: string; text: string };
  attempt: number;
}

interface Current {
  runId: string;
  total: number;
  succeeded: number;
  failed: number;
  startedAt: string;
  abort: AbortController;
  finished: Promise<void>;
}

const costOf = (price: Price | null, input: number, output: number, searches: number) =>
  price ? (input * price.input + output * price.output) / 1e6 + (searches * price.search) / 1e3 : null;

const runner = ({ strapi }: { strapi: Core.Strapi }) => {
  let current: Current | null = null;
  let starting = false;
  let filling: Promise<void> | null = null;
  /** True while demo mode is being switched, so no run starts on a mode that is about to change. */
  let switching = false;

  const docs = (uid: string) => strapi.documents(uid as any) as any;
  const catalog = () => strapi.plugin(PLUGIN_ID).service('catalog');
  const saved = () => strapi.plugin(PLUGIN_ID).service('settings');
  const readyIn = (settings: PluginConfig) =>
    (Object.keys(PROVIDERS) as ProviderId[]).filter((id) => {
      const p = settings.providers[id];
      return p?.enabled && (settings.demo || !!p.apiKey);
    });

  async function askOnce(settings: PluginConfig, runId: string, id: ProviderId, job: Job, brands: Brand[], signal: AbortSignal) {
    const provider = PROVIDERS[id];
    const base = {
      runId,
      promptId: job.prompt.id,
      promptText: job.prompt.text,
      provider: id,
      attempt: job.attempt,
      webSearch: provider.webSearch,
      demo: settings.demo,
    };
    const secrets = Object.values(settings.providers).map((p) => p.apiKey);
    try {
      const demo = settings.demo
        ? demoAnswer(job.prompt.text, brands, id, provider.webSearch, random(Math.floor(Math.random() * 1e9) + 1))
        : null;
      const answer = demo ?? (await provider.ask({ prompt: job.prompt.text, config: settings.providers[id], country: settings.country, signal }));
      const mentions = findMentions(answer.text, brands);
      let sentiments = demo?.sentiments ?? {};
      let others = demo?.others ?? [];
      let cost = demo ? 0 : costOf(settings.providers[id].price, answer.inputTokens, answer.outputTokens, answer.searches);
      const key = settings.providers.anthropic?.apiKey;
      if (!demo && settings.classifier.enabled && key) {
        try {
          const labels = await classify({
            answer: answer.text,
            prompt: job.prompt.text,
            brands: brands.filter((b) => mentions.some((m) => m.brandId === b.id)),
            apiKey: key,
            model: settings.classifier.model,
            baseURL: settings.classifier.baseURL ?? settings.providers.anthropic.baseURL,
            signal,
          });
          sentiments = labels.sentiments;
          others = labels.others;
          const extra = costOf(settings.classifier.price, labels.inputTokens, labels.outputTokens, 0);
          if (cost !== null && extra !== null) cost += extra;
        } catch (error) {
          if (signal.aborted) throw error;
          strapi.log.warn(`[aeo-tracker] Tone check failed, answer kept: ${safeMessage(error, secrets)}`);
        }
      }
      await docs(UID.answer).create({
        data: {
          ...base,
          ok: true,
          model: answer.model,
          text: answer.text,
          searches: answer.searches,
          citations: answer.citations,
          queries: answer.queries ?? [],
          found: answer.found ?? [],
          mentions,
          sentiments,
          others,
          inputTokens: answer.inputTokens,
          outputTokens: answer.outputTokens,
          cost,
          askedAt: new Date().toISOString(),
        },
      });
      return null;
    } catch (error) {
      if (signal.aborted) throw error;
      const message = safeMessage(error, secrets);
      await docs(UID.answer).create({
        data: { ...base, ok: false, model: settings.providers[id].model, error: message, askedAt: new Date().toISOString() },
      });
      return { message, stop: stopsProvider(error) };
    }
  }

  async function runProvider(settings: PluginConfig, state: Current, id: ProviderId, jobs: Job[], brands: Brand[], notes: string[]) {
    const queue = [...jobs];
    let failuresInRow = 0;
    const worker = async () => {
      while (queue.length && !state.abort.signal.aborted) {
        const job = queue.shift()!;
        const failure = await askOnce(settings, state.runId, id, job, brands, state.abort.signal);
        if (!failure) {
          state.succeeded += 1;
          failuresInRow = 0;
          continue;
        }
        state.failed += 1;
        failuresInRow += 1;
        if (queue.length && (failure.stop || failuresInRow >= GIVE_UP_AFTER)) {
          state.failed += queue.length;
          notes.push(`${PROVIDERS[id].label} stopped early, ${queue.length} calls not made. ${failure.message}`);
          queue.length = 0;
        }
      }
    };
    await Promise.all(Array.from({ length: settings.concurrency }, worker));
  }

  async function work(settings: PluginConfig, state: Current, jobs: Job[], providers: ProviderId[], brands: Brand[]) {
    const notes: string[] = [];
    let status = 'finished';
    try {
      const results = await Promise.allSettled(providers.map((id) => runProvider(settings, state, id, jobs, brands, notes)));
      const broken = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (state.abort.signal.aborted) status = 'stopped';
      else if (broken) throw broken.reason;
      else if (!state.succeeded) status = 'failed';
    } catch (error) {
      status = 'failed';
      notes.push(safeMessage(error));
      strapi.log.error(`[aeo-tracker] Run failed: ${safeMessage(error)}`);
    }
    try {
      await docs(UID.run).update({
        documentId: state.runId,
        data: { status, succeeded: state.succeeded, failed: state.failed, note: notes.join(' ') || null, finishedAt: new Date().toISOString() },
      });
    } catch (error) {
      strapi.log.error(`[aeo-tracker] Could not save the end of a run: ${safeMessage(error)}`);
    } finally {
      current = null;
    }
  }

  /** Sixty days of made-up answers, so demo mode has something to show and to compare with. */
  async function addDemoAnswers() {
    const answers = strapi.db.query(UID.answer as any);
    if (await answers.count({ where: { demo: true } })) return;
    const [brands, prompts] = [await catalog().brands(), (await catalog().prompts()).slice(0, DEMO_PROMPTS)];
    const rnd = random(7);
    const rows: any[] = [];
    for (let day = 59; day >= 0; day -= 1) {
      const askedAt = new Date(Date.now() - day * 86_400_000 - 60_000).toISOString();
      for (const prompt of prompts) {
        for (const provider of Object.values(PROVIDERS)) {
          const a = demoAnswer(prompt.text, brands, provider.id, provider.webSearch, rnd, (30 - day) * 0.003);
          rows.push({
            documentId: randomBytes(12).toString('hex'), promptId: prompt.id, promptText: prompt.text, provider: provider.id,
            model: 'demo', attempt: 1, ok: true, text: a.text, webSearch: provider.webSearch, searches: a.searches, citations: a.citations,
            mentions: findMentions(a.text, brands), sentiments: a.sentiments, others: a.others, inputTokens: 0, outputTokens: 0, cost: 0, askedAt, demo: true,
          });
        }
      }
    }
    try {
      for (let i = 0; i < rows.length; i += 25) await answers.createMany({ data: rows.slice(i, i + 25) });
    } catch (error) {
      // Half a history would pass for a full one next time, so take it out again.
      await answers.deleteMany({ where: { demo: true, model: 'demo', runId: { $null: true } } }).catch(() => undefined);
      throw error;
    }
    strapi.log.info(`[aeo-tracker] Demo mode: added ${rows.length} made-up answers`);
  }

  return {
    readyIn,

    async start(options: { trigger: 'manual' | 'schedule'; promptIds?: string[]; expectDemo?: boolean }) {
      if (current || starting) throw new ApplicationError('A run is already going');
      if (switching) throw new ApplicationError('Demo mode is being switched. Try again in a moment.');
      starting = true;
      try {
        // Read once, so a key changed during a run applies from the next one.
        const settings = (await saved().config()) as PluginConfig;
        // The person confirmed a free demo run or a paid one. Never start the other kind.
        if (typeof options.expectDemo === 'boolean' && options.expectDemo !== settings.demo) {
          throw new ApplicationError(
            settings.demo
              ? 'Demo mode was switched on since you opened this. Nothing was started. Check and start again.'
              : 'Demo mode was switched off since you opened this, so this run would make paid calls. Nothing was started. Check and start again.'
          );
        }
        const providers = readyIn(settings);
        if (!providers.length) {
          throw new ValidationError(`No AI model is ready. Add an API key under Settings > AEO Tracker.`);
        }
        const prompts = (await catalog().prompts()).filter((p: any) => (options.promptIds ? options.promptIds.includes(p.id) : p.active));
        if (!prompts.length) throw new ValidationError('There are no active prompts to run');
        const jobs: Job[] = [];
        for (let attempt = 1; attempt <= settings.runsPerPrompt; attempt += 1) {
          for (const prompt of prompts) jobs.push({ prompt, attempt });
        }
        const total = jobs.length * providers.length;
        if (total > settings.maxCallsPerRun) {
          throw new ValidationError(`This run would make ${total} calls, and maxCallsPerRun is ${settings.maxCallsPerRun}. Pause some prompts or raise the limit in the plugin config.`);
        }
        const startedAt = new Date().toISOString();
        const run = await docs(UID.run).create({
          data: { status: 'running', trigger: options.trigger, startedAt, total, succeeded: 0, failed: 0, demo: settings.demo },
        });
        const brands = await catalog().brands();
        const state: Current = { runId: run.documentId, total, succeeded: 0, failed: 0, startedAt, abort: new AbortController(), finished: Promise.resolve() };
        current = state;
        state.finished = work(settings, state, jobs, providers, brands);
        return this.status();
      } finally {
        starting = false;
      }
    },

    status() {
      if (!current) return { running: false };
      const { total, succeeded, failed, startedAt, abort } = current;
      return { running: true, total, succeeded, failed, startedAt, stopping: abort.signal.aborted };
    },

    async stop() {
      const state = current;
      state?.abort.abort();
      await state?.finished;
    },

    async recent() {
      const runs = await strapi.db.query(UID.run as any).findMany({ where: { demo: await saved().demo() }, orderBy: { id: 'desc' }, limit: 20 });
      return runs.map((r: any) => ({
        id: r.documentId, status: r.status, trigger: r.trigger, startedAt: r.startedAt, finishedAt: r.finishedAt,
        total: r.total, succeeded: r.succeeded, failed: r.failed, note: r.note,
      }));
    },

    /** A run lives in memory, so one that was going when Strapi stopped cannot resume. */
    async closeInterrupted() {
      await strapi.db.query(UID.run as any).updateMany({
        where: { status: 'running' },
        data: { status: 'interrupted', finishedAt: new Date().toISOString(), note: 'Strapi restarted during this run. The answers saved before that are kept.' },
      });
    },

    /** Runs a change of demo mode with no run going and none able to start. */
    async whileIdle<T>(change: () => Promise<T>): Promise<T> {
      if (current || starting) throw new ApplicationError('A run is going. Stop it or wait for it to finish, then switch demo mode.');
      if (switching) throw new ApplicationError('Demo mode is already being switched');
      switching = true;
      try {
        return await change();
      } finally {
        switching = false;
      }
    },

    /** Does nothing when there are demo answers already. */
    async fillDemo() {
      filling ??= addDemoAnswers().finally(() => {
        filling = null;
      });
      await filling;
    },
  };
};

export default runner;

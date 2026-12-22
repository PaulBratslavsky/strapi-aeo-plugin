import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { PluginConfig } from '../config';
import { findMentions } from '../lib/mentions';
import { FORMAT, VERSION, readTransfer } from '../lib/transfer';
import { hostOf } from '../lib/urls';
import { UID } from '../pluginId';
import { SEED_BRANDS, SEED_PROMPTS } from '../seed';

const { ValidationError, NotFoundError } = errors;
const KINDS = ['Headless', 'Enterprise', 'General'];
const MAX_PROMPT = 1000;

export interface Brand {
  id: string;
  name: string;
  website: string | null;
  domains: string[];
  kind: string;
  aliases: string[];
  ignorePhrases: string[];
  caseSensitive: boolean;
  isOwn: boolean;
}

const list = (value: unknown, label: string): string[] => {
  if (value == null) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) throw new ValidationError(`${label} must be a list of text`);
  return [...new Set(value.map((v: string) => v.trim()).filter(Boolean))].slice(0, 50).map((v) => v.slice(0, 100));
};

/** Text such as "false" would otherwise count as true. */
const flag = (value: unknown, fallback: boolean, label: string): boolean => {
  if (value == null) return fallback;
  if (typeof value !== 'boolean') throw new ValidationError(`${label} must be true or false`);
  return value;
};

/** Says which item in an import file is wrong. */
const checked = async <T>(name: string, check: () => T | Promise<T>): Promise<T> => {
  try {
    return await check();
  } catch (error) {
    if (error instanceof ValidationError) throw new ValidationError(`"${name.trim().slice(0, 60)}": ${error.message}. Nothing was imported.`);
    throw error;
  }
};

const catalog = ({ strapi }: { strapi: Core.Strapi }) => {
  const docs = (uid: string) => strapi.documents(uid as any) as any;
  const rows = (uid: string) => strapi.db.query(uid as any);
  const toBrand = (r: any): Brand => ({
    id: r.documentId,
    name: r.name,
    website: r.website ?? null,
    domains: r.domains ?? [],
    kind: r.kind ?? 'Headless',
    aliases: r.aliases ?? [],
    ignorePhrases: r.ignorePhrases ?? [],
    caseSensitive: !!r.caseSensitive,
    isOwn: !!r.isOwn,
  });

  return {
    async brands(): Promise<Brand[]> {
      const found = await rows(UID.brand).findMany({ orderBy: { id: 'asc' } });
      return found.map(toBrand).sort((a, b) => Number(b.isOwn) - Number(a.isOwn));
    },

    async cleanBrand(input: any, id?: string) {
      const name = typeof input?.name === 'string' ? input.name.trim() : '';
      if (!name || name.length > 100) throw new ValidationError('Enter a name of 1 to 100 characters');
      const others = (await this.brands()).filter((b) => b.id !== id);
      if (others.some((b) => b.name.toLowerCase() === name.toLowerCase())) throw new ValidationError(`${name} is already on the list`);
      const website = typeof input.website === 'string' && input.website.trim() ? hostOf(input.website.trim()) : null;
      if (input.website?.trim?.() && !website?.includes('.')) throw new ValidationError('Enter the website as an address, such as example.com');
      const domains = [...new Set(list(input.domains, 'Other domains').map((d) => {
        const host = hostOf(d);
        if (!host?.includes('.')) throw new ValidationError(`Enter each other domain as an address, such as example.com. "${d}" is not one`);
        return host;
      }))].filter((d) => d !== website);
      return {
        name,
        website,
        domains,
        kind: KINDS.includes(input.kind) ? input.kind : 'Headless',
        aliases: list(input.aliases, 'Other spellings'),
        ignorePhrases: list(input.ignorePhrases, 'Phrases to ignore'),
        caseSensitive: flag(input.caseSensitive, false, 'caseSensitive'),
      };
    },

    async createBrand(input: any) {
      const data = await this.cleanBrand(input);
      const created = await docs(UID.brand).create({ data: { ...data, isOwn: false } });
      await this.recount();
      return toBrand(created);
    },

    async updateBrand(id: string, input: any) {
      if (!(await docs(UID.brand).findOne({ documentId: id }))) throw new NotFoundError('Brand not found');
      const data = await this.cleanBrand(input, id);
      const updated = await docs(UID.brand).update({ documentId: id, data });
      await this.recount();
      return toBrand(updated);
    },

    async deleteBrand(id: string) {
      const brand = await docs(UID.brand).findOne({ documentId: id });
      if (!brand) throw new NotFoundError('Brand not found');
      if (brand.isOwn) throw new ValidationError('Your own brand can be edited but not removed');
      await docs(UID.brand).delete({ documentId: id });
      await this.recount();
    },

    /** Checks every saved answer against the current brand list again. No API calls. */
    async recount() {
      const brands = await this.brands();
      let lastId = 0;
      for (;;) {
        const batch = await rows(UID.answer).findMany({
          select: ['id', 'text', 'mentions'],
          where: { id: { $gt: lastId }, ok: true },
          orderBy: { id: 'asc' },
          limit: 200,
        });
        if (!batch.length) return;
        for (const row of batch) {
          const mentions = findMentions(row.text ?? '', brands);
          if (JSON.stringify(mentions) !== JSON.stringify(row.mentions ?? [])) {
            await rows(UID.answer).update({ where: { id: row.id }, data: { mentions } });
          }
        }
        lastId = batch[batch.length - 1].id;
      }
    },

    async prompts() {
      const [found, brands] = await Promise.all([rows(UID.prompt).findMany({ orderBy: { id: 'asc' } }), this.brands()]);
      return found.map((r: any) => ({
        id: r.documentId as string,
        text: r.text as string,
        topic: (r.topic ?? 'General') as string,
        active: r.active !== false,
        /** Names a tracked brand, so that brand is bound to come up in the answers. */
        branded: findMentions(r.text, brands).length > 0,
      }));
    },

    cleanPrompt(input: any) {
      const text = typeof input?.text === 'string' ? input.text.trim() : '';
      if (!text || text.length > MAX_PROMPT) throw new ValidationError(`Enter a prompt of 1 to ${MAX_PROMPT} characters`);
      const topic = typeof input.topic === 'string' ? input.topic.trim().slice(0, 60) : '';
      return { text, topic: topic || 'General', active: flag(input.active, true, 'active') };
    },

    async createPrompts(items: unknown) {
      if (!Array.isArray(items) || !items.length || items.length > 100) throw new ValidationError('Add 1 to 100 prompts at a time');
      const cleaned = items.map((i) => this.cleanPrompt(i));
      const seen = new Set((await this.prompts()).map((p) => p.text.toLowerCase()));
      let added = 0;
      for (const data of cleaned) {
        if (seen.has(data.text.toLowerCase())) continue;
        seen.add(data.text.toLowerCase());
        await docs(UID.prompt).create({ data });
        added += 1;
      }
      return { added, skipped: cleaned.length - added };
    },

    async updatePrompt(id: string, input: any) {
      const existing = await docs(UID.prompt).findOne({ documentId: id });
      if (!existing) throw new NotFoundError('Prompt not found');
      const data = this.cleanPrompt({ ...existing, ...input });
      if (data.text !== existing.text && (await rows(UID.answer).count({ where: { promptId: id } }))) {
        throw new ValidationError('This prompt already has answers. Pause it and add the new wording as its own prompt, so the two are not mixed.');
      }
      await docs(UID.prompt).update({ documentId: id, data });
    },

    async deletePrompt(id: string) {
      if (!(await docs(UID.prompt).findOne({ documentId: id }))) throw new NotFoundError('Prompt not found');
      await docs(UID.prompt).delete({ documentId: id });
      await rows(UID.answer).deleteMany({ where: { promptId: id } });
    },

    /** Brands and prompts to move to another Strapi. No answers and no API keys. */
    async exportSetup() {
      const [brands, prompts] = await Promise.all([this.brands(), this.prompts()]);
      return {
        format: FORMAT,
        version: VERSION,
        exportedAt: new Date().toISOString(),
        brands: brands.map(({ id, ...brand }) => brand),
        prompts: prompts.map(({ text, topic, active }) => ({ text, topic, active })),
      };
    },

    /** Adds what is new and updates what matches. Never deletes, and leaves your own brand alone. */
    async importSetup(input: unknown) {
      const file = readTransfer(input);
      const result = { brands: { added: 0, updated: 0 }, prompts: { added: 0, updated: 0 }, addedAsCompetitor: [] as string[], ownKept: null as string | null };
      await strapi.db.transaction(async () => {
        const current = await this.brands();
        const brandIds = new Map(current.map((b) => [b.name.toLowerCase(), b.id]));
        const own = current.find((b) => b.isOwn);
        for (const item of file.brands) {
          const id = brandIds.get(item.name.trim().toLowerCase());
          const data = await checked(item.name, () => this.cleanBrand(item, id));
          // A file from before other domains existed says nothing about them, so the saved ones stay.
          if (id && item.domains === undefined) delete (data as any).domains;
          if (id && id === own?.id) {
            result.ownKept = own.name;
            continue;
          }
          if (id) await docs(UID.brand).update({ documentId: id, data });
          else {
            await docs(UID.brand).create({ data: { ...data, isOwn: false } });
            if (item.isOwn) result.addedAsCompetitor.push(data.name);
          }
          result.brands[id ? 'updated' : 'added'] += 1;
        }
        const promptIds = new Map((await this.prompts()).map((p) => [p.text.trim().toLowerCase(), p.id]));
        for (const item of file.prompts) {
          const id = promptIds.get(item.text.trim().toLowerCase());
          const { text, topic, active } = await checked(item.text, () => this.cleanPrompt(item));
          // The saved wording stays, because its answers belong to it.
          if (id) await docs(UID.prompt).update({ documentId: id, data: { topic, active } });
          else await docs(UID.prompt).create({ data: { text, topic, active } });
          result.prompts[id ? 'updated' : 'added'] += 1;
        }
        // Inside the transaction, so an error always means that nothing was imported.
        if (result.brands.added || result.brands.updated) await this.recount();
      });
      return result;
    },

    async seed() {
      const config = strapi.config.get('plugin::aeo-tracker') as PluginConfig;
      const store = strapi.store({ type: 'plugin', name: 'aeo-tracker', key: 'seeded' });
      if (!config.seed || (await store.get({}))) return;
      if (!(await rows(UID.brand).count())) {
        for (const b of SEED_BRANDS) {
          await docs(UID.brand).create({ data: { domains: [], aliases: [], ignorePhrases: [], caseSensitive: false, isOwn: false, ...b } });
        }
      }
      if (!(await rows(UID.prompt).count())) for (const data of SEED_PROMPTS) await docs(UID.prompt).create({ data });
      await store.set({ value: true });
    },
  };
};

export default catalog;

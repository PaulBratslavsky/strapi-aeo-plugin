import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { PluginConfig, ProviderId } from '../config';
import { decrypt, encrypt } from '../lib/crypto';
import { PROVIDERS } from '../lib/providers';
import { PLUGIN_ID } from '../pluginId';

const { ApplicationError, ValidationError } = errors;
const IDS = Object.keys(PROVIDERS) as ProviderId[];

/** What was saved under Settings: API keys and demo mode. It wins over .env and the config file. */
const settings = ({ strapi }: { strapi: Core.Strapi }) => {
  const config = () => strapi.config.get(`plugin::${PLUGIN_ID}`) as PluginConfig;
  const store = (id: ProviderId) => strapi.store({ type: 'plugin', name: PLUGIN_ID, key: `apiKey_${id}` });
  const demoStore = () => strapi.store({ type: 'plugin', name: PLUGIN_ID, key: 'demo' });
  const secret = () => {
    const value = strapi.config.get('admin.secrets.encryptionKey') || strapi.config.get('admin.auth.secret');
    if (!value) throw new ApplicationError('Set ENCRYPTION_KEY in .env before saving API keys');
    return String(value);
  };
  const check = (id: string) => {
    if (!IDS.includes(id as ProviderId)) throw new ValidationError('Unknown AI provider');
    return id as ProviderId;
  };

  async function resolve(id: ProviderId) {
    const saved = (await store(id).get()) as string | null;
    const own = saved ? decrypt(saved, secret()) : null;
    const apiKey = own ?? config().providers[id]?.apiKey;
    return { apiKey, source: own ? 'admin' : apiKey ? 'config' : null, unreadable: !!saved && !own };
  }

  async function demo(): Promise<boolean> {
    const saved = await demoStore().get();
    return typeof saved === 'boolean' ? saved : config().demo;
  }

  /** Where each key comes from. The keys themselves never leave the server. */
  async function list() {
    const providers = await Promise.all(
      IDS.map(async (id) => {
        const { source, unreadable } = await resolve(id);
        return { id, label: PROVIDERS[id].label, envVar: PROVIDERS[id].envVar, source, unreadable };
      })
    );
    return { demo: await demo(), schedule: config().schedule.enabled, providers };
  }

  return {
    list,
    demo,

    /** The plugin config with the saved keys and demo mode put over it. */
    async config(): Promise<PluginConfig> {
      const base = config();
      const entries = await Promise.all(IDS.map(async (id) => [id, { ...base.providers[id], apiKey: (await resolve(id)).apiKey }]));
      return { ...base, demo: await demo(), providers: Object.fromEntries(entries) };
    },

    async setDemo(value: unknown) {
      if (typeof value !== 'boolean') throw new ValidationError('demo must be true or false');
      const runner = strapi.plugin(PLUGIN_ID).service('runner');
      // A run keeps the mode it started with, so the switch waits until none is going.
      await runner.whileIdle(async () => {
        // Sample answers first: if making them fails, the mode stays as it was.
        if (value) await runner.fillDemo();
        await demoStore().set({ value });
      });
      return list();
    },

    async save(id: string, apiKey: unknown) {
      const provider = check(id);
      const value = typeof apiKey === 'string' ? apiKey.trim() : '';
      if (!value || value.length > 500 || /\s/.test(value)) throw new ValidationError('Enter an API key without spaces');
      await store(provider).set({ value: encrypt(value, secret()) });
      return list();
    },

    async remove(id: string) {
      await store(check(id)).delete();
      return list();
    },
  };
};

export default settings;

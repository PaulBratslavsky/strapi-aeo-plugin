import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { PluginConfig, ProviderId } from '../config';
import { decrypt, encrypt } from '../lib/crypto';
import { PROVIDERS } from '../lib/providers';
import { PLUGIN_ID } from '../pluginId';

const { ApplicationError, ValidationError } = errors;
const IDS = Object.keys(PROVIDERS) as ProviderId[];

/** API keys saved under Settings. A saved key wins over the one from .env or the config file. */
const keys = ({ strapi }: { strapi: Core.Strapi }) => {
  const config = () => strapi.config.get(`plugin::${PLUGIN_ID}`) as PluginConfig;
  const store = (id: ProviderId) => strapi.store({ type: 'plugin', name: PLUGIN_ID, key: `apiKey_${id}` });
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

  /** Where each key comes from. The keys themselves never leave the server. */
  async function list() {
    const providers = await Promise.all(
      IDS.map(async (id) => {
        const { source, unreadable } = await resolve(id);
        return { id, label: PROVIDERS[id].label, envVar: PROVIDERS[id].envVar, source, unreadable };
      })
    );
    return { demo: config().demo, providers };
  }

  return {
    list,

    /** The plugin config with the saved keys put over it. */
    async config(): Promise<PluginConfig> {
      const base = config();
      const entries = await Promise.all(IDS.map(async (id) => [id, { ...base.providers[id], apiKey: (await resolve(id)).apiKey }]));
      return { ...base, providers: Object.fromEntries(entries) };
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

export default keys;

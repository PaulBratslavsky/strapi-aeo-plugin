export type ProviderId = 'anthropic' | 'gemini' | 'openai';

export interface Price {
  /** US dollars per million input tokens */
  input: number;
  /** US dollars per million output tokens */
  output: number;
  /** US dollars per thousand web searches */
  search: number;
}

export interface ProviderConfig {
  enabled: boolean;
  apiKey?: string;
  model: string;
  /** Used only to estimate cost. null means "do not estimate". */
  price: Price | null;
  /** Most web searches for one answer (Anthropic only). */
  maxSearches?: number;
  /** Point the SDK at another address, for example a proxy. */
  baseURL?: string;
}

export interface PluginConfig {
  providers: Record<ProviderId, ProviderConfig>;
  /** How many times each prompt is asked, per provider, in one run. */
  runsPerPrompt: number;
  /** Calls in flight at once, per provider. */
  concurrency: number;
  /** A run that would make more calls than this is refused. */
  maxCallsPerRun: number;
  /** Two-letter country for web search results, for example "US". */
  country?: string;
  schedule: { enabled: boolean; cron: string; timezone: string };
  /** Scores tone and lists untracked names with one small extra call per answer. */
  classifier: { enabled: boolean; model: string; price: Price | null; baseURL?: string };
  /** Add the starter brands and prompts on first start. */
  seed: boolean;
  /** Made-up answers and no API calls, to look around without keys. */
  demo: boolean;
}

const PROVIDERS: ProviderId[] = ['anthropic', 'gemini', 'openai'];
const isInt = (n: unknown, min: number) => Number.isInteger(n) && (n as number) >= min;

export default {
  default: ({ env }: { env: any }): PluginConfig => ({
    providers: {
      anthropic: {
        enabled: true,
        apiKey: env('ANTHROPIC_API_KEY'),
        model: 'claude-sonnet-5-6',
        maxSearches: 5,
        price: { input: 2, output: 10, search: 10 },
      },
      gemini: {
        enabled: true,
        apiKey: env('GEMINI_API_KEY'),
        model: 'gemini-3.8-flash',
        price: null,
      },
      openai: {
        enabled: true,
        apiKey: env('OPENAI_API_KEY'),
        model: 'gpt-6.2-sol',
        price: { input: 2, output: 10, search: 10 },
      },
    },
    runsPerPrompt: 3,
    concurrency: 2,
    maxCallsPerRun: 500,
    country: undefined,
    schedule: { enabled: false, cron: '0 6 * * *', timezone: 'America/Los_Angeles' },
    classifier: {
      enabled: true,
      model: 'claude-haiku-5-5',
      price: { input: 0.1, output: 0.5, search: 0 },
    },
    seed: true,
    demo: false,
  }),
  validator(config: PluginConfig) {
    const fail = (message: string) => {
      throw new Error(`aeo-tracker config: ${message}`);
    };
    for (const id of Object.keys(config.providers ?? {})) {
      if (!PROVIDERS.includes(id as ProviderId)) fail(`unknown provider "${id}"`);
      if (!config.providers[id as ProviderId].model) fail(`providers.${id}.model is missing`);
    }
    if (!isInt(config.runsPerPrompt, 1)) fail('runsPerPrompt must be a whole number, 1 or more');
    if (!isInt(config.concurrency, 1)) fail('concurrency must be a whole number, 1 or more');
    if (!isInt(config.maxCallsPerRun, 1)) fail('maxCallsPerRun must be a whole number, 1 or more');
    if (config.country && !/^[A-Z]{2}$/.test(config.country)) fail('country must be two capital letters');
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: config.schedule?.timezone });
    } catch {
      fail(`schedule.timezone "${config.schedule?.timezone}" is not a time zone name`);
    }
  },
};

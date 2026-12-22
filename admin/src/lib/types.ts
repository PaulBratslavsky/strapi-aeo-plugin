export type Tone = 'positive' | 'neutral' | 'negative';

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

export interface BrandStats extends Brand {
  answers: number;
  visibility: number | null;
  range: [number, number] | null;
  change: number | null;
  position: number | null;
  tone: Record<Tone, number>;
  positive: number | null;
  byProvider: Record<string, number | null>;
}

export interface PromptRow {
  id: string;
  text: string;
  topic: string;
  active: boolean;
  branded: boolean;
  answers: number;
  share: Record<string, number | null>;
}

export interface SeriesDay {
  day: string;
  answers: number;
  share: Record<string, number>;
}

export interface Site {
  host: string;
  kind: string;
  answers: number;
  rate: number;
  ownNamed: number;
  pages: { url: string; title?: string; answers: number }[];
}

export interface OverviewData {
  answers: number;
  providers: string[];
  brands: BrandStats[];
  series: SeriesDay[];
  matrix: PromptRow[];
  ownCitationRate: number | null;
  topSites: Omit<Site, 'pages'>[];
  untracked: { name: string; answers: number }[];
  cost: { total: number; priced: number; answers: number };
}

export interface CitationsData {
  answers: number;
  searched: number;
  ownRate: number | null;
  sites: Site[];
  gaps: {
    answers: number;
    missing: number;
    sites: { host: string; kind: string; answers: number; missing: number; rivals: { name: string; answers: number }[]; pages: { url: string; title?: string; answers: number }[] }[];
  };
  search: {
    answers: number;
    hasOwnSite: boolean;
    ownFound: number;
    ownCited: number;
    queries: { query: string; answers: number }[];
    passedOver: { url: string; title?: string; answers: number }[];
    quotes: { url: string; title?: string; quote: string; answers: number }[];
  };
}

export interface AnswerItem {
  id: string;
  provider: string;
  model: string;
  askedAt: string;
  attempt: number;
  ok: boolean;
  error: string | null;
  text: string;
  webSearch: boolean;
  searches: number;
  citations: { url: string; title?: string; quote?: string; start?: number; end?: number }[];
  queries: string[];
  found: { url: string; title?: string }[];
  sentiments: Record<string, Tone>;
  spans: { brandId: string; start: number; end: number }[];
}

export interface PromptData {
  prompt: Omit<PromptRow, 'answers' | 'share'>;
  answers: number;
  brands: BrandStats[];
  page: number;
  pages: number;
  items: AnswerItem[];
}

export interface Settings {
  demo: boolean;
  providers: {
    id: string;
    label: string;
    envVar: string;
    webSearch: boolean;
    model: string;
    enabled: boolean;
    hasKey: boolean;
    ready: boolean;
  }[];
  runsPerPrompt: number;
  maxCallsPerRun: number;
  schedule: { enabled: boolean; cron: string; timezone: string };
  classifier: { enabled: boolean; model: string };
  country: string | null;
  activePrompts: number;
  topics: string[];
  callsPerRun: number;
  costPerRun: number | null;
}

export interface RunStatus {
  running: boolean;
  total?: number;
  succeeded?: number;
  failed?: number;
  stopping?: boolean;
}

export interface RunRow {
  id: string;
  status: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  succeeded: number;
  failed: number;
  note: string | null;
}

export interface ReportSection {
  title: string;
  text?: string[];
  bullets?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface ReportData {
  run: { id: string; status: string; startedAt: string; total: number; succeeded: number; failed: number; demo: boolean };
  /** Warnings that must travel with the report: demo data, a run still going. */
  notices: string[];
  brand: string | null;
  sections: ReportSection[];
}

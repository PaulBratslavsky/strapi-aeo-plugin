import type { Citation, Page } from './providers/types';
import { cleanUrl, isHttp } from './urls';

const QUOTE_LIMIT = 500;
const LIST_LIMIT = 100;

export const shorten = (text: string, limit = QUOTE_LIMIT) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
};

/** Search queries as typed, without blanks or repeats. */
export function cleanQueries(values: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const query = shorten(value, 300);
    if (!query || seen.has(query.toLowerCase())) continue;
    seen.add(query.toLowerCase());
    out.push(query);
  }
  return out.slice(0, LIST_LIMIT);
}

/** Pages a search returned, one entry per page. */
export function cleanPages(pages: { url?: unknown; title?: unknown }[]): Page[] {
  const seen = new Map<string, Page>();
  for (const page of pages) {
    if (!isHttp(page.url)) continue;
    const url = cleanUrl(page.url);
    const title = typeof page.title === 'string' && page.title.trim() ? shorten(page.title, 300) : undefined;
    if (!seen.has(url)) seen.set(url, { url, ...(title ? { title } : {}) });
  }
  return [...seen.values()].slice(0, LIST_LIMIT);
}

/**
 * OpenAI marks where a source link sits, not the claim it backs. The claim is the
 * text between the previous sentence or line break and that link.
 */
export function claimBefore(text: string, index: number): [number, number] | null {
  let end = Math.min(Math.max(index, 0), text.length);
  while (end > 0 && /[\s([]/.test(text[end - 1])) end -= 1;
  let start = end;
  // A full stop right before the link belongs to the claim itself.
  if (start > 0 && /[.!?:]/.test(text[start - 1])) start -= 1;
  while (start > 0 && text[start - 1] !== '\n' && !(/[.!?]/.test(text[start - 1]) && /\s/.test(text[start]))) start -= 1;
  while (start < end && /\s/.test(text[start])) start += 1;
  return end - start >= 3 ? [start, end] : null;
}

/** Trims the answer and moves citation positions to match. */
export function settle(text: string, citations: Citation[]): { text: string; citations: Citation[] } {
  const lead = text.length - text.trimStart().length;
  const trimmed = text.trim();
  return {
    text: trimmed,
    citations: citations.map(({ start, end, ...rest }) => {
      if (typeof start !== 'number' || typeof end !== 'number') return rest;
      const from = Math.max(0, start - lead);
      const to = Math.min(trimmed.length, end - lead);
      return to > from ? { ...rest, start: from, end: to } : rest;
    }),
  };
}

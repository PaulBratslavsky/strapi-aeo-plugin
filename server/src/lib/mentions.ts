/**
 * Finds which tracked brands an answer names. Plain text matching, so it is free,
 * gives the same result every time, and can be run again when the brand list changes.
 */
export interface BrandRule {
  id: string;
  name: string;
  aliases?: string[] | null;
  /** Phrases that contain the name but do not mean the brand, such as "sanity check". */
  ignorePhrases?: string[] | null;
  /** For names that are also ordinary words: "Sanity" counts, "sanity" does not. */
  caseSensitive?: boolean | null;
}

export interface Mention {
  brandId: string;
  /** 1 for the first tracked brand named, 2 for the next, and so on. */
  position: number;
}

export interface Span {
  brandId: string;
  start: number;
  end: number;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phrase = (s: string) => escapeRegex(s.trim()).replace(/\s+/g, '\\s+');
const blank = (text: string, pattern: RegExp) => text.replace(pattern, (m) => ' '.repeat(m.length));

/**
 * Hides link addresses and links whose only text is a web address, because a cited page
 * is a citation and not a mention. Lengths stay the same, so positions still line up.
 */
export function hideLinks(text: string): string {
  const withoutLinks = text.replace(/\[([^\]\n]*)\]\(([^)\s]*)[^)\n]*\)/g, (whole, label: string) => {
    const isAddress = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(label.trim());
    if (isAddress) return ' '.repeat(whole.length);
    return ` ${label}${' '.repeat(whole.length - label.length - 1)}`;
  });
  return blank(withoutLinks, /https?:\/\/[^\s)>\]]+/gi);
}

export function findSpans(text: string, brands: BrandRule[]): Span[] {
  const base = hideLinks(text ?? '');
  const spans: Span[] = [];
  for (const brand of brands) {
    let haystack = base;
    for (const ignored of brand.ignorePhrases ?? []) {
      if (ignored?.trim()) {
        haystack = blank(haystack, new RegExp(`(?<![\\p{L}\\p{N}_])${phrase(ignored)}(?![\\p{L}\\p{N}_])`, 'giu'));
      }
    }
    const names = [brand.name, ...(brand.aliases ?? [])]
      .filter((n) => n?.trim())
      .sort((a, b) => b.length - a.length)
      .map(phrase);
    if (!names.length) continue;
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_])(?:${names.join('|')})(?![\\p{L}\\p{N}_])`,
      brand.caseSensitive ? 'gu' : 'giu'
    );
    for (const match of haystack.matchAll(pattern)) {
      spans.push({ brandId: brand.id, start: match.index!, end: match.index! + match[0].length });
    }
  }
  return spans.sort((a, b) => a.start - b.start || b.end - a.end);
}

export function findMentions(text: string, brands: BrandRule[]): Mention[] {
  const seen: string[] = [];
  for (const span of findSpans(text, brands)) {
    if (!seen.includes(span.brandId)) seen.push(span.brandId);
  }
  return seen.map((brandId, i) => ({ brandId, position: i + 1 }));
}

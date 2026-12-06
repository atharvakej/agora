import { normalizeUrl } from '@/lib/url';
import { stripCfpPhrases } from './normalize';

export interface IndexableEvent {
  id: string;
  title: string;
  shortName?: string;
  websiteUrl: string;
  dates: { start: string };
  provenance?: { sourceUrl?: string };
}

const ROMAN_NUMERAL = /^(?=[mdclxvi])m*(c[md]|d?c{0,3})(x[cl]|l?x{0,3})(i[xv]|v?i{0,3})$/;

const NOISE_WORDS = new Set([
  'a',
  'an',
  'and',
  'annual',
  'conference',
  'congress',
  'for',
  'in',
  'international',
  'meeting',
  'of',
  'on',
  'the',
  'to',
  'world',
]);

/**
 * Distinctive lowercase words of a title, ignoring years, ordinals, boilerplate, and leading or
 * trailing CFP phrases such as "Call for Papers:".
 */
export function titleTokens(title: string): Set<string> {
  const words = stripCfpPhrases(title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (word) =>
        word.length > 1 &&
        !NOISE_WORDS.has(word) &&
        !/^\d+(st|nd|rd|th)?$/.test(word) &&
        !ROMAN_NUMERAL.test(word),
    );
  return new Set(words);
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared++;
  return shared / (a.size + b.size - shared);
}

const shortNameKey = (shortName: string) => shortName.toLowerCase().replace(/[^a-z]+/g, '');

export const TITLE_SIMILARITY_THRESHOLD = 0.8;

export interface DedupeIndex {
  /** Returns why `event` duplicates something already indexed, or null if it is new. */
  findDuplicate(event: IndexableEvent, sourceUrl?: string): string | null;
  isKnownSource(url: string): boolean;
  add(event: IndexableEvent, sourceUrl?: string): void;
}

export function createDedupeIndex(
  existing: readonly IndexableEvent[],
  ignoredUrls: readonly string[] = [],
): DedupeIndex {
  const ignored = new Set(ignoredUrls.map(normalizeUrl));
  const bySource = new Map<string, string>();
  const byUrlYear = new Map<string, string>();
  const byShortNameYear = new Map<string, string>();
  const titlesByYear = new Map<string, { id: string; tokens: Set<string> }[]>();

  const index: DedupeIndex = {
    isKnownSource(url) {
      const key = normalizeUrl(url);
      return ignored.has(key) || bySource.has(key);
    },

    findDuplicate(event, sourceUrl) {
      const year = event.dates.start.slice(0, 4);
      const source = sourceUrl ?? event.provenance?.sourceUrl;
      if (source && ignored.has(normalizeUrl(source))) return 'on the ignore list';
      if (ignored.has(normalizeUrl(event.websiteUrl))) return 'website is on the ignore list';
      if (source && bySource.has(normalizeUrl(source))) {
        return `already imported as ${bySource.get(normalizeUrl(source))}`;
      }

      const urlMatch = byUrlYear.get(`${normalizeUrl(event.websiteUrl)}@${year}`);
      if (urlMatch) return `same website and year as ${urlMatch}`;

      if (event.shortName) {
        const shortMatch = byShortNameYear.get(`${shortNameKey(event.shortName)}@${year}`);
        if (shortMatch) return `same short name and year as ${shortMatch}`;
      }

      const tokens = titleTokens(event.title);
      if (tokens.size >= 2) {
        for (const other of titlesByYear.get(year) ?? []) {
          if (jaccard(tokens, other.tokens) >= TITLE_SIMILARITY_THRESHOLD) {
            return `title closely matches ${other.id}`;
          }
        }
      }
      return null;
    },

    add(event, sourceUrl) {
      const year = event.dates.start.slice(0, 4);
      const source = sourceUrl ?? event.provenance?.sourceUrl;
      if (source) bySource.set(normalizeUrl(source), event.id);
      byUrlYear.set(`${normalizeUrl(event.websiteUrl)}@${year}`, event.id);
      if (event.shortName)
        byShortNameYear.set(`${shortNameKey(event.shortName)}@${year}`, event.id);
      const list = titlesByYear.get(year) ?? [];
      list.push({ id: event.id, tokens: titleTokens(event.title) });
      titlesByYear.set(year, list);
    },
  };

  for (const event of existing) index.add(event);
  return index;
}

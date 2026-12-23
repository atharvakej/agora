import type { EventFormat, EventType } from '@/lib/schema/enums';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1]?.toLowerCase() === 'x'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(text: string, maxLength = 60): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length <= maxLength) return slug;

  const cut = slug.slice(0, maxLength);
  const wordBoundary = cut.lastIndexOf('-');
  return (wordBoundary > 0 ? cut.slice(0, wordBoundary) : cut).replace(/-+$/, '');
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/** Replaces en dashes, em dashes, and similar characters with a plain hyphen (same length). */
export const normalizeDashes = (text: string) => text.replace(/[\u2012-\u2015\u2212]/g, '-');

function isoDate(year: string, monthName: string, day: string): string | undefined {
  const month = MONTHS[monthName.toLowerCase().slice(0, 3)];
  const dayNumber = Number(day);
  if (!month || dayNumber < 1 || dayNumber > 31) return undefined;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return check.getUTCDate() === dayNumber ? iso : undefined;
}

const MONTH = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?`;
const DAY = String.raw`(\d{1,2})(?:st|nd|rd|th)?`;
const YEAR = String.raw`(\d{4})`;
const OF = String.raw`(?:\s+of)?`;
const MDY = String.raw`${MONTH}\s+${DAY},?\s+${YEAR}`;
const DMY = String.raw`${DAY}${OF}\s+${MONTH},?\s+${YEAR}`;
/** Between two full dates or across months. */
const DASH = String.raw`(?:\s*-\s*|\s+(?:to|until|through)\s+)`;
/** Between two days of the same month, where "8th and 9th" also reads as a range. */
const JOIN = String.raw`(?:\s*[-&]\s*|\s+(?:to|until|through|and)\s+)`;

interface DateRange {
  start: string;
  end: string;
}

/** A range whose year is only given at the end may start in the previous year. */
function crossMonth(year: string, m1: string, d1: string, m2: string, d2: string) {
  const end = isoDate(year, m2, d2);
  const start = isoDate(year, m1, d1);
  if (start && end && start > end) return { start: isoDate(String(Number(year) - 1), m1, d1), end };
  return { start, end };
}

const DATE_PATTERNS = (
  [
    {
      source: `${MDY}${DASH}${MDY}`,
      read: ([m1 = '', d1 = '', y1 = '', m2 = '', d2 = '', y2 = '']) => ({
        start: isoDate(y1, m1, d1),
        end: isoDate(y2, m2, d2),
      }),
    },
    {
      source: `${DMY}${DASH}${DMY}`,
      read: ([d1 = '', m1 = '', y1 = '', d2 = '', m2 = '', y2 = '']) => ({
        start: isoDate(y1, m1, d1),
        end: isoDate(y2, m2, d2),
      }),
    },
    {
      source: String.raw`${MONTH}\s+${DAY}${DASH}${MONTH}\s+${DAY},?\s+${YEAR}`,
      read: ([m1 = '', d1 = '', m2 = '', d2 = '', y = '']) => crossMonth(y, m1, d1, m2, d2),
    },
    {
      source: String.raw`${DAY}${OF}\s+${MONTH}${DASH}${DAY}${OF}\s+${MONTH},?\s+${YEAR}`,
      read: ([d1 = '', m1 = '', d2 = '', m2 = '', y = '']) => crossMonth(y, m1, d1, m2, d2),
    },
    {
      source: String.raw`${MONTH}\s+${DAY}${JOIN}${DAY},?\s+${YEAR}`,
      read: ([m = '', d1 = '', d2 = '', y = '']) => ({
        start: isoDate(y, m, d1),
        end: isoDate(y, m, d2),
      }),
    },
    {
      source: String.raw`${DAY}${JOIN}${DAY}${OF}\s+${MONTH},?\s+${YEAR}`,
      read: ([d1 = '', d2 = '', m = '', y = '']) => ({
        start: isoDate(y, m, d1),
        end: isoDate(y, m, d2),
      }),
    },
    {
      source: MDY,
      read: ([m = '', d = '', y = '']) => ({ start: isoDate(y, m, d), end: isoDate(y, m, d) }),
    },
    {
      source: DMY,
      read: ([d = '', m = '', y = '']) => ({ start: isoDate(y, m, d), end: isoDate(y, m, d) }),
    },
  ] satisfies { source: string; read(groups: string[]): Partial<DateRange> }[]
).map(({ source, read }) => ({
  read,
  exact: new RegExp(`^(?:${source})$`, 'i'),
  scan: new RegExp(String.raw`\b(?:${source})(?!\d)`, 'gi'),
}));

const SINGLE_DATE_PATTERNS = DATE_PATTERNS.slice(-2);

function readMatch(pattern: (typeof DATE_PATTERNS)[number], match: RegExpExecArray) {
  const { start, end } = pattern.read(match.slice(1));
  return start && end && start <= end ? { start, end } : undefined;
}

function parseExact(text: string, patterns: typeof DATE_PATTERNS): DateRange | undefined {
  const input = normalizeDashes(text).trim();
  for (const pattern of patterns) {
    const match = pattern.exact.exec(input);
    const range = match && readMatch(pattern, match);
    if (range) return range;
  }
  return undefined;
}

/** Parses "Aug 25, 2027", "Feb. 20, 2027", "6 May 2027", or "15th of January 2027". */
export function parseHumanDate(text: string): string | undefined {
  return parseExact(text, SINGLE_DATE_PATTERNS)?.start;
}

/**
 * Parses a single date or a range such as "Aug 25, 2027 - Aug 30, 2027", "6-7 May 2027",
 * "May 6-7, 2027", "May 30 - June 2, 2027", or "Dec 30, 2026 - Jan 2, 2027".
 */
export function parseHumanDateRange(text: string): DateRange | undefined {
  return parseExact(text, DATE_PATTERNS);
}

export interface DateMention extends DateRange {
  index: number;
  length: number;
}

/** Every date or date range written out in free text, in order, without overlaps. */
export function findDates(text: string): DateMention[] {
  const input = normalizeDashes(text);
  const found: DateMention[] = [];
  for (const pattern of DATE_PATTERNS) {
    for (const match of input.matchAll(pattern.scan)) {
      const range = readMatch(pattern, match);
      if (range) found.push({ ...range, index: match.index, length: match[0].length });
    }
  }
  found.sort((a, b) => a.index - b.index || b.length - a.length);
  const mentions: DateMention[] = [];
  for (const mention of found) {
    const previous = mentions.at(-1);
    if (!previous || mention.index >= previous.index + previous.length) mentions.push(mention);
  }
  return mentions;
}

const CFP_PHRASE = String.raw`(?:\*\s*)?(?:call\s+for\s+(?:papers|abstracts|proposals|submissions|panels|presentations|participants|contributions|applications)|cfp|(?:call|deadline)\s+extended|extended\s+deadline)(?:\s*\*)?`;
const LEADING_CFP = new RegExp(
  String.raw`^[\s(\[]*${CFP_PHRASE}(?![a-z0-9])[\s)\]]*(?:[:|\-\u2013\u2014]\s*|(?:for|to)\s+(?:the\s+)?)?`,
  'i',
);
const TRAILING_CFP = new RegExp(
  String.raw`[\s:|\-\u2013\u2014(\[]*(?<![a-z0-9])${CFP_PHRASE}[\s)\]]*$`,
  'i',
);

/** Removes "Call for Papers:", "CFP -", "*Call Extended*", and similar at either end of a title. */
export function stripCfpPhrases(title: string): string {
  let result = title.trim();
  let previous;
  do {
    previous = result;
    result = result.replace(LEADING_CFP, '').replace(TRAILING_CFP, '').trim();
  } while (result !== previous);
  return result.length >= 3 ? result : title.trim();
}

/** An event id such as "urban-futures-2027": the slug of a name without its year, plus the year. */
export function eventSlug(name: string, year: string): string {
  const base = slugify(name.replace(new RegExp(String.raw`\b${year}\b`, 'g'), ' '), 50);
  return `${base || 'event'}-${year}`;
}

export function inferEventType(title: string): EventType {
  if (/\bworkshop\b/i.test(title)) return 'workshop';
  if (/\bsymposi(um|a)\b/i.test(title)) return 'symposium';
  if (/\bcolloqui(um|a)\b/i.test(title)) return 'colloquium';
  return 'conference';
}

export function inferFormat(where: string): EventFormat | undefined {
  if (/\bhybrid\b/i.test(where)) return 'hybrid';
  if (/\b(fully online|online|virtual|webinar)\b/i.test(where)) return 'online';
  return undefined;
}

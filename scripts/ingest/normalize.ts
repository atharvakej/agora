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
  return slug.slice(0, maxLength).replace(/-+$/, '');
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

/** Parses "Aug 25, 2027" or "August 25, 2027" into "2027-08-25". */
export function parseHumanDate(text: string): string | undefined {
  const match = /^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(text.trim());
  if (!match) return undefined;
  const [, monthName = '', day = '', year = ''] = match;
  const month = MONTHS[monthName.toLowerCase().slice(0, 3)];
  const dayNumber = Number(day);
  if (!month || dayNumber < 1 || dayNumber > 31) return undefined;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return check.getUTCDate() === dayNumber ? iso : undefined;
}

/** Parses "Aug 25, 2027 - Aug 30, 2027" or a single date into a start/end pair. */
export function parseHumanDateRange(text: string): { start: string; end: string } | undefined {
  const parts = text.split(/\s+-\s+/);
  const start = parts[0] ? parseHumanDate(parts[0]) : undefined;
  const end = parts[1] ? parseHumanDate(parts[1]) : start;
  return start && end && start <= end ? { start, end } : undefined;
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

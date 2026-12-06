import { describe, expect, it } from 'vitest';
import { buildCalendar, eventToEntries, type CalendarFeed } from '@/lib/ics';
import {
  contentLines,
  eventBlocks,
  makeSource,
  NOW,
  octets,
  physicalLines,
  SITE_URL,
} from './helpers';

const tricky = makeSource({
  id: 'tricky-2027',
  title: 'Société, Théorie; et \\ Pratique: 社会学 🎓👩‍🔬 Rencontres internationales de sociologie',
  shortName: undefined,
  location: { city: 'São Paulo', country: 'Brasil' },
  format: 'hybrid',
  summary:
    'Line one,\r\nline two;\rline three \\ with a backslash\u0000\u0007\u001B and a tab\there. ' +
    'Émigration, mobilité et appartenance 🌍 '.repeat(6),
  websiteUrl: 'https://example.org/conf?tags=a,b;c=d&q=x\\y',
});

const build = (feed?: CalendarFeed) =>
  buildCalendar({
    entries: [
      ...eventToEntries(makeSource(), { siteUrl: SITE_URL }),
      ...eventToEntries(tricky, { siteUrl: SITE_URL }),
    ],
    now: NOW,
    feed,
  });

const feed: CalendarFeed = {
  name: 'Agora: Sociology, theory; methods',
  description: 'Upcoming sociology deadlines from Agora, updated daily.',
};

describe('raw calendar output', () => {
  const ics = build(feed);

  it('uses CRLF for every line break, including after the last line', () => {
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('keeps every physical line within 75 UTF-8 octets without splitting characters', () => {
    const lines = physicalLines(ics);
    expect(lines.some((line) => line.startsWith(' '))).toBe(true);
    for (const line of lines) {
      expect(octets(line)).toBeLessThanOrEqual(75);
      expect(line.isWellFormed()).toBe(true);
    }
  });

  it('starts with the calendar properties and has no VTIMEZONE or SEQUENCE', () => {
    expect(contentLines(ics).slice(0, 5)).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Agora//Conference calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
    ]);
    expect(ics).not.toContain('VTIMEZONE');
    expect(ics).not.toContain('SEQUENCE');
    expect(ics).not.toMatch(/;TZID=/);
  });

  const trickyConference = () => eventBlocks(ics)[4];

  it('escapes TEXT values and strips control characters', () => {
    const block = trickyConference();
    expect(block).toContain(
      'SUMMARY:Société\\, Théorie\\; et \\\\ Pratique: 社会学 🎓👩‍🔬 Rencontres internationales de sociologie',
    );
    expect(block).toContain('LOCATION:São Paulo\\, Brasil (Hybrid)');
    const description = block?.find((line) => line.startsWith('DESCRIPTION:'));
    expect(description).toMatch(
      /^DESCRIPTION:Line one\\,\\nline two\\;\\nline three \\\\ with a backslash and a tab\there\. /,
    );
    expect(description).not.toMatch(/[\u0000-\u0008\u000B-\u001F\u007F]/);
  });

  it('never escapes URL or UID values', () => {
    const block = trickyConference();
    expect(block).toContain('URL:https://example.org/conf?tags=a,b;c=d&q=x\\y');
    expect(block).toContain('UID:tricky-2027.event@atharvakej.github.io');
  });

  it('writes all-day entries as DATE values with an exclusive end', () => {
    const [conference] = eventBlocks(ics);
    expect(conference).toEqual(
      expect.arrayContaining([
        'DTSTAMP:20261206T100000Z',
        'DTSTART;VALUE=DATE:20270601',
        'DTEND;VALUE=DATE:20270604',
        'CATEGORIES:sociology',
        'LAST-MODIFIED:20261206T000000Z',
      ]),
    );
    expect(conference?.some((line) => line.startsWith('TRANSP'))).toBe(false);
  });

  it('writes deadlines in UTC with two complete alarms and as free time', () => {
    const [, abstract] = eventBlocks(ics);
    expect(abstract?.slice(0, 5)).toEqual([
      'UID:test-conf-2027.abstract@atharvakej.github.io',
      'DTSTAMP:20261206T100000Z',
      'DTSTART:20270202T113000Z',
      'DTEND:20270202T120000Z',
      'SUMMARY:Abstracts due: TSC 2027',
    ]);
    expect(abstract).toContain('TRANSP:TRANSPARENT');
    expect(abstract?.slice(-10)).toEqual([
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P7D',
      'DESCRIPTION:Abstracts due in 7 days: TSC 2027',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P1D',
      'DESCRIPTION:Abstracts due tomorrow: TSC 2027',
      'END:VALARM',
    ]);
  });

  it('marks the notification date as free time without alarms', () => {
    const [, , , notification] = eventBlocks(ics);
    expect(notification).toContain('SUMMARY:Decisions expected: TSC 2027');
    expect(notification).toContain('TRANSP:TRANSPARENT');
    expect(notification).not.toContain('BEGIN:VALARM');
  });

  it('writes one VEVENT per entry', () => {
    expect(eventBlocks(ics)).toHaveLength(8);
  });
});

describe('feed headers', () => {
  const FEED_PROPERTY = /^(NAME|X-WR-CALNAME|X-WR-CALDESC|REFRESH-INTERVAL|X-PUBLISHED-TTL)[:;]/;
  const calendarProperties = (ics: string) => {
    const lines = contentLines(ics);
    return lines.slice(0, lines.indexOf('BEGIN:VEVENT'));
  };

  it('are written for subscribed feeds', () => {
    expect(calendarProperties(build(feed)).slice(5)).toEqual([
      'NAME:Agora: Sociology\\, theory\\; methods',
      'X-WR-CALNAME:Agora: Sociology\\, theory\\; methods',
      'DESCRIPTION:Upcoming sociology deadlines from Agora\\, updated daily.',
      'X-WR-CALDESC:Upcoming sociology deadlines from Agora\\, updated daily.',
      'REFRESH-INTERVAL;VALUE=DURATION:P1D',
      'X-PUBLISHED-TTL:P1D',
    ]);
  });

  it('are left out of one-off downloads', () => {
    const ics = build();
    expect(calendarProperties(ics)).toHaveLength(5);
    expect(contentLines(ics).filter((line) => FEED_PROPERTY.test(line))).toEqual([]);
  });

  it('make a valid feed even with no entries', () => {
    const ics = buildCalendar({ entries: [], now: NOW, feed });
    const lines = contentLines(ics);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-1)).toBe('END:VCALENDAR');
    expect(lines).toHaveLength(12);
  });
});

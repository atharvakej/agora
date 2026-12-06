import { describe, expect, it } from 'vitest';
import { toEventSummary } from '@/lib/data/summary';
import {
  eventToEntries,
  feedEntries,
  toCalendarSource,
  type CalendarEntry,
  type CalendarSourceEvent,
  type EntryKind,
  type TimedEntry,
} from '@/lib/ics';
import { EventSchema } from '@/lib/schema';
import { makeEvent } from '../helpers/data-dir';
import { makeSource, NOW, SITE_URL } from './helpers';

const utc = (iso: string) => Date.parse(iso);
const entries = (source: CalendarSourceEvent = makeSource(), now?: number) =>
  eventToEntries(source, { siteUrl: SITE_URL, now });
const byKind = (list: CalendarEntry[], kind: EntryKind) => {
  const entry = list.find((e) => e.kind === kind);
  if (!entry) throw new Error(`no ${kind} entry`);
  return entry;
};
const deadline = (source: CalendarSourceEvent, kind: 'abstract' | 'paper' = 'abstract') =>
  byKind(entries(source), kind) as TimedEntry;
const cfp = (overrides: Partial<NonNullable<CalendarSourceEvent['cfp']>>) => ({
  cfp: { abstractDeadline: '2027-02-01', timezone: 'AoE', ...overrides },
});

describe('sources', () => {
  const event = EventSchema.parse(
    makeEvent({
      provenance: { status: 'auto-discovered', source: 'wikicfp', lastVerifiedAt: '2026-11-30' },
    }),
  );

  it('adapts an AgoraEvent, mapping provenance to verified and lastVerifiedAt', () => {
    const source = toCalendarSource(event);
    expect(source.verified).toBe(false);
    expect(source.lastVerifiedAt).toBe('2026-11-30');
    expect(source).not.toHaveProperty('provenance');
    expect(source).not.toHaveProperty('organizer');
  });

  it('accepts an EventSummary as is', () => {
    const source: CalendarSourceEvent = toEventSummary(event);
    const conference = byKind(entries(source), 'event');
    expect(conference.summary).toBe('[Unverified] Test Sociology Conference');
    expect(conference.lastModified).toBeUndefined();
  });
});

describe('conference entry', () => {
  it('spans the event dates as an all-day entry with an exclusive end', () => {
    const conference = byKind(entries(), 'event');
    expect(conference).toMatchObject({
      allDay: true,
      start: '2027-06-01',
      end: '2027-06-04',
      summary: 'TSC 2027',
      url: 'https://example.org/conf-2027',
      transparent: false,
      alarms: [],
    });
  });

  it('ends on the next day across month and year boundaries', () => {
    const end = (start: string, last: string) =>
      byKind(entries(makeSource({ dates: { start, end: last }, cfp: undefined })), 'event').end;
    expect(end('2027-03-31', '2027-03-31')).toBe('2027-04-01');
    expect(end('2026-12-27', '2026-12-31')).toBe('2027-01-01');
    expect(end('2028-02-27', '2028-02-28')).toBe('2028-02-29');
  });

  it('uses the title when there is no short name', () => {
    expect(byKind(entries(makeSource({ shortName: undefined })), 'event').summary).toBe(
      'Test Sociology Conference',
    );
  });

  it('describes in-person, hybrid, online, and unknown locations', () => {
    const location = (overrides: Partial<CalendarSourceEvent>) =>
      byKind(entries(makeSource(overrides)), 'event').location;
    expect(location({})).toBe('Lisbon, Portugal');
    expect(location({ format: 'hybrid' })).toBe('Lisbon, Portugal (Hybrid)');
    expect(location({ format: 'online' })).toBe('Online');
    expect(location({ location: { country: 'Portugal' } })).toBe('Portugal');
    expect(location({ location: {} })).toBeUndefined();
    expect(location({ format: 'hybrid', location: {} })).toBeUndefined();
  });

  it('describes the event with its summary, official link, and absolute Agora link', () => {
    expect(byKind(entries(), 'event').description).toBe(
      'A test conference.\n\n' +
        'Official website: https://example.org/conf-2027\n' +
        'Agora: https://atharvakej.github.io/agora/events/test-conf-2027/',
    );
  });

  it('accepts a site URL without a trailing slash', () => {
    const list = eventToEntries(makeSource({ summary: undefined }), {
      siteUrl: 'https://atharvakej.github.io/agora',
    });
    expect(byKind(list, 'event').description).toBe(
      'Official website: https://example.org/conf-2027\n' +
        'Agora: https://atharvakej.github.io/agora/events/test-conf-2027/',
    );
  });

  it('carries the discipline category and last-verified date on every entry', () => {
    for (const entry of entries()) {
      expect(entry.categories).toEqual(['sociology']);
      expect(entry.lastModified).toBe('2026-12-06');
    }
  });
});

describe('deadline entries', () => {
  it('ends at the AoE deadline instant and starts 30 minutes earlier', () => {
    const entry = deadline(makeSource());
    expect(entry.allDay).toBe(false);
    expect(entry.end).toBe(utc('2027-02-02T12:00:00Z'));
    expect(entry.start).toBe(utc('2027-02-02T11:30:00Z'));
  });

  it('follows daylight saving time in an IANA zone', () => {
    const ny = (date: string) =>
      deadline(makeSource(cfp({ abstractDeadline: date, timezone: 'America/New_York' }))).end;
    expect(ny('2027-02-25')).toBe(utc('2027-02-26T05:00:00Z'));
    expect(ny('2027-03-14')).toBe(utc('2027-03-15T04:00:00Z'));
    expect(ny('2027-07-01')).toBe(utc('2027-07-02T04:00:00Z'));
  });

  it('handles half-hour offsets', () => {
    const at = (date: string, timezone: string) =>
      deadline(makeSource(cfp({ abstractDeadline: date, timezone }))).end;
    expect(at('2026-10-31', 'Asia/Kolkata')).toBe(utc('2026-10-31T18:30:00Z'));
    expect(at('2027-01-15', 'America/St_Johns')).toBe(utc('2027-01-16T03:30:00Z'));
  });

  it('says when the deadline falls on a different UTC date', () => {
    const sentence = (date: string, timezone: string) =>
      deadline(makeSource(cfp({ abstractDeadline: date, timezone }))).description.split('\n')[0];
    expect(sentence('2027-02-25', 'AoE')).toBe(
      'Official deadline: end of Feb 25, 2027, Anywhere on Earth (UTC-12), which is 12:00 UTC on Feb 26, 2027.',
    );
    expect(sentence('2027-02-25', 'America/New_York')).toBe(
      'Official deadline: end of Feb 25, 2027, America/New York, which is 05:00 UTC on Feb 26, 2027.',
    );
    expect(sentence('2027-01-15', 'America/St_Johns')).toBe(
      'Official deadline: end of Jan 15, 2027, America/St Johns, which is 03:30 UTC on Jan 16, 2027.',
    );
  });

  it('omits the UTC sentence when the deadline ends on the same UTC date', () => {
    const sentence = (date: string, timezone: string) =>
      deadline(makeSource(cfp({ abstractDeadline: date, timezone }))).description.split('\n')[0];
    expect(sentence('2026-10-31', 'Asia/Kolkata')).toBe(
      'Official deadline: end of Oct 31, 2026, Asia/Kolkata.',
    );
    expect(sentence('2027-03-28', 'Europe/London')).toBe(
      'Official deadline: end of Mar 28, 2027, Europe/London.',
    );
    expect(sentence('2027-03-28', 'UTC')).toBe('Official deadline: end of Mar 28, 2027, UTC.');
  });

  it('labels, links, and marks deadlines as free time', () => {
    const list = entries();
    const abstract = byKind(list, 'abstract');
    const paper = byKind(list, 'paper');
    expect(abstract.summary).toBe('Abstracts due: TSC 2027');
    expect(paper.summary).toBe('Papers due: TSC 2027');
    expect(abstract.transparent).toBe(true);
    expect(abstract.url).toBe('https://example.org/conf-2027/cfp');
    expect(abstract.location).toBeUndefined();
    expect(abstract.description.split('\n').slice(-2)).toEqual([
      'Call for papers: https://example.org/conf-2027/cfp',
      'Agora: https://atharvakej.github.io/agora/events/test-conf-2027/',
    ]);
  });

  it('falls back to the official website when there is no call-for-papers link', () => {
    const entry = deadline(makeSource(cfp({})));
    expect(entry.url).toBe('https://example.org/conf-2027');
    expect(entry.description).toContain('\n\nOfficial website: https://example.org/conf-2027\n');
  });

  it('adds a 7-day and a 1-day reminder', () => {
    expect(byKind(entries(), 'paper').alarms).toEqual([
      { trigger: '-P7D', description: 'Papers due in 7 days: TSC 2027' },
      { trigger: '-P1D', description: 'Papers due tomorrow: TSC 2027' },
    ]);
  });
});

describe('notification entry', () => {
  it('is an all-day, free, reminder-free entry', () => {
    expect(byKind(entries(), 'notification')).toMatchObject({
      allDay: true,
      start: '2027-04-10',
      end: '2027-04-11',
      summary: 'Decisions expected: TSC 2027',
      transparent: true,
      alarms: [],
    });
  });
});

describe('eventToEntries', () => {
  it('orders the conference, deadlines by time, then the notification', () => {
    expect(entries().map((e) => e.kind)).toEqual(['event', 'abstract', 'paper', 'notification']);
  });

  it('returns only the conference when there is no call for papers', () => {
    expect(entries(makeSource({ cfp: undefined })).map((e) => e.kind)).toEqual(['event']);
  });

  it('builds stable UIDs on the frozen host, whatever the site URL', () => {
    const uids = entries().map((e) => e.uid);
    expect(uids).toEqual([
      'test-conf-2027.event@atharvakej.github.io',
      'test-conf-2027.abstract@atharvakej.github.io',
      'test-conf-2027.paper@atharvakej.github.io',
      'test-conf-2027.notification@atharvakej.github.io',
    ]);
    const elsewhere = eventToEntries(makeSource({ summary: 'Changed' }), {
      siteUrl: 'https://agora.example.org/',
    });
    expect(elsewhere.map((e) => e.uid)).toEqual(uids);
  });

  it('flags unverified events in every summary and description', () => {
    const list = entries(makeSource({ verified: false }));
    for (const entry of list) {
      expect(entry.summary).toMatch(/^\[Unverified\] /);
      expect(entry.description).toMatch(/^This listing was found automatically/);
    }
    expect(byKind(list, 'paper').alarms[0]?.description).toBe('Papers due in 7 days: TSC 2027');
  });

  it('keeps every entry without "now", and none with a "now" after the event', () => {
    expect(entries(makeSource())).toHaveLength(4);
    expect(entries(makeSource(), utc('2030-01-01T00:00:00Z'))).toEqual([]);
  });

  it('with "now", keeps deadlines until their last open moment', () => {
    const abstractAt = utc('2027-02-02T11:59:59.999Z');
    expect(entries(makeSource(), abstractAt).map((e) => e.kind)).toContain('abstract');
    expect(entries(makeSource(), abstractAt + 1).map((e) => e.kind)).toEqual([
      'event',
      'paper',
      'notification',
    ]);
  });

  it('with "now", keeps all-day entries through their last day (UTC)', () => {
    const kinds = (iso: string) => entries(makeSource(), utc(iso)).map((e) => e.kind);
    expect(kinds('2027-04-10T23:59:59Z')).toEqual(['event', 'notification']);
    expect(kinds('2027-04-11T00:00:00Z')).toEqual(['event']);
    expect(kinds('2027-06-03T23:59:59Z')).toEqual(['event']);
    expect(kinds('2027-06-04T00:00:00Z')).toEqual([]);
  });
});

describe('feedEntries', () => {
  it('orders events by start date and drops entries that are over', () => {
    const later = makeSource({
      id: 'later-2027',
      dates: { start: '2027-09-01', end: '2027-09-02' },
    });
    const past = makeSource({
      id: 'past-2026',
      dates: { start: '2026-06-01', end: '2026-06-02' },
      cfp: undefined,
    });
    const list = feedEntries([later, past, makeSource()], { siteUrl: SITE_URL, now: NOW });
    expect(list.map((e) => e.uid.split('@')[0])).toEqual([
      'test-conf-2027.event',
      'test-conf-2027.abstract',
      'test-conf-2027.paper',
      'test-conf-2027.notification',
      'later-2027.event',
      'later-2027.abstract',
      'later-2027.paper',
      'later-2027.notification',
    ]);
  });
});

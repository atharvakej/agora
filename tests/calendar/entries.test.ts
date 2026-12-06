import { describe, expect, it } from 'vitest';
import {
  entriesForRange,
  entryMonths,
  nearestMonths,
  showsEntry,
  type CalendarEntry,
  type DeadlineEntry,
} from '@/lib/calendar/entries';
import { DEFAULT_FILTERS, type EventFilters } from '@/lib/filter/facets';
import { calendarStatus, selectEvents } from '@/lib/filter/select';
import { endOfDayInstant, getEventTiming } from '@/lib/time/deadline';
import { calendarEvent } from './helpers';

const NOW = Date.parse('2027-02-01T00:00:00Z');
const keys = (entries: CalendarEntry[]) => entries.map((entry) => entry.key);
const deadlines = (entries: CalendarEntry[]) =>
  entries.filter((entry): entry is DeadlineEntry => entry.type === 'deadline');

const asa = calendarEvent('asa-2027', {
  start: '2027-08-06',
  end: '2027-08-10',
  paper: '2027-02-25',
  timezone: 'America/New_York',
  shortName: 'ASA 2027',
});
const kiritimati = calendarEvent('kiri', {
  start: '2027-09-01',
  abstract: '2027-02-25',
  timezone: 'Pacific/Kiritimati',
});
const twoDeadlines = calendarEvent('two', {
  start: '2027-06-01',
  end: '2027-06-03',
  abstract: '2027-01-31',
  paper: '2027-03-05',
  notification: '2027-02-10',
});

describe('entriesForRange', () => {
  it('places deadlines on their official date regardless of zone', () => {
    const feb = deadlines(entriesForRange([asa, kiritimati], '2027-02-01', '2027-02-28', NOW));
    expect(feb.map((entry) => [entry.key, entry.date])).toEqual([
      ['kiri/abstract', '2027-02-25'],
      ['asa-2027/paper', '2027-02-25'],
    ]);
    // The ASA instant falls on Feb 26 in UTC and the Kiritimati one early on Feb 25.
    expect(new Date(feb[1]!.at).toISOString()).toBe('2027-02-26T04:59:59.999Z');
    expect(new Date(feb[0]!.at).toISOString()).toBe('2027-02-25T09:59:59.999Z');
    expect(entriesForRange([asa], '2027-02-26', '2027-02-26', NOW)).toEqual([]);
  });

  it('marks deadlines closed from the instant, not the date', () => {
    const event = calendarEvent('aoe', { start: '2027-06-01', paper: '2027-02-25' });
    const at = endOfDayInstant('2027-02-25', 'AoE');
    const closed = (now: number) =>
      deadlines(entriesForRange([event], '2027-02-01', '2027-02-28', now))[0]?.closed;
    expect(closed(Date.parse('2027-02-26T05:00:00Z'))).toBe(false);
    expect(closed(at)).toBe(false);
    expect(closed(at + 1)).toBe(true);
  });

  it('includes spillover days from the neighboring months', () => {
    const grid = entriesForRange([twoDeadlines], '2027-01-31', '2027-03-06', NOW);
    expect(keys(deadlines(grid))).toEqual(['two/abstract', 'two/paper']);
    const month = entriesForRange([twoDeadlines], '2027-02-01', '2027-02-28', NOW);
    expect(month).toEqual([]);
  });

  it('excludes notification dates', () => {
    const entries = entriesForRange([twoDeadlines], '2027-02-10', '2027-02-10', NOW);
    expect(entries).toEqual([]);
  });

  it('includes conference dates that overlap the range', () => {
    const crossing = calendarEvent('crossing', { start: '2027-01-29', end: '2027-02-02' });
    const before = calendarEvent('before', { start: '2027-01-25', end: '2027-01-30' });
    const after = calendarEvent('after', { start: '2027-03-01', end: '2027-03-02' });
    const entries = entriesForRange([crossing, before, after], '2027-01-31', '2027-02-28', NOW);
    expect(entries).toEqual([
      {
        type: 'conference',
        key: 'crossing/dates',
        event: crossing,
        start: '2027-01-29',
        end: '2027-02-02',
      },
    ]);
  });

  it('lists conference dates first, then deadlines by date and closing time', () => {
    const late = calendarEvent('late', { start: '2027-02-20', paper: '2027-02-03' });
    const early = calendarEvent('early', { start: '2027-02-10', end: '2027-02-12' });
    const sameDay = calendarEvent('same', {
      start: '2027-07-01',
      abstract: '2027-02-03',
      timezone: 'Europe/London',
    });
    const entries = entriesForRange([late, early, sameDay], '2027-02-01', '2027-02-28', NOW);
    expect(keys(entries)).toEqual(['early/dates', 'late/dates', 'same/abstract', 'late/paper']);
  });

  it('orders conferences with the same start by the longest, then by id', () => {
    const short = calendarEvent('a-short', { start: '2027-02-10', end: '2027-02-11' });
    const long = calendarEvent('z-long', { start: '2027-02-10', end: '2027-02-14' });
    const twin = calendarEvent('b-short', { start: '2027-02-10', end: '2027-02-11' });
    const entries = entriesForRange([short, twin, long], '2027-02-01', '2027-02-28', NOW);
    expect(keys(entries)).toEqual(['z-long/dates', 'a-short/dates', 'b-short/dates']);
  });

  it('respects the CFP open status through the calendar selection', () => {
    const timed = (event: ReturnType<typeof calendarEvent>) => ({
      ...event,
      subfields: [],
      discipline: 'sociology',
      format: 'in-person' as const,
      location: { region: 'europe' as const },
      timing: getEventTiming(event, NOW),
    });
    const open = timed(calendarEvent('open', { start: '2027-06-01', paper: '2027-02-20' }));
    const closed = timed(calendarEvent('closed', { start: '2027-02-15', paper: '2027-01-10' }));
    const past = timed(calendarEvent('past', { start: '2026-11-02', abstract: '2026-08-01' }));
    const events = [open, closed, past];
    const select = (filters: Partial<EventFilters>) => {
      const current = { ...DEFAULT_FILTERS, ...filters };
      return selectEvents(events, {
        filters: current,
        ids: null,
        searchHits: null,
        savedIds: new Set(),
        status: calendarStatus(current),
      });
    };

    const cfpOpen = select({ status: 'cfp-open' });
    expect(cfpOpen.map((event) => event.id)).toEqual(['open']);
    expect(keys(entriesForRange(cfpOpen, '2027-02-01', '2027-02-28', NOW))).toEqual(['open/paper']);
    for (const status of [null, 'upcoming', 'past', 'all'] as const) {
      expect(select({ status })).toHaveLength(3);
    }
  });
});

describe('showsEntry', () => {
  const [conference, deadline] = entriesForRange([asa], '2027-01-01', '2027-12-31', NOW);

  it('filters by the Entries control', () => {
    expect(conference?.type).toBe('conference');
    expect(showsEntry(conference!, 'both')).toBe(true);
    expect(showsEntry(conference!, 'conferences')).toBe(true);
    expect(showsEntry(conference!, 'deadlines')).toBe(false);
    expect(showsEntry(deadline!, 'deadlines')).toBe(true);
    expect(showsEntry(deadline!, 'conferences')).toBe(false);
  });
});

describe('entryMonths and nearestMonths', () => {
  const long = calendarEvent('long', { start: '2027-06-16', end: '2027-08-03' });

  it('lists each month with entries of the shown kinds', () => {
    expect(entryMonths([asa, twoDeadlines, long], 'both')).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-06',
      '2027-07',
      '2027-08',
    ]);
    expect(entryMonths([asa, twoDeadlines, long], 'deadlines')).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
    ]);
    expect(entryMonths([asa, twoDeadlines], 'conferences')).toEqual(['2027-06', '2027-08']);
    expect(entryMonths([], 'both')).toEqual([]);
  });

  it('finds the closest month with entries in each direction', () => {
    const months = ['2027-01', '2027-02', '2027-06'];
    expect(nearestMonths(months, '2027-04')).toEqual({ previous: '2027-02', next: '2027-06' });
    expect(nearestMonths(months, '2027-02')).toEqual({ previous: '2027-01', next: '2027-06' });
    expect(nearestMonths(months, '2026-12')).toEqual({ previous: undefined, next: '2027-01' });
    expect(nearestMonths(months, '2027-09')).toEqual({ previous: '2027-06', next: undefined });
    expect(nearestMonths([], '2027-09')).toEqual({ previous: undefined, next: undefined });
  });
});

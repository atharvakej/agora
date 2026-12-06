import { describe, expect, it } from 'vitest';
import { applyFilters, DEFAULT_FILTERS, type EventFilters } from '@/lib/filter/facets';
import { DEFAULT_STATE, searchParamsToState, stateToSearchParams } from '@/lib/filter/query';
import { sortEvents } from '@/lib/filter/sort';
import type { EventFormat, Region } from '@/lib/schema/enums';
import { getEventTiming } from '@/lib/time/deadline';

const NOW = Date.parse('2027-01-15T00:00:00Z');

function timed(
  id: string,
  opts: {
    start: string;
    end?: string;
    deadline?: string;
    format?: EventFormat;
    region?: Region;
    subfields?: string[];
  },
) {
  const base = {
    id,
    title: `Event ${id}`,
    discipline: 'sociology',
    subfields: opts.subfields ?? ['general'],
    format: opts.format ?? ('in-person' as EventFormat),
    eventType: 'conference' as const,
    location: { region: opts.region ?? ('europe' as Region) },
    dates: { start: opts.start, end: opts.end ?? opts.start },
    cfp: opts.deadline ? { abstractDeadline: opts.deadline, timezone: 'AoE' } : undefined,
  };
  return { ...base, timing: getEventTiming(base, NOW) };
}

const events = [
  timed('open-late', { start: '2027-08-01', deadline: '2027-03-01', region: 'north-america' }),
  timed('open-soon', { start: '2027-09-01', deadline: '2027-01-20', format: 'hybrid' }),
  timed('closed', { start: '2027-04-01', deadline: '2026-10-01', subfields: ['urban'] }),
  timed('no-cfp', { start: '2027-03-01', format: 'online', region: 'global' }),
  timed('past', { start: '2026-11-01', deadline: '2026-06-01' }),
];

const ids = (list: { id: string }[]) => list.map((e) => e.id);
const filters = (overrides: Partial<EventFilters>): EventFilters => ({
  ...DEFAULT_FILTERS,
  ...overrides,
});

describe('applyFilters', () => {
  it('shows upcoming events by default', () => {
    expect(ids(applyFilters(events, DEFAULT_FILTERS, null))).not.toContain('past');
  });

  it('filters by status', () => {
    expect(ids(applyFilters(events, filters({ status: 'cfp-open' }), null))).toEqual([
      'open-late',
      'open-soon',
    ]);
    expect(ids(applyFilters(events, filters({ status: 'past' }), null))).toEqual(['past']);
    expect(applyFilters(events, filters({ status: 'all' }), null)).toHaveLength(events.length);
  });

  it('ORs options within a facet and ANDs across facets', () => {
    const result = applyFilters(
      events,
      filters({ formats: ['hybrid', 'online'], regions: ['global'] }),
      null,
    );
    expect(ids(result)).toEqual(['no-cfp']);
  });

  it('filters by subfield and search hits', () => {
    expect(ids(applyFilters(events, filters({ subfields: ['urban'] }), null))).toEqual(['closed']);
    expect(ids(applyFilters(events, DEFAULT_FILTERS, new Set(['open-soon'])))).toEqual([
      'open-soon',
    ]);
  });
});

describe('sortEvents', () => {
  const upcoming = applyFilters(events, DEFAULT_FILTERS, null);

  it('puts the nearest open deadline first, then the rest by start date', () => {
    expect(ids(sortEvents(upcoming, 'deadline'))).toEqual([
      'open-soon',
      'open-late',
      'no-cfp',
      'closed',
    ]);
  });

  it('sorts by event date in either direction', () => {
    expect(ids(sortEvents(upcoming, 'start-date'))).toEqual([
      'no-cfp',
      'closed',
      'open-late',
      'open-soon',
    ]);
    expect(ids(sortEvents(upcoming, 'recent'))[0]).toBe('open-soon');
  });
});

describe('URL state', () => {
  it('omits defaults', () => {
    expect(stateToSearchParams(DEFAULT_STATE).toString()).toBe('');
  });

  it('round-trips a full state', () => {
    const state = {
      filters: filters({
        query: 'urban futures',
        status: 'cfp-open' as const,
        discipline: 'sociology',
        subfields: ['urban', 'migration'],
        formats: ['hybrid' as const],
        regions: ['europe' as const, 'asia' as const],
        eventTypes: ['workshop' as const],
      }),
      sort: 'start-date' as const,
    };
    const params = stateToSearchParams(state);
    expect(params.get('status')).toBe('cfp-open');
    expect(searchParamsToState(new URLSearchParams(params.toString()))).toEqual(state);
  });

  it('drops unknown and malformed values', () => {
    const state = searchParamsToState(
      new URLSearchParams(
        'status=bogus&format=hybrid,teleport&region=mars&subfield=Bad Slug,urban&sort=x',
      ),
    );
    expect(state.filters.status).toBe('upcoming');
    expect(state.filters.formats).toEqual(['hybrid']);
    expect(state.filters.regions).toEqual([]);
    expect(state.filters.subfields).toEqual(['urban']);
    expect(state.sort).toBe('deadline');
  });
});

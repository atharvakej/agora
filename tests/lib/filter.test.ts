import { describe, expect, it } from 'vitest';
import {
  applyFilters,
  DEFAULT_FILTERS,
  effectiveStatus,
  normalizeFilters,
  type EventFilters,
} from '@/lib/filter/facets';
import {
  clearFilters,
  DEFAULT_STATE,
  MAX_SHARED_IDS,
  searchParamsToState,
  stateToSearchParams,
  type ExplorerState,
} from '@/lib/filter/query';
import { calendarStatus, selectEvents } from '@/lib/filter/select';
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
    const state: ExplorerState = {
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
      ids: null,
      view: 'calendar',
      month: '2027-05',
    };
    const params = stateToSearchParams(state);
    expect(params.get('status')).toBe('cfp-open');
    expect(params.get('month')).toBe('2027-05');
    expect(searchParamsToState(new URLSearchParams(params.toString()))).toEqual(state);
  });

  it('drops unknown and malformed values', () => {
    const state = searchParamsToState(
      new URLSearchParams(
        'status=bogus&format=hybrid,teleport&region=mars&subfield=Bad Slug,urban&sort=x&saved=yes',
      ),
    );
    expect(state.filters.status).toBeNull();
    expect(effectiveStatus(state.filters)).toBe('upcoming');
    expect(state.filters.saved).toBe(false);
    expect(state.filters.formats).toEqual(['hybrid']);
    expect(state.filters.regions).toEqual([]);
    expect(state.filters.subfields).toEqual(['urban']);
    expect(state.sort).toBe('deadline');
    expect(state.ids).toBeNull();
  });

  const parse = (query: string) => searchParamsToState(new URLSearchParams(query));
  const serialize = (state: ExplorerState) => stateToSearchParams(state).toString();

  it('round-trips saved and ids', () => {
    const saved: ExplorerState = { ...DEFAULT_STATE, filters: filters({ saved: true }) };
    expect(serialize(saved)).toBe('saved=1');
    expect(parse('saved=1')).toEqual(saved);

    const shared: ExplorerState = { ...DEFAULT_STATE, ids: ['asa-2027', 'bsa-2027'] };
    expect(parse(serialize(shared))).toEqual(shared);
    expect(parse('ids=asa-2027,bsa-2027').ids).toEqual(['asa-2027', 'bsa-2027']);
  });

  it('validates, dedupes, and caps shared ids', () => {
    expect(parse('ids=asa-2027,Bad_Id,,asa-2027,-x,bsa-2027').ids).toEqual([
      'asa-2027',
      'bsa-2027',
    ]);
    expect(parse(`ids=${'a'.repeat(129)},ok`).ids).toEqual(['ok']);
    const many = Array.from({ length: MAX_SHARED_IDS + 20 }, (_, i) => `event-${i}`);
    const capped = parse(`ids=${many.join(',')}`).ids;
    expect(capped).toHaveLength(MAX_SHARED_IDS);
    expect(capped?.at(-1)).toBe(`event-${MAX_SHARED_IDS - 1}`);
  });

  it('keeps an empty or fully invalid ids param as an empty shared list', () => {
    expect(parse('ids=').ids).toEqual([]);
    expect(parse('ids=NOT VALID').ids).toEqual([]);
    expect(serialize({ ...DEFAULT_STATE, ids: [] })).toBe('ids=');
  });

  it('defaults the saved view to all statuses without writing it into the state', () => {
    const state = parse('saved=1');
    expect(state.filters.status).toBeNull();
    expect(effectiveStatus(state.filters)).toBe('all');
    expect(effectiveStatus(parse('saved=1&status=cfp-open').filters)).toBe('cfp-open');
    expect(serialize(parse('saved=1&status=cfp-open'))).toBe('saved=1&status=cfp-open');
    expect(serialize(parse('saved=1&status=upcoming'))).toBe('saved=1&status=upcoming');
  });

  it('drops a status equal to the view default', () => {
    expect(serialize(parse('saved=1&status=all'))).toBe('saved=1');
    expect(serialize(parse('status=upcoming'))).toBe('');
    expect(serialize(parse('status=all'))).toBe('status=all');
  });

  it('round-trips the calendar view and month', () => {
    const calendar: ExplorerState = { ...DEFAULT_STATE, view: 'calendar', month: '2027-05' };
    expect(serialize(calendar)).toBe('view=calendar&month=2027-05');
    expect(parse('view=calendar&month=2027-05')).toEqual(calendar);
    expect(parse('month=2027-05&view=calendar')).toEqual(calendar);

    const currentMonth: ExplorerState = { ...DEFAULT_STATE, view: 'calendar' };
    expect(serialize(currentMonth)).toBe('view=calendar');
    expect(parse('view=calendar')).toEqual(currentMonth);

    const filtered = parse('status=cfp-open&q=asa&view=calendar&month=2027-02');
    expect(serialize(filtered)).toBe('q=asa&status=cfp-open&view=calendar&month=2027-02');
  });

  it('writes the month only in calendar view', () => {
    expect(serialize({ ...DEFAULT_STATE, view: 'list', month: '2027-05' })).toBe('');
    expect(parse('month=2027-05')).toEqual(DEFAULT_STATE);
    expect(parse('view=list&month=2027-05')).toEqual(DEFAULT_STATE);
    expect(serialize(parse('view=list'))).toBe('');
  });

  it('drops unknown views and falls back to the current month for invalid months', () => {
    expect(parse('view=timeline').view).toBe('list');
    for (const month of ['2027-13', '2027-00', '1999-12', '2101-01', '2027-5', 'May', '']) {
      const state = parse(`view=calendar&month=${month}`);
      expect(state.view).toBe('calendar');
      expect(state.month).toBeNull();
      expect(serialize(state)).toBe('view=calendar');
    }
    expect(parse('view=calendar&month=2000-01').month).toBe('2000-01');
    expect(parse('view=calendar&month=2100-12').month).toBe('2100-12');
  });

  it('clears filters without touching the view, month, sort, or shared list', () => {
    const state = parse(
      'q=asa&status=past&format=hybrid&saved=1&sort=recent&view=calendar&month=2027-03',
    );
    const cleared = clearFilters(state);
    expect(cleared.filters).toEqual(DEFAULT_FILTERS);
    expect(cleared).toMatchObject({ view: 'calendar', month: '2027-03', sort: 'recent' });
    expect(serialize(cleared)).toBe('sort=recent&view=calendar&month=2027-03');
    const shared = parse('ids=asa-2027&q=asa&view=calendar');
    expect(clearFilters(shared)).toMatchObject({ ids: ['asa-2027'], view: 'calendar' });
  });

  it('does not leave status=all behind when Saved is turned off', () => {
    const off = (query: string) => {
      const { filters: current } = parse(query);
      return normalizeFilters({ ...current, saved: false });
    };
    expect(serialize({ ...DEFAULT_STATE, filters: off('saved=1') })).toBe('');
    expect(serialize({ ...DEFAULT_STATE, filters: off('saved=1&status=all') })).toBe('');
    expect(serialize({ ...DEFAULT_STATE, filters: off('saved=1&status=upcoming') })).toBe('');
    expect(serialize({ ...DEFAULT_STATE, filters: off('saved=1&status=past') })).toBe(
      'status=past',
    );
  });
});

describe('selectEvents', () => {
  const none = new Set<string>();
  const select = (selection: Partial<Parameters<typeof selectEvents>[1]>) =>
    ids(
      selectEvents(events, {
        filters: DEFAULT_FILTERS,
        ids: null,
        searchHits: null,
        savedIds: none,
        ...selection,
      }),
    );

  it('shows saved events only, past ones included, when Saved is on', () => {
    const savedIds = new Set(['past', 'open-soon', 'missing-id']);
    expect(select({ filters: filters({ saved: true }), savedIds })).toEqual(['open-soon', 'past']);
    expect(select({ filters: filters({ saved: true, status: 'cfp-open' }), savedIds })).toEqual([
      'open-soon',
    ]);
    expect(select({ filters: filters({ saved: true }) })).toEqual([]);
  });

  it('keeps just-removed events in the saved view', () => {
    const result = select({
      filters: filters({ saved: true }),
      savedIds: new Set(['open-soon']),
      keep: new Set(['closed']),
    });
    expect(result).toEqual(['open-soon', 'closed']);
  });

  it('ignores Saved outside the saved view', () => {
    expect(select({ savedIds: new Set(['past']) })).not.toContain('past');
  });

  it('shows exactly the shared ids, bypassing status, facets, and Saved', () => {
    const result = select({
      ids: ['past', 'no-cfp', 'unknown-id'],
      filters: filters({ saved: true, status: 'cfp-open', formats: ['hybrid'] }),
    });
    expect(result).toEqual(['no-cfp', 'past']);
  });

  it('still applies search to a shared list', () => {
    expect(select({ ids: ['past', 'no-cfp'], searchHits: new Set(['past']) })).toEqual(['past']);
  });

  it('lets a view override the status', () => {
    expect(select({ status: 'all' })).toHaveLength(events.length);
    expect(select({ filters: filters({ status: 'past' }), status: 'cfp-open' })).toEqual([
      'open-late',
      'open-soon',
    ]);
  });

  it('keeps only CFP open as the calendar status', () => {
    expect(calendarStatus(DEFAULT_FILTERS)).toBe('all');
    expect(calendarStatus(filters({ status: 'past' }))).toBe('all');
    expect(calendarStatus(filters({ status: 'upcoming' }))).toBe('all');
    expect(calendarStatus(filters({ saved: true }))).toBe('all');
    expect(calendarStatus(filters({ status: 'cfp-open' }))).toBe('cfp-open');
    expect(calendarStatus(filters({ saved: true, status: 'cfp-open' }))).toBe('cfp-open');

    const calendar = (current: EventFilters) =>
      select({ filters: current, status: calendarStatus(current) });
    expect(calendar(DEFAULT_FILTERS)).toHaveLength(events.length);
    expect(calendar(filters({ status: 'cfp-open' }))).toEqual(['open-late', 'open-soon']);
    expect(calendar(filters({ status: 'past', formats: ['online'] }))).toEqual(['no-cfp']);
  });

  it('ignores status for a shared list in calendar view too', () => {
    const current = filters({ status: 'cfp-open' });
    expect(
      select({ ids: ['past', 'closed'], filters: current, status: calendarStatus(current) }),
    ).toEqual(['closed', 'past']);
  });
});

import type { EventFormat, EventType, Region } from '@/lib/schema/enums';
import type { EventTiming } from '@/lib/time/deadline';

export const STATUS_FILTERS = ['upcoming', 'cfp-open', 'past', 'all'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  upcoming: 'Upcoming',
  'cfp-open': 'CFP open',
  past: 'Past',
  all: 'All',
};

export interface EventFilters {
  query: string;
  status: StatusFilter;
  discipline: string | null;
  subfields: string[];
  formats: EventFormat[];
  regions: Region[];
  eventTypes: EventType[];
}

export const DEFAULT_FILTERS: EventFilters = {
  query: '',
  status: 'upcoming',
  discipline: null,
  subfields: [],
  formats: [],
  regions: [],
  eventTypes: [],
};

export interface FilterableEvent {
  id: string;
  discipline: string;
  subfields: string[];
  format: EventFormat;
  eventType: EventType;
  location: { region: Region };
  timing: EventTiming;
}

export function matchesStatus(timing: EventTiming, status: StatusFilter): boolean {
  switch (status) {
    case 'upcoming':
      return timing.phase !== 'past';
    case 'cfp-open':
      return timing.cfpStatus === 'open';
    case 'past':
      return timing.phase === 'past';
    case 'all':
      return true;
  }
}

const anyOf = <T>(selected: readonly T[], value: T) =>
  selected.length === 0 || selected.includes(value);

/**
 * Options within one facet are OR-ed, facets are AND-ed. `searchHits` is the set of ids matching
 * the text query, or null when there is no query.
 */
export function matchesFilters(
  event: FilterableEvent,
  filters: EventFilters,
  searchHits: ReadonlySet<string> | null,
): boolean {
  return (
    (searchHits === null || searchHits.has(event.id)) &&
    matchesStatus(event.timing, filters.status) &&
    (filters.discipline === null || event.discipline === filters.discipline) &&
    (filters.subfields.length === 0 ||
      event.subfields.some((s) => filters.subfields.includes(s))) &&
    anyOf(filters.formats, event.format) &&
    anyOf(filters.regions, event.location.region) &&
    anyOf(filters.eventTypes, event.eventType)
  );
}

export function applyFilters<T extends FilterableEvent>(
  events: readonly T[],
  filters: EventFilters,
  searchHits: ReadonlySet<string> | null,
): T[] {
  return events.filter((event) => matchesFilters(event, filters, searchHits));
}

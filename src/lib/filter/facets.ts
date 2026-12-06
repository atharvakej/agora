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
  /** Chosen explicitly; null means the view's default (see `effectiveStatus`). */
  status: StatusFilter | null;
  /** Only events in the visitor's saved list. */
  saved: boolean;
  discipline: string | null;
  subfields: string[];
  formats: EventFormat[];
  regions: Region[];
  eventTypes: EventType[];
}

export const DEFAULT_FILTERS: EventFilters = {
  query: '',
  status: null,
  saved: false,
  discipline: null,
  subfields: [],
  formats: [],
  regions: [],
  eventTypes: [],
};

/** The saved view also lists past events unless a status is chosen. */
export const defaultStatus = (saved: boolean): StatusFilter => (saved ? 'all' : 'upcoming');

type StatusInput = Pick<EventFilters, 'status' | 'saved'>;

export function effectiveStatus({ status, saved }: StatusInput): StatusFilter {
  return status ?? defaultStatus(saved);
}

/** The status when it differs from the view's default, otherwise null. */
export function explicitStatus({ status, saved }: StatusInput): StatusFilter | null {
  return status !== null && status !== defaultStatus(saved) ? status : null;
}

/** Drops a status equal to the default, so toggling Saved never leaves one behind. */
export function normalizeFilters(filters: EventFilters): EventFilters {
  const status = explicitStatus(filters);
  return status === filters.status ? filters : { ...filters, status };
}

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

const NONE: ReadonlySet<string> = new Set();

/**
 * Options within one facet are OR-ed, facets are AND-ed. `searchHits` is the set of ids matching
 * the text query, or null when there is no query. `savedIds` is consulted by the Saved filter.
 */
export function matchesFilters(
  event: FilterableEvent,
  filters: EventFilters,
  searchHits: ReadonlySet<string> | null,
  savedIds: ReadonlySet<string> = NONE,
): boolean {
  return (
    (searchHits === null || searchHits.has(event.id)) &&
    (!filters.saved || savedIds.has(event.id)) &&
    matchesStatus(event.timing, effectiveStatus(filters)) &&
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
  savedIds?: ReadonlySet<string>,
): T[] {
  return events.filter((event) => matchesFilters(event, filters, searchHits, savedIds));
}

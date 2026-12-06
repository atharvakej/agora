import {
  applyFilters,
  effectiveStatus,
  type EventFilters,
  type FilterableEvent,
  type StatusFilter,
} from './facets';

export interface Selection {
  filters: EventFilters;
  /** The shared list from `ExplorerState.ids`, or null. */
  ids: readonly string[] | null;
  /** Ids matching the text query, or null when there is no query. */
  searchHits: ReadonlySet<string> | null;
  /** The visitor's saved ids. */
  savedIds: ReadonlySet<string>;
  /** Removed from the saved list but still shown in the saved view, so they can be restored. */
  keep?: ReadonlySet<string>;
  /** Replaces the effective status, for views with their own status rules. */
  status?: StatusFilter;
}

/**
 * The status the calendar view filters by: month navigation decides which dates are visible, so
 * Upcoming, Past, and All show everything, while CFP open still limits it to open calls.
 */
export function calendarStatus(filters: Pick<EventFilters, 'status' | 'saved'>): StatusFilter {
  return effectiveStatus(filters) === 'cfp-open' ? 'cfp-open' : 'all';
}

/** The events a view shows, unsorted: a shared list, the saved list, or the filtered dataset. */
export function selectEvents<T extends FilterableEvent>(
  events: readonly T[],
  { filters, ids, searchHits, savedIds, keep, status }: Selection,
): T[] {
  if (ids) {
    const shared = new Set(ids);
    return events.filter(
      (event) => shared.has(event.id) && (searchHits === null || searchHits.has(event.id)),
    );
  }
  const listed = keep?.size ? new Set([...savedIds, ...keep]) : savedIds;
  return applyFilters(events, status ? { ...filters, status } : filters, searchHits, listed);
}

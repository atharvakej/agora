import { parseMonth } from '@/lib/calendar/month';
import { EVENT_FORMATS, EVENT_TYPES, REGIONS } from '@/lib/schema/enums';
import { isSlug } from '@/lib/slug';
import { DEFAULT_FILTERS, explicitStatus, STATUS_FILTERS, type EventFilters } from './facets';
import { SORT_KEYS, type SortKey } from './sort';

export const VIEWS = ['list', 'calendar'] as const;
export type ExplorerView = (typeof VIEWS)[number];

export interface ExplorerState {
  filters: EventFilters;
  sort: SortKey;
  /**
   * A shared list from `?ids=`: exactly these events, bypassing the status and facet filters
   * (search still applies) and taking precedence over Saved. Null when not viewing one.
   */
  ids: string[] | null;
  view: ExplorerView;
  /** The calendar's `YYYY-MM`; null means the current month in the visitor's time zone. */
  month: string | null;
}

export const DEFAULT_SORT: SortKey = 'deadline';
export const DEFAULT_STATE: ExplorerState = {
  filters: DEFAULT_FILTERS,
  sort: DEFAULT_SORT,
  ids: null,
  view: 'list',
  month: null,
};

export const MAX_SHARED_IDS = 100;

const PARAM = {
  ids: 'ids',
  query: 'q',
  saved: 'saved',
  status: 'status',
  discipline: 'discipline',
  subfields: 'subfield',
  formats: 'format',
  regions: 'region',
  eventTypes: 'type',
  sort: 'sort',
  view: 'view',
  month: 'month',
} as const;

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | undefined {
  return value !== null && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

function listOf<T extends string>(
  allowed: readonly T[] | ((item: string) => boolean),
  value: string | null,
): T[] {
  if (!value) return [];
  const accept = (item: string) =>
    typeof allowed === 'function' ? allowed(item) : (allowed as readonly string[]).includes(item);
  return [...new Set(value.split(',').map((item) => item.trim()))].filter(accept) as T[];
}

/** Parses URL params into explorer state, silently dropping unknown or malformed values. */
export function searchParamsToState(params: URLSearchParams): ExplorerState {
  const discipline = params.get(PARAM.discipline);
  const saved = params.get(PARAM.saved) === '1';
  const status = oneOf(STATUS_FILTERS, params.get(PARAM.status)) ?? null;
  const view = oneOf(VIEWS, params.get(PARAM.view)) ?? 'list';
  return {
    filters: {
      query: params.get(PARAM.query)?.trim() ?? '',
      status: explicitStatus({ status, saved }),
      saved,
      discipline: discipline && isSlug(discipline) ? discipline : null,
      subfields: listOf<string>(isSlug, params.get(PARAM.subfields)),
      formats: listOf(EVENT_FORMATS, params.get(PARAM.formats)),
      regions: listOf(REGIONS, params.get(PARAM.regions)),
      eventTypes: listOf(EVENT_TYPES, params.get(PARAM.eventTypes)),
    },
    sort: oneOf(SORT_KEYS, params.get(PARAM.sort)) ?? DEFAULT_SORT,
    ids: params.has(PARAM.ids)
      ? listOf<string>(isSlug, params.get(PARAM.ids)).slice(0, MAX_SHARED_IDS)
      : null,
    view,
    month: view === 'calendar' ? parseMonth(params.get(PARAM.month)) : null,
  };
}

/** Serializes explorer state, omitting defaults so the canonical URL stays short. */
export function stateToSearchParams({
  filters,
  sort,
  ids,
  view,
  month,
}: ExplorerState): URLSearchParams {
  const params = new URLSearchParams();
  const status = explicitStatus(filters);
  if (ids) params.set(PARAM.ids, ids.join(','));
  if (filters.query) params.set(PARAM.query, filters.query);
  if (filters.saved) params.set(PARAM.saved, '1');
  if (status) params.set(PARAM.status, status);
  if (filters.discipline) params.set(PARAM.discipline, filters.discipline);
  if (filters.subfields.length) params.set(PARAM.subfields, filters.subfields.join(','));
  if (filters.formats.length) params.set(PARAM.formats, filters.formats.join(','));
  if (filters.regions.length) params.set(PARAM.regions, filters.regions.join(','));
  if (filters.eventTypes.length) params.set(PARAM.eventTypes, filters.eventTypes.join(','));
  if (sort !== DEFAULT_SORT) params.set(PARAM.sort, sort);
  if (view !== 'list') params.set(PARAM.view, view);
  if (view === 'calendar' && month) params.set(PARAM.month, month);
  return params;
}

/** "Clear filters": resets the filters only, never the view, month, sort, or shared list. */
export function clearFilters(state: ExplorerState): ExplorerState {
  return { ...state, filters: DEFAULT_FILTERS };
}

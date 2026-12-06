import { EVENT_FORMATS, EVENT_TYPES, REGIONS } from '@/lib/schema/enums';
import { DEFAULT_FILTERS, STATUS_FILTERS, type EventFilters } from './facets';
import { SORT_KEYS, type SortKey } from './sort';

export interface ExplorerState {
  filters: EventFilters;
  sort: SortKey;
}

export const DEFAULT_SORT: SortKey = 'deadline';
export const DEFAULT_STATE: ExplorerState = { filters: DEFAULT_FILTERS, sort: DEFAULT_SORT };

const PARAM = {
  query: 'q',
  status: 'status',
  discipline: 'discipline',
  subfields: 'subfield',
  formats: 'format',
  regions: 'region',
  eventTypes: 'type',
  sort: 'sort',
} as const;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | undefined {
  return value !== null && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

function listOf<T extends string>(allowed: readonly T[] | RegExp, value: string | null): T[] {
  if (!value) return [];
  const accept = (item: string) =>
    allowed instanceof RegExp ? allowed.test(item) : (allowed as readonly string[]).includes(item);
  return [...new Set(value.split(',').map((item) => item.trim()))].filter(accept) as T[];
}

/** Parses URL params into explorer state, silently dropping unknown or malformed values. */
export function searchParamsToState(params: URLSearchParams): ExplorerState {
  const discipline = params.get(PARAM.discipline);
  return {
    filters: {
      query: params.get(PARAM.query)?.trim() ?? '',
      status: oneOf(STATUS_FILTERS, params.get(PARAM.status)) ?? DEFAULT_FILTERS.status,
      discipline: discipline && SLUG.test(discipline) ? discipline : null,
      subfields: listOf<string>(SLUG, params.get(PARAM.subfields)),
      formats: listOf(EVENT_FORMATS, params.get(PARAM.formats)),
      regions: listOf(REGIONS, params.get(PARAM.regions)),
      eventTypes: listOf(EVENT_TYPES, params.get(PARAM.eventTypes)),
    },
    sort: oneOf(SORT_KEYS, params.get(PARAM.sort)) ?? DEFAULT_SORT,
  };
}

/** Serializes explorer state, omitting defaults so the canonical URL stays short. */
export function stateToSearchParams({ filters, sort }: ExplorerState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query) params.set(PARAM.query, filters.query);
  if (filters.status !== DEFAULT_FILTERS.status) params.set(PARAM.status, filters.status);
  if (filters.discipline) params.set(PARAM.discipline, filters.discipline);
  if (filters.subfields.length) params.set(PARAM.subfields, filters.subfields.join(','));
  if (filters.formats.length) params.set(PARAM.formats, filters.formats.join(','));
  if (filters.regions.length) params.set(PARAM.regions, filters.regions.join(','));
  if (filters.eventTypes.length) params.set(PARAM.eventTypes, filters.eventTypes.join(','));
  if (sort !== DEFAULT_SORT) params.set(PARAM.sort, sort);
  return params;
}

import { EVENT_FORMAT_LABELS, EVENT_TYPE_LABELS, REGION_LABELS } from '@/lib/schema/enums';
import { explicitStatus, STATUS_FILTER_LABELS, type EventFilters } from './facets';

export interface ActiveFilter {
  key: string;
  facet: string;
  label: string;
  /** Applying this patch removes just this filter. */
  patch: Partial<EventFilters>;
}

export interface FilterNames {
  disciplines: Readonly<Record<string, string>>;
  subfields: Readonly<Record<string, string>>;
}

/** One removable entry per active filter value, in the order the filter panel shows them. */
export function listActiveFilters(filters: EventFilters, names: FilterNames): ActiveFilter[] {
  const active: ActiveFilter[] = [];
  const query = filters.query.trim();
  const status = explicitStatus(filters);
  if (query) active.push({ key: 'query', facet: 'Search', label: query, patch: { query: '' } });
  if (filters.saved) {
    active.push({ key: 'saved', facet: 'Show', label: 'Saved only', patch: { saved: false } });
  }
  if (status) {
    active.push({
      key: 'status',
      facet: 'Show',
      label: STATUS_FILTER_LABELS[status],
      patch: { status: null },
    });
  }
  if (filters.discipline) {
    active.push({
      key: 'discipline',
      facet: 'Discipline',
      label: names.disciplines[filters.discipline] ?? filters.discipline,
      patch: { discipline: null, subfields: [] },
    });
  }
  for (const id of filters.subfields) {
    active.push({
      key: `subfield:${id}`,
      facet: 'Subfield',
      label: names.subfields[id] ?? id,
      patch: { subfields: filters.subfields.filter((s) => s !== id) },
    });
  }
  for (const format of filters.formats) {
    active.push({
      key: `format:${format}`,
      facet: 'Format',
      label: EVENT_FORMAT_LABELS[format],
      patch: { formats: filters.formats.filter((f) => f !== format) },
    });
  }
  for (const region of filters.regions) {
    active.push({
      key: `region:${region}`,
      facet: 'Region',
      label: REGION_LABELS[region],
      patch: { regions: filters.regions.filter((r) => r !== region) },
    });
  }
  for (const type of filters.eventTypes) {
    active.push({
      key: `type:${type}`,
      facet: 'Event type',
      label: EVENT_TYPE_LABELS[type],
      patch: { eventTypes: filters.eventTypes.filter((t) => t !== type) },
    });
  }
  return active;
}

/** Active values set in the filter panel (the search query has its own control). */
export function countPanelFilters(filters: EventFilters): number {
  return (
    (filters.saved ? 1 : 0) +
    (explicitStatus(filters) ? 1 : 0) +
    (filters.discipline ? 1 : 0) +
    filters.subfields.length +
    filters.formats.length +
    filters.regions.length +
    filters.eventTypes.length
  );
}

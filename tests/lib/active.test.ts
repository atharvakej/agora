import { describe, expect, it } from 'vitest';
import { countPanelFilters, listActiveFilters } from '@/lib/filter/active';
import { DEFAULT_FILTERS, type EventFilters } from '@/lib/filter/facets';

const names = {
  disciplines: { sociology: 'Sociology' },
  subfields: { urban: 'Urban & Community Sociology' },
};

const filters = (overrides: Partial<EventFilters>): EventFilters => ({
  ...DEFAULT_FILTERS,
  ...overrides,
});

describe('listActiveFilters', () => {
  it('is empty for the defaults', () => {
    expect(listActiveFilters(DEFAULT_FILTERS, names)).toEqual([]);
    expect(listActiveFilters(filters({ query: '   ' }), names)).toEqual([]);
  });

  it('lists one labelled entry per value in panel order', () => {
    const active = listActiveFilters(
      filters({
        query: ' chicago ',
        status: 'cfp-open',
        discipline: 'sociology',
        subfields: ['urban', 'unknown-id'],
        formats: ['hybrid'],
        regions: ['europe'],
        eventTypes: ['workshop'],
      }),
      names,
    );
    expect(active.map(({ facet, label }) => `${facet}: ${label}`)).toEqual([
      'Search: chicago',
      'Show: CFP open',
      'Discipline: Sociology',
      'Subfield: Urban & Community Sociology',
      'Subfield: unknown-id',
      'Format: Hybrid',
      'Region: Europe',
      'Event type: Workshop',
    ]);
    expect(new Set(active.map((entry) => entry.key)).size).toBe(active.length);
  });

  it('removes exactly one value with each patch', () => {
    const current = filters({
      status: 'past',
      discipline: 'sociology',
      formats: ['hybrid', 'online'],
    });
    const [status, discipline, hybrid] = listActiveFilters(current, names);
    expect(status?.patch).toEqual({ status: 'upcoming' });
    expect(discipline?.patch).toEqual({ discipline: null, subfields: [] });
    expect(hybrid?.patch).toEqual({ formats: ['online'] });
  });
});

describe('countPanelFilters', () => {
  it('counts panel values but not the search query', () => {
    expect(countPanelFilters(DEFAULT_FILTERS)).toBe(0);
    expect(
      countPanelFilters(
        filters({ query: 'x', status: 'all', subfields: ['a', 'b'], regions: ['asia'] }),
      ),
    ).toBe(4);
  });
});

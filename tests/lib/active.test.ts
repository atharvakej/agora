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
        saved: true,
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
      'Show: Saved only',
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
    expect(status?.patch).toEqual({ status: null });
    expect(discipline?.patch).toEqual({ discipline: null, subfields: [] });
    expect(hybrid?.patch).toEqual({ formats: ['online'] });
    const [saved] = listActiveFilters(filters({ saved: true }), names);
    expect(saved?.patch).toEqual({ saved: false });
  });

  it('lists a status only when it differs from the view default', () => {
    expect(listActiveFilters(filters({ status: 'upcoming' }), names)).toEqual([]);
    expect(listActiveFilters(filters({ saved: true, status: 'all' }), names)).toHaveLength(1);
    const labels = listActiveFilters(filters({ saved: true, status: 'upcoming' }), names).map(
      (entry) => entry.label,
    );
    expect(labels).toEqual(['Saved only', 'Upcoming']);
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

  it('counts Saved, and its default status not at all', () => {
    expect(countPanelFilters(filters({ saved: true }))).toBe(1);
    expect(countPanelFilters(filters({ saved: true, status: 'all' }))).toBe(1);
    expect(countPanelFilters(filters({ saved: true, status: 'past' }))).toBe(2);
  });
});

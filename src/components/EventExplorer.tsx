import { useEffect, useMemo, useState } from 'react';
import type { EventSummary } from '@/lib/data/summary';
import { applyFilters, type EventFilters } from '@/lib/filter/facets';
import {
  DEFAULT_STATE,
  searchParamsToState,
  stateToSearchParams,
  type ExplorerState,
} from '@/lib/filter/query';
import { SORT_KEYS, SORT_LABELS, sortEvents, type SortKey } from '@/lib/filter/sort';
import { EVENT_FORMATS, EVENT_TYPES, REGIONS } from '@/lib/schema/enums';
import { createSearch } from '@/lib/search';
import { submitConferenceUrl } from '@/lib/site';
import { getEventTiming } from '@/lib/time/deadline';
import EventCard, { type TimedEvent } from './EventCard';
import FilterPanel, { type FilterOptions } from './FilterPanel';
import { useNow } from './useNow';

export interface EventExplorerProps {
  events: EventSummary[];
  disciplines: { id: string; name: string; subfields: { id: string; name: string }[] }[];
  subfieldNames: Record<string, string>;
  builtAt: number;
}

function deriveOptions(
  events: EventSummary[],
  disciplines: EventExplorerProps['disciplines'],
  selectedDiscipline: string | null,
): FilterOptions {
  const present = <T extends string>(all: readonly T[], pick: (e: EventSummary) => T) => {
    const used = new Set(events.map(pick));
    return all.filter((value) => used.has(value));
  };
  const inScope = disciplines.filter((d) => !selectedDiscipline || d.id === selectedDiscipline);
  const usedSubfields = new Set(events.flatMap((e) => e.subfields));
  return {
    disciplines: disciplines.filter((d) => events.some((e) => e.discipline === d.id)),
    subfields: inScope.flatMap((d) => d.subfields).filter((s) => usedSubfields.has(s.id)),
    formats: present(EVENT_FORMATS, (e) => e.format),
    regions: present(REGIONS, (e) => e.location.region),
    eventTypes: present(EVENT_TYPES, (e) => e.eventType),
  };
}

export default function EventExplorer({
  events,
  disciplines,
  subfieldNames,
  builtAt,
}: EventExplorerProps) {
  const { now, mounted } = useNow(builtAt);
  const [state, setState] = useState<ExplorerState>(DEFAULT_STATE);
  const [urlLoaded, setUrlLoaded] = useState(false);

  useEffect(() => {
    setState(searchParamsToState(new URLSearchParams(window.location.search)));
    setUrlLoaded(true);
  }, []);

  useEffect(() => {
    if (!urlLoaded) return;
    const query = stateToSearchParams(state).toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(null, '', next);
  }, [state, urlLoaded]);

  const search = useMemo(() => createSearch(events), [events]);
  const hits = useMemo(() => search(state.filters.query), [search, state.filters.query]);
  const timed = useMemo<TimedEvent[]>(
    () => events.map((event) => ({ ...event, timing: getEventTiming(event, now) })),
    [events, now],
  );
  const visible = useMemo(
    () => sortEvents(applyFilters(timed, state.filters, hits), state.sort),
    [timed, state, hits],
  );
  const options = useMemo(
    () => deriveOptions(events, disciplines, state.filters.discipline),
    [events, disciplines, state.filters.discipline],
  );

  const updateFilters = (patch: Partial<EventFilters>) =>
    setState((prev) => ({ ...prev, filters: { ...prev.filters, ...patch } }));
  const isDefault = stateToSearchParams(state).toString() === '';

  return (
    <div className="grid gap-8 md:grid-cols-[15rem_1fr]">
      <aside aria-label="Filters" className="md:sticky md:top-6 md:self-start">
        <FilterPanel filters={state.filters} options={options} onChange={updateFilters} />
      </aside>

      <section aria-label="Events" className="min-w-0">
        <div className="flex flex-col gap-3">
          <label className="sr-only" htmlFor="event-search">
            Search events
          </label>
          <input
            id="event-search"
            type="search"
            placeholder="Search by name, acronym, organizer, or city"
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base shadow-sm focus:border-stone-600 focus:outline-none"
            value={state.filters.query}
            onChange={(e) => updateFilters({ query: e.target.value })}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-stone-600">
            <p aria-live="polite">
              {visible.length} {visible.length === 1 ? 'event' : 'events'}
              {!isDefault && (
                <button
                  type="button"
                  className="ml-3 text-stone-800 underline"
                  onClick={() => setState(DEFAULT_STATE)}
                >
                  Clear filters
                </button>
              )}
            </p>
            <label className="flex items-center gap-2">
              Sort by
              <select
                className="rounded-md border border-stone-300 bg-white px-2 py-1"
                value={state.sort}
                onChange={(e) => setState((prev) => ({ ...prev, sort: e.target.value as SortKey }))}
              >
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {visible.length > 0 ? (
          <ol className="mt-4 flex flex-col gap-4">
            {visible.map((event) => (
              <li key={event.id}>
                <EventCard
                  event={event}
                  subfieldNames={subfieldNames}
                  now={now}
                  mounted={mounted}
                />
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-6 rounded-lg border border-dashed border-stone-300 p-8 text-center text-stone-600">
            <p>No events match these filters.</p>
            <p className="mt-2 text-sm">
              Know one we are missing?{' '}
              <a href={submitConferenceUrl()} className="underline" rel="noopener">
                Suggest a conference
              </a>
              .
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

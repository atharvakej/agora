import { SearchX } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { EventSummary } from '@/lib/data/summary';
import { countPanelFilters, listActiveFilters } from '@/lib/filter/active';
import { applyFilters, DEFAULT_FILTERS, type EventFilters } from '@/lib/filter/facets';
import {
  DEFAULT_STATE,
  searchParamsToState,
  stateToSearchParams,
  type ExplorerState,
} from '@/lib/filter/query';
import { sortEvents } from '@/lib/filter/sort';
import { EVENT_FORMATS, EVENT_TYPES, REGIONS } from '@/lib/schema/enums';
import { createSearch } from '@/lib/search';
import { submitConferenceUrl } from '@/lib/site';
import { getEventTiming } from '@/lib/time/deadline';
import { button, cx, link } from '@/lib/ui/styles';
import ActiveFilters from './ActiveFilters';
import EventCard, { type TimedEvent } from './EventCard';
import ExplorerToolbar from './ExplorerToolbar';
import FilterDrawer from './FilterDrawer';
import FilterPanel, { type FilterOptions } from './FilterPanel';
import SearchBox from './SearchBox';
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const sidebarHeadingId = useId();
  const resultsHeadingId = useId();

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
  const filterNames = useMemo(
    () => ({
      disciplines: Object.fromEntries(disciplines.map((d) => [d.id, d.name])),
      subfields: Object.fromEntries(
        disciplines.flatMap((d) => d.subfields).map((s) => [s.id, s.name] as const),
      ),
    }),
    [disciplines],
  );
  const activeFilters = useMemo(
    () => listActiveFilters(state.filters, filterNames),
    [state.filters, filterNames],
  );

  const updateFilters = (patch: Partial<EventFilters>) =>
    setState((prev) => ({ ...prev, filters: { ...prev.filters, ...patch } }));
  const clearFilters = () => setState((prev) => ({ ...prev, filters: DEFAULT_FILTERS }));

  const panel = <FilterPanel filters={state.filters} options={options} onChange={updateFilters} />;

  return (
    <div className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
      {!drawerOpen && (
        <aside
          aria-labelledby={sidebarHeadingId}
          className="hidden md:sticky md:top-20 md:block md:self-start"
        >
          <h2 id={sidebarHeadingId} className="mb-5 font-serif text-xl font-semibold">
            Filters
          </h2>
          {panel}
        </aside>
      )}

      <section aria-labelledby={resultsHeadingId} className="min-w-0">
        <h2 id={resultsHeadingId} className="sr-only">
          Events
        </h2>
        <div className="flex flex-col gap-4">
          <SearchBox
            value={state.filters.query}
            onChange={(query) => updateFilters({ query })}
            inputRef={searchRef}
          />
          <ExplorerToolbar
            count={visible.length}
            sort={state.sort}
            onSortChange={(sort) => setState((prev) => ({ ...prev, sort }))}
            filtersTrigger={
              <FilterDrawer
                open={drawerOpen}
                onOpenChange={setDrawerOpen}
                activeCount={countPanelFilters(state.filters)}
                resultCount={visible.length}
                canClear={activeFilters.length > 0}
                onClearAll={clearFilters}
              >
                {panel}
              </FilterDrawer>
            }
          />
          <ActiveFilters
            filters={activeFilters}
            onRemove={updateFilters}
            onClearAll={clearFilters}
            fallbackFocus={searchRef}
          />
        </div>

        {visible.length > 0 ? (
          <ol className="mt-6 flex flex-col gap-4">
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
          <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-stone-300 px-6 py-12 text-center dark:border-stone-700">
            <SearchX
              aria-hidden="true"
              className="size-8 text-stone-400 dark:text-stone-500"
              strokeWidth={1.5}
            />
            <p className="mt-3 font-medium text-stone-900 dark:text-stone-100">
              No events match these filters.
            </p>
            {activeFilters.length > 0 && (
              <button
                type="button"
                className={cx(button({ variant: 'secondary', size: 'sm' }), 'mt-4')}
                onClick={() => {
                  clearFilters();
                  searchRef.current?.focus();
                }}
              >
                Clear all filters
              </button>
            )}
            <p className="mt-4 text-sm text-stone-600 dark:text-stone-400">
              Know one we are missing?{' '}
              <a href={submitConferenceUrl()} className={link} rel="noopener">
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

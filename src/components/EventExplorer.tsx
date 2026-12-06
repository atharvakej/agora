import { Bookmark, SearchX, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { EventSummary } from '@/lib/data/summary';
import { countPanelFilters, listActiveFilters } from '@/lib/filter/active';
import { DEFAULT_FILTERS, normalizeFilters, type EventFilters } from '@/lib/filter/facets';
import {
  clearFilters as withoutFilters,
  DEFAULT_STATE,
  searchParamsToState,
  stateToSearchParams,
  type ExplorerState,
  type ExplorerView,
} from '@/lib/filter/query';
import { calendarStatus, selectEvents } from '@/lib/filter/select';
import { sortEvents } from '@/lib/filter/sort';
import { EVENT_FORMATS, EVENT_TYPES, REGIONS } from '@/lib/schema/enums';
import { createSearch } from '@/lib/search';
import { submitConferenceUrl } from '@/lib/site';
import { getEventTiming } from '@/lib/time/deadline';
import { button, cx, link } from '@/lib/ui/styles';
import { MAX_SAVED } from '@/lib/watchlist/store';
import ActiveFilters from './ActiveFilters';
import EventCalendar from './calendar/EventCalendar';
import EventCard, { type TimedEvent } from './EventCard';
import ExplorerToolbar from './ExplorerToolbar';
import FilterDrawer from './FilterDrawer';
import FilterPanel, { type FilterOptions } from './FilterPanel';
import SaveButton from './SaveButton';
import SavedToolbar from './SavedToolbar';
import SearchBox from './SearchBox';
import SharedListBanner from './SharedListBanner';
import { useAnnouncer } from './useAnnouncer';
import { useNow } from './useNow';
import { useWatchlist } from './useWatchlist';
import ViewSwitch from './ViewSwitch';

export interface EventExplorerProps {
  events: EventSummary[];
  disciplines: { id: string; name: string; subfields: { id: string; name: string }[] }[];
  subfieldNames: Record<string, string>;
  builtAt: number;
  /** Absolute site root ("https://atharvakej.github.io/agora/"), for downloaded calendar files. */
  siteUrl: string;
}

const NO_IDS: ReadonlySet<string> = new Set();
const LIST_FULL = `Your saved list is full (${MAX_SAVED} events). Remove some to save more.`;
const plural = (count: number) => `${count} ${count === 1 ? 'event' : 'events'}`;
const nameOf = (event: EventSummary) => event.shortName ?? event.title;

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
  siteUrl,
}: EventExplorerProps) {
  const { now, mounted } = useNow(builtAt);
  const watchlist = useWatchlist();
  const { savedIds, store } = watchlist;
  const [announcement, announce] = useAnnouncer();
  const [state, setState] = useState<ExplorerState>(DEFAULT_STATE);
  const [urlLoaded, setUrlLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Removed in the saved view, but kept on screen (dimmed, with Undo) until the state changes.
  const [removed, setRemoved] = useState<{ state: ExplorerState; ids: ReadonlySet<string> }>();
  const [listFullAt, setListFullAt] = useState<ExplorerState>();
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const focusAfterUndo = useRef<string | null>(null);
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

  useEffect(() => {
    const id = focusAfterUndo.current;
    if (!id) return;
    focusAfterUndo.current = null;
    listRef.current?.querySelector<HTMLElement>(`[data-save-button="${id}"]`)?.focus();
  }, [savedIds]);

  const shared = state.ids;
  const savedView = shared === null && state.filters.saved;
  const keep = savedView && removed?.state === state ? removed.ids : NO_IDS;
  // Only true after the URL is read on the client, so the server HTML is always the list.
  const calendarView = state.view === 'calendar';

  const byId = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const savedEvents = useMemo(
    () => watchlist.ids.flatMap((id) => byId.get(id) ?? []),
    [watchlist.ids, byId],
  );
  const staleIds = useMemo(
    () => watchlist.ids.filter((id) => !byId.has(id)),
    [watchlist.ids, byId],
  );
  const sharedKnown = useMemo(() => shared?.filter((id) => byId.has(id)) ?? [], [shared, byId]);

  const search = useMemo(() => createSearch(events), [events]);
  const hits = useMemo(() => search(state.filters.query), [search, state.filters.query]);
  const timed = useMemo<TimedEvent[]>(
    () => events.map((event) => ({ ...event, timing: getEventTiming(event, now) })),
    [events, now],
  );
  const visible = useMemo(() => {
    const selected = selectEvents(timed, {
      filters: state.filters,
      ids: shared,
      searchHits: hits,
      savedIds,
      keep,
      status: calendarView ? calendarStatus(state.filters) : undefined,
    });
    return calendarView ? selected : sortEvents(selected, state.sort);
  }, [timed, state, shared, hits, savedIds, keep, calendarView]);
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
  // A shared list bypasses everything but the search, so only the search counts as a filter.
  const activeFilters = useMemo(
    () =>
      listActiveFilters(
        shared ? { ...DEFAULT_FILTERS, query: state.filters.query } : state.filters,
        filterNames,
      ),
    [shared, state.filters, filterNames],
  );

  const updateFilters = (patch: Partial<EventFilters>) =>
    setState((prev) => ({ ...prev, filters: normalizeFilters({ ...prev.filters, ...patch }) }));
  const clearFilters = () => setState(withoutFilters);
  const setView = (view: ExplorerView) => setState((prev) => ({ ...prev, view }));
  const setMonth = (month: string | null) => setState((prev) => ({ ...prev, month }));

  const toggleSave = (event: EventSummary) => {
    const { added, capped } = store.toggle(event.id);
    if (capped) {
      setListFullAt(state);
      announce(LIST_FULL);
      return;
    }
    setListFullAt(undefined);
    if (added > 0) {
      announce(`Saved ${nameOf(event)}`);
      return;
    }
    announce(`Removed ${nameOf(event)}`);
    if (savedView) {
      setRemoved((prev) => ({
        state,
        ids: new Set([...(prev?.state === state ? prev.ids : []), event.id]),
      }));
    }
  };

  const undoRemove = (event: EventSummary) => {
    const { added, capped } = store.add([event.id]);
    if (capped) {
      setListFullAt(state);
      announce(LIST_FULL);
      return;
    }
    if (added > 0) announce(`Saved ${nameOf(event)}`);
    focusAfterUndo.current = event.id;
  };

  const saveAll = () => {
    const { added, capped } = store.add(sharedKnown);
    const saved = added > 0 ? `Saved ${plural(added)}.` : '';
    if (capped) setListFullAt(state);
    announce(capped ? `${saved} ${LIST_FULL}`.trim() : saved || 'These events are already saved.');
  };

  const exitShared = () => {
    setState((prev) => ({ ...DEFAULT_STATE, sort: prev.sort, view: prev.view, month: prev.month }));
    searchRef.current?.focus();
  };

  const removeStale = () => {
    store.remove(...staleIds);
    announce(
      staleIds.length === 1
        ? 'Removed 1 saved event that is no longer listed'
        : `Removed ${staleIds.length} saved events that are no longer listed`,
    );
  };

  const panel = (
    <FilterPanel
      filters={state.filters}
      options={options}
      savedCount={savedEvents.length}
      calendarView={calendarView}
      onChange={updateFilters}
    />
  );

  let empty: ReactNode;
  if (shared) {
    empty = sharedKnown.length > 0 && (
      <p className="font-medium text-stone-900 dark:text-stone-100">
        No events in this shared list match your search.
      </p>
    );
  } else if (savedView && savedEvents.length === 0) {
    empty = (
      <>
        <Bookmark
          aria-hidden="true"
          className="size-8 text-stone-400 dark:text-stone-500"
          strokeWidth={1.5}
        />
        <p className="mt-3 max-w-md font-medium text-pretty text-stone-900 dark:text-stone-100">
          {staleIds.length > 0
            ? 'None of your saved events are listed any more.'
            : 'You have not saved any events yet.'}{' '}
          Use the bookmark on any event to keep it here.
        </p>
        <button
          type="button"
          className={cx(button({ variant: 'secondary', size: 'sm' }), 'mt-4')}
          onClick={() => {
            updateFilters({ saved: false });
            searchRef.current?.focus();
          }}
        >
          Browse all events
        </button>
      </>
    );
  } else {
    empty = (
      <>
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
      </>
    );
  }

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
          {shared ? (
            <p className="text-sm text-pretty text-stone-600 dark:text-stone-400">
              Filters are off while you view a shared list. Search still works.
            </p>
          ) : (
            panel
          )}
        </aside>
      )}

      <section aria-labelledby={resultsHeadingId} className="min-w-0">
        <h2 id={resultsHeadingId} className="sr-only">
          {shared ? 'Shared list' : savedView ? 'Saved events' : 'Events'}
          {calendarView && ' calendar'}
        </h2>
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <div className="flex flex-col gap-4">
          {shared && (
            <SharedListBanner
              count={sharedKnown.length}
              allSaved={sharedKnown.every((id) => savedIds.has(id))}
              onSaveAll={saveAll}
              onExit={exitShared}
            />
          )}
          <SearchBox
            value={state.filters.query}
            onChange={(query) => updateFilters({ query })}
            inputRef={searchRef}
          />
          <ExplorerToolbar
            count={visible.length}
            filtered={calendarView}
            sort={state.sort}
            onSortChange={(sort) => setState((prev) => ({ ...prev, sort }))}
            showSort={!calendarView}
            end={<ViewSwitch view={state.view} onChange={setView} mounted={urlLoaded} />}
            filtersTrigger={
              shared ? null : (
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
              )
            }
          />
          <ActiveFilters
            filters={activeFilters}
            onRemove={updateFilters}
            onClearAll={clearFilters}
            fallbackFocus={searchRef}
          />
          {savedView && (
            <SavedToolbar
              events={savedEvents}
              staleCount={staleIds.length}
              persistent={watchlist.persistent}
              siteUrl={siteUrl}
              onRemoveStale={removeStale}
              announce={announce}
            />
          )}
          {listFullAt === state && (
            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {LIST_FULL}
            </p>
          )}
        </div>

        {visible.length > 0 && calendarView ? (
          <EventCalendar
            events={visible}
            now={now}
            month={state.month}
            onMonthChange={setMonth}
            announce={announce}
            filtered={activeFilters.length > 0}
          />
        ) : visible.length > 0 ? (
          <ol ref={listRef} className="mt-6 flex flex-col gap-4">
            {visible.map((event) => {
              const saved = savedIds.has(event.id);
              const isRemoved = !saved && keep.has(event.id);
              return (
                <li key={event.id}>
                  <EventCard
                    event={event}
                    subfieldNames={subfieldNames}
                    now={now}
                    mounted={mounted}
                    dimmed={isRemoved}
                    cornerAction={
                      <SaveButton
                        name={nameOf(event)}
                        saved={saved}
                        mounted={watchlist.mounted}
                        eventId={event.id}
                        onToggle={() => toggleSave(event)}
                      />
                    }
                  />
                  {isRemoved && (
                    <p className="mt-2 flex items-center gap-1.5 px-1 text-sm text-stone-700 dark:text-stone-300">
                      Removed.
                      <button
                        type="button"
                        className={cx(link, 'cursor-pointer')}
                        onClick={() => undoRemove(event)}
                      >
                        Undo<span className="sr-only">, save {nameOf(event)} again</span>
                      </button>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          empty && (
            <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-stone-300 px-6 py-12 text-center dark:border-stone-700">
              {empty}
            </div>
          )
        )}
      </section>
    </div>
  );
}

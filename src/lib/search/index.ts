import Fuse, { type IFuseOptions } from 'fuse.js';

export interface SearchableEvent {
  id: string;
  title: string;
  shortName?: string;
  organizer: string;
  tags: string[];
  location: { city?: string; country?: string };
}

export const SEARCH_OPTIONS: IFuseOptions<SearchableEvent> = {
  keys: [
    { name: 'shortName', weight: 3 },
    { name: 'title', weight: 3 },
    { name: 'organizer', weight: 2 },
    { name: 'location.city', weight: 1 },
    { name: 'location.country', weight: 1 },
    { name: 'tags', weight: 1 },
  ],
  threshold: 0.35,
  ignoreLocation: true,
  minMatchCharLength: 2,
};

export type SearchFn = (query: string) => Set<string> | null;

/** Returns a function mapping a query to the matching event ids, or null for an empty query. */
export function createSearch(events: readonly SearchableEvent[]): SearchFn {
  const fuse = new Fuse(events, SEARCH_OPTIONS);
  return (query) => {
    const trimmed = query.trim();
    if (!trimmed) return null;
    return new Set(fuse.search(trimmed).map((result) => result.item.id));
  };
}

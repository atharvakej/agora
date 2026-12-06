import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  EMPTY_SNAPSHOT,
  getWatchlist,
  type WatchlistSnapshot,
  type WatchlistStore,
} from '@/lib/watchlist/store';

export interface Watchlist extends WatchlistSnapshot {
  savedIds: ReadonlySet<string>;
  /** False during server rendering and hydration, when the list always reads as empty. */
  mounted: boolean;
  store: WatchlistStore;
}

const getServerSnapshot = () => EMPTY_SNAPSHOT;

export function useWatchlist(): Watchlist {
  const store = getWatchlist();
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
  const [mounted, setMounted] = useState(false);
  const savedIds = useMemo(() => new Set(snapshot.ids), [snapshot]);

  useEffect(() => setMounted(true), []);

  return { ...snapshot, savedIds, mounted, store };
}

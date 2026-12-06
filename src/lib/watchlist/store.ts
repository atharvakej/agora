import { isSlug } from '@/lib/slug';

export const WATCHLIST_KEY = 'agora:watchlist';
/** Dispatched on `window` after every write, so every store instance on the page stays in sync. */
export const WATCHLIST_EVENT = 'agora:watchlist';
export const WATCHLIST_VERSION = 1;
export const MAX_SAVED = 500;

export interface WatchlistSnapshot {
  /** Saved event ids in the order they were saved. */
  readonly ids: readonly string[];
  /** False when changes last only until the page is left (storage blocked, full, or newer). */
  readonly persistent: boolean;
}

export interface ChangeResult {
  added: number;
  /** Some ids were not added because the list is full. */
  capped: boolean;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface WatchlistStoreOptions {
  /** Null when `localStorage` is missing or blocked. */
  storage: StorageLike | null;
  /** Source and target of the sync events; `window` in the browser. */
  target: EventTarget | null;
}

interface SyncDetail {
  source: unknown;
  ids: unknown;
  persistent: unknown;
}

export const EMPTY_SNAPSHOT: WatchlistSnapshot = Object.freeze({
  ids: Object.freeze([]),
  persistent: true,
});

function snapshotOf(ids: readonly string[], persistent: boolean): WatchlistSnapshot {
  if (ids.length === 0 && persistent) return EMPTY_SNAPSHOT;
  return Object.freeze({ ids: Object.freeze([...ids]), persistent });
}

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** Valid, unique ids in their original order, at most `MAX_SAVED`. */
export function sanitizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const id of value) {
    if (unique.size === MAX_SAVED) break;
    if (typeof id === 'string' && isSlug(id)) unique.add(id);
  }
  return [...unique];
}

interface Stored {
  ids: string[];
  /** Written by a newer version: read as empty and never overwritten. */
  future: boolean;
}

function parseStored(raw: string | null): Stored {
  const empty = { ids: [], future: false };
  if (raw === null) return empty;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof data !== 'object' || data === null) return empty;
  const { v, ids } = data as { v?: unknown; ids?: unknown };
  if (typeof v === 'number' && v > WATCHLIST_VERSION) return { ids: [], future: true };
  if (v !== WATCHLIST_VERSION) return empty;
  return { ids: sanitizeIds(ids), future: false };
}

/**
 * Saved events in `localStorage`. Never throws: when storage is unavailable or fails, the list
 * lives in memory and snapshots report `persistent: false`.
 */
export class WatchlistStore {
  #storage: StorageLike | null;
  #future = false;
  #snapshot: WatchlistSnapshot | undefined;
  readonly #target: EventTarget | null;
  readonly #listeners = new Set<() => void>();

  constructor({ storage, target }: WatchlistStoreOptions) {
    this.#storage = storage;
    this.#target = target;
    target?.addEventListener(WATCHLIST_EVENT, this.#onSync);
    target?.addEventListener('storage', this.#onStorage);
  }

  getSnapshot = (): WatchlistSnapshot => {
    this.#snapshot ??= snapshotOf(this.#readStorage() ?? [], this.#persistent);
    return this.#snapshot;
  };

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  has(id: string): boolean {
    return this.getSnapshot().ids.includes(id);
  }

  toggle(id: string): ChangeResult {
    const current = this.#current();
    if (!current.includes(id)) return this.#add(current, [id]);
    this.#write(current.filter((saved) => saved !== id));
    return { added: 0, capped: false };
  }

  add(ids: readonly string[]): ChangeResult {
    return this.#add(this.#current(), ids);
  }

  remove(...ids: string[]): void {
    const current = this.#current();
    const drop = new Set(ids);
    const next = current.filter((id) => !drop.has(id));
    if (next.length !== current.length) this.#write(next);
  }

  clear(): void {
    if (this.#current().length > 0) this.#write([]);
  }

  /** Stops listening for sync events. */
  dispose(): void {
    this.#target?.removeEventListener(WATCHLIST_EVENT, this.#onSync);
    this.#target?.removeEventListener('storage', this.#onStorage);
    this.#listeners.clear();
  }

  get #persistent(): boolean {
    return this.#storage !== null && !this.#future;
  }

  /** Ids in storage, or undefined when the store lives in memory. */
  #readStorage(): string[] | undefined {
    if (!this.#storage) return undefined;
    let raw: string | null;
    try {
      raw = this.#storage.getItem(WATCHLIST_KEY);
    } catch {
      this.#storage = null;
      return undefined;
    }
    const stored = parseStored(raw);
    this.#future = stored.future;
    return stored.ids;
  }

  /** The latest ids, rereading storage in case another tab wrote since the last event. */
  #current(): readonly string[] {
    if (!this.#persistent) return this.getSnapshot().ids;
    const stored = this.#readStorage();
    if (stored) this.#set(snapshotOf(stored, this.#persistent));
    return this.getSnapshot().ids;
  }

  #add(current: readonly string[], incoming: readonly string[]): ChangeResult {
    const next = [...current];
    const present = new Set(current);
    let capped = false;
    for (const id of incoming) {
      if (!isSlug(id) || present.has(id)) continue;
      if (next.length >= MAX_SAVED) {
        capped = true;
        break;
      }
      present.add(id);
      next.push(id);
    }
    const added = next.length - current.length;
    if (added > 0) this.#write(next);
    return { added, capped };
  }

  #write(ids: readonly string[]): void {
    if (this.#persistent) {
      try {
        this.#storage?.setItem(WATCHLIST_KEY, JSON.stringify({ v: WATCHLIST_VERSION, ids }));
      } catch {
        this.#storage = null;
      }
    }
    this.#set(snapshotOf(ids, this.#persistent));
    const { ids: saved, persistent } = this.getSnapshot();
    const detail: SyncDetail = { source: this, ids: saved, persistent };
    this.#target?.dispatchEvent(new CustomEvent(WATCHLIST_EVENT, { detail }));
  }

  #set(next: WatchlistSnapshot): void {
    const previous = this.#snapshot;
    if (previous?.persistent === next.persistent && sameIds(previous.ids, next.ids)) return;
    this.#snapshot = next;
    for (const listener of [...this.#listeners]) listener();
  }

  #onSync = (event: Event): void => {
    const detail = (event as CustomEvent<SyncDetail | null>).detail;
    if (!detail || detail.source === this) return;
    if (detail.persistent !== true) this.#storage = null;
    this.#set(snapshotOf(sanitizeIds(detail.ids), this.#persistent));
  };

  #onStorage = (event: Event): void => {
    const { key, newValue, storageArea } = event as StorageEvent;
    if (!this.#storage || (storageArea && storageArea !== this.#storage)) return;
    if (key !== null && key !== WATCHLIST_KEY) return;
    const stored = parseStored(key === null ? null : newValue);
    this.#future = stored.future;
    this.#set(snapshotOf(stored.ids, this.#persistent));
  };
}

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

let shared: WatchlistStore | undefined;

/** The page's store. During server rendering it is an inert, empty in-memory store. */
export function getWatchlist(): WatchlistStore {
  shared ??=
    typeof window === 'undefined'
      ? new WatchlistStore({ storage: null, target: null })
      : new WatchlistStore({ storage: browserStorage(), target: window });
  return shared;
}

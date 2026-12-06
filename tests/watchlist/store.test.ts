import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_SNAPSHOT,
  MAX_SAVED,
  WATCHLIST_EVENT,
  WATCHLIST_KEY,
  WatchlistStore,
  type StorageLike,
} from '@/lib/watchlist/store';

class FakeStorage implements StorageLike {
  readonly data = new Map<string, string>();
  failWrites = false;
  failReads = false;
  writes = 0;

  getItem(key: string): string | null {
    if (this.failReads) throw new DOMException('blocked', 'SecurityError');
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError');
    this.writes += 1;
    this.data.set(key, value);
  }
}

const stores: WatchlistStore[] = [];

function makeStore(storage: StorageLike | null = new FakeStorage(), target = new EventTarget()) {
  const store = new WatchlistStore({ storage, target });
  stores.push(store);
  return store;
}

afterEach(() => {
  for (const store of stores.splice(0)) store.dispose();
});

const stored = (storage: FakeStorage) => JSON.parse(storage.data.get(WATCHLIST_KEY) ?? 'null');
const ids = (count: number, prefix = 'event') =>
  Array.from({ length: count }, (_, i) => `${prefix}-${i}`);

function storageEvent(init: { key: string | null; newValue?: string | null; area?: unknown }) {
  return Object.assign(new Event('storage'), {
    key: init.key,
    newValue: init.newValue ?? null,
    storageArea: init.area ?? null,
  });
}

describe('WatchlistStore', () => {
  it('starts empty and persistent', () => {
    const store = makeStore();
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);
    expect(store.getSnapshot().persistent).toBe(true);
  });

  it('adds, toggles, removes, and clears in saved order', () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    expect(store.add(['asa-2027', 'bsa-2027'])).toEqual({ added: 2, capped: false });
    expect(store.toggle('csa-2027')).toEqual({ added: 1, capped: false });
    expect(store.getSnapshot().ids).toEqual(['asa-2027', 'bsa-2027', 'csa-2027']);
    expect(stored(storage)).toEqual({ v: 1, ids: ['asa-2027', 'bsa-2027', 'csa-2027'] });

    expect(store.toggle('asa-2027')).toEqual({ added: 0, capped: false });
    expect(store.has('asa-2027')).toBe(false);
    store.remove('csa-2027', 'not-saved');
    expect(store.getSnapshot().ids).toEqual(['bsa-2027']);

    store.clear();
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);
    expect(stored(storage)).toEqual({ v: 1, ids: [] });
  });

  it('dedupes and ignores invalid ids', () => {
    const store = makeStore();
    store.add(['asa-2027']);
    const result = store.add(['asa-2027', 'bsa-2027', 'bsa-2027', 'Not A Slug', 'x'.repeat(129)]);
    expect(result).toEqual({ added: 1, capped: false });
    expect(store.getSnapshot().ids).toEqual(['asa-2027', 'bsa-2027']);
  });

  it('caps the list and reports what did not fit', () => {
    const store = makeStore();
    expect(store.add(ids(MAX_SAVED - 2))).toEqual({ added: MAX_SAVED - 2, capped: false });
    expect(store.add(ids(5, 'extra'))).toEqual({ added: 2, capped: true });
    expect(store.getSnapshot().ids).toHaveLength(MAX_SAVED);
    expect(store.toggle('one-more')).toEqual({ added: 0, capped: true });
    expect(store.has('one-more')).toBe(false);
  });

  it('caps, dedupes, and validates what it reads', () => {
    const storage = new FakeStorage();
    const raw = [...ids(MAX_SAVED + 50), 'event-1', 'BAD', 42];
    storage.data.set(WATCHLIST_KEY, JSON.stringify({ v: 1, ids: ['BAD', 42, ...raw] }));
    const snapshot = makeStore(storage).getSnapshot();
    expect(snapshot.ids).toHaveLength(MAX_SAVED);
    expect(snapshot.ids[0]).toBe('event-0');
    expect(new Set(snapshot.ids).size).toBe(MAX_SAVED);
  });

  it('reads invalid JSON as empty and overwrites it on the next write', () => {
    const storage = new FakeStorage();
    storage.data.set(WATCHLIST_KEY, '{not json');
    const store = makeStore(storage);
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);
    store.add(['asa-2027']);
    expect(stored(storage)).toEqual({ v: 1, ids: ['asa-2027'] });
  });

  it('reads a wrong shape or missing version as empty', () => {
    for (const raw of ['null', '[]', '"text"', '{"ids":["asa-2027"]}', '{"v":0,"ids":["a"]}']) {
      const storage = new FakeStorage();
      storage.data.set(WATCHLIST_KEY, raw);
      expect(makeStore(storage).getSnapshot()).toBe(EMPTY_SNAPSHOT);
    }
  });

  it('never overwrites a newer version', () => {
    const storage = new FakeStorage();
    const future = JSON.stringify({ v: 2, items: [{ id: 'asa-2027' }] });
    storage.data.set(WATCHLIST_KEY, future);
    const store = makeStore(storage);
    expect(store.getSnapshot().ids).toEqual([]);
    expect(store.getSnapshot().persistent).toBe(false);

    store.add(['bsa-2027']);
    expect(store.getSnapshot()).toEqual({ ids: ['bsa-2027'], persistent: false });
    expect(storage.data.get(WATCHLIST_KEY)).toBe(future);
    expect(storage.writes).toBe(0);
  });

  it('works in memory when storage is unavailable', () => {
    const store = makeStore(null);
    expect(store.getSnapshot()).toEqual({ ids: [], persistent: false });
    store.toggle('asa-2027');
    expect(store.getSnapshot()).toEqual({ ids: ['asa-2027'], persistent: false });
  });

  it('works in memory when reading storage throws', () => {
    const storage = new FakeStorage();
    storage.failReads = true;
    const store = makeStore(storage);
    expect(store.getSnapshot().persistent).toBe(false);
    expect(() => store.add(['asa-2027'])).not.toThrow();
    expect(store.getSnapshot().ids).toEqual(['asa-2027']);
  });

  it('switches to memory and notifies when a write fails mid-session', () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    store.add(['asa-2027']);
    const listener = vi.fn();
    store.subscribe(listener);

    storage.failWrites = true;
    expect(() => store.add(['bsa-2027'])).not.toThrow();
    expect(store.getSnapshot()).toEqual({ ids: ['asa-2027', 'bsa-2027'], persistent: false });
    expect(listener).toHaveBeenCalledTimes(1);

    storage.failWrites = false;
    store.add(['csa-2027']);
    expect(stored(storage)).toEqual({ v: 1, ids: ['asa-2027'] });
    expect(store.getSnapshot().ids).toEqual(['asa-2027', 'bsa-2027', 'csa-2027']);
  });

  it('follows storage events from other tabs', () => {
    const storage = new FakeStorage();
    const target = new EventTarget();
    const store = makeStore(storage, target);
    const listener = vi.fn();
    store.subscribe(listener);
    store.add(['asa-2027']);
    listener.mockClear();

    const value = JSON.stringify({ v: 1, ids: ['asa-2027', 'bsa-2027'] });
    target.dispatchEvent(storageEvent({ key: WATCHLIST_KEY, newValue: value, area: storage }));
    expect(store.getSnapshot().ids).toEqual(['asa-2027', 'bsa-2027']);
    expect(listener).toHaveBeenCalledTimes(1);

    target.dispatchEvent(storageEvent({ key: WATCHLIST_KEY, newValue: null, area: storage }));
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);

    target.dispatchEvent(storageEvent({ key: WATCHLIST_KEY, newValue: value, area: storage }));
    target.dispatchEvent(storageEvent({ key: null, area: storage }));
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);
  });

  it('ignores storage events for other keys and other storage areas', () => {
    const storage = new FakeStorage();
    const target = new EventTarget();
    const store = makeStore(storage, target);
    store.add(['asa-2027']);
    const before = store.getSnapshot();

    target.dispatchEvent(storageEvent({ key: 'other', newValue: '{}', area: storage }));
    target.dispatchEvent(storageEvent({ key: null, area: new FakeStorage() }));
    const value = JSON.stringify({ v: 1, ids: [] });
    target.dispatchEvent(storageEvent({ key: WATCHLIST_KEY, newValue: value, area: {} }));
    expect(store.getSnapshot()).toBe(before);
  });

  it('syncs two instances on one page through the custom event', () => {
    const storage = new FakeStorage();
    const target = new EventTarget();
    const header = makeStore(storage, target);
    const island = makeStore(storage, target);
    expect(header.getSnapshot()).toBe(EMPTY_SNAPSHOT);
    const listener = vi.fn();
    header.subscribe(listener);

    island.toggle('asa-2027');
    expect(header.getSnapshot().ids).toEqual(['asa-2027']);
    expect(listener).toHaveBeenCalledTimes(1);

    header.remove('asa-2027');
    expect(island.getSnapshot()).toBe(EMPTY_SNAPSHOT);
  });

  it('syncs instances through the custom event even without storage', () => {
    const target = new EventTarget();
    const a = makeStore(null, target);
    const b = makeStore(null, target);
    a.add(['asa-2027']);
    expect(b.getSnapshot()).toEqual({ ids: ['asa-2027'], persistent: false });
  });

  it('spreads a failed write to the other instances', () => {
    const storage = new FakeStorage();
    const target = new EventTarget();
    const a = makeStore(storage, target);
    const b = makeStore(storage, target);
    storage.failWrites = true;
    a.add(['asa-2027']);
    expect(b.getSnapshot()).toEqual({ ids: ['asa-2027'], persistent: false });
  });

  it('sanitizes custom events from unknown senders', () => {
    const target = new EventTarget();
    const store = makeStore(new FakeStorage(), target);
    const detail = { source: {}, ids: ['asa-2027', 'NOPE', 7], persistent: true };
    target.dispatchEvent(new CustomEvent(WATCHLIST_EVENT, { detail }));
    expect(store.getSnapshot()).toEqual({ ids: ['asa-2027'], persistent: true });
    target.dispatchEvent(new CustomEvent(WATCHLIST_EVENT));
    expect(store.getSnapshot().ids).toEqual(['asa-2027']);
  });

  it('rereads storage before writing, so a missed change is not lost', () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    store.add(['asa-2027']);
    storage.data.set(WATCHLIST_KEY, JSON.stringify({ v: 1, ids: ['asa-2027', 'bsa-2027'] }));
    store.add(['csa-2027']);
    expect(stored(storage).ids).toEqual(['asa-2027', 'bsa-2027', 'csa-2027']);
  });

  it('keeps snapshots frozen and stable until the data changes', () => {
    const target = new EventTarget();
    const storage = new FakeStorage();
    const store = makeStore(storage, target);
    store.add(['asa-2027']);
    const snapshot = store.getSnapshot();
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.ids)).toBe(true);
    expect(store.getSnapshot()).toBe(snapshot);

    store.remove('not-saved');
    store.add(['asa-2027']);
    const same = JSON.stringify({ v: 1, ids: ['asa-2027'] });
    target.dispatchEvent(storageEvent({ key: WATCHLIST_KEY, newValue: same, area: storage }));
    expect(store.getSnapshot()).toBe(snapshot);

    store.add(['bsa-2027']);
    expect(store.getSnapshot()).not.toBe(snapshot);
  });

  it('returns the shared frozen EMPTY_SNAPSHOT whenever the list is empty', () => {
    expect(Object.isFrozen(EMPTY_SNAPSHOT)).toBe(true);
    expect(Object.isFrozen(EMPTY_SNAPSHOT.ids)).toBe(true);
    expect(EMPTY_SNAPSHOT).toEqual({ ids: [], persistent: true });
    const store = makeStore();
    store.add(['asa-2027']);
    store.toggle('asa-2027');
    expect(store.getSnapshot()).toBe(EMPTY_SNAPSHOT);
  });

  it('stops listening after dispose', () => {
    const target = new EventTarget();
    const storage = new FakeStorage();
    const a = makeStore(storage, target);
    const b = makeStore(storage, target);
    b.getSnapshot();
    b.dispose();
    a.add(['asa-2027']);
    expect(b.getSnapshot()).toBe(EMPTY_SNAPSHOT);
  });
});

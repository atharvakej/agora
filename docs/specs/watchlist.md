# Spec: watchlist (saved events) and calendar entry points

Status: approved after review (Gemini Neon second opinion incorporated). Phase 2, implemented
after design polish and the iCalendar library.

## Goal

Let visitors save events they care about, see just those, and export them to a calendar, with no
account and no data leaving their browser. This step also adds the visible "Add to calendar" and
"Subscribe" entry points for the iCalendar files.

## Storage: `src/lib/watchlist/store.ts`

- Key `agora:watchlist` in `localStorage`, value `{"v":1,"ids":["asa-2027", ...]}` in the order
  saved. Ids are validated with the shared slug pattern (max 128 characters), deduplicated, and
  capped at 500.
- API: `getSnapshot()`, `subscribe(listener)`, `has(id)`, `toggle(id)`, `add(ids)`,
  `remove(id)`, `clear()`. `add` and `toggle` return `{ added: number; capped: boolean }` so the UI
  can explain a full list instead of silently dropping ids.
- Snapshots (`{ ids: readonly string[]; persistent: boolean }`) are frozen and referentially
  stable until the data changes. A module-level frozen `EMPTY_SNAPSHOT` is the server snapshot.
- Sync:
  - Every write dispatches `window` `CustomEvent('agora:watchlist')`; the store listens to it so
    separate islands and plain Astro scripts on the same page stay in sync regardless of bundling.
  - Cross-tab sync through the `storage` event, including `key === null` (storage cleared) and
    `newValue === null` (key removed).
- Failure handling, never throwing:
  - `localStorage` missing or blocked: in-memory store, `persistent: false`.
  - `setItem` failing later (quota or security error): switch to memory, set `persistent: false`,
    and emit a new snapshot.
  - Invalid JSON: treat as empty, overwrite on next write.
  - Unknown future version (`v > 1`): read as empty and never overwrite.
- Unknown ids (event removed or renamed) stay stored; see "Counts" below.
- Storage is injected in the constructor so tests run without a browser.

## React integration

`useWatchlist()` uses `useSyncExternalStore` with `EMPTY_SNAPSHOT` as the server snapshot, and
returns `mounted` (as `useNow` does). Until mounted, save buttons render as fixed-size invisible
placeholders: no dead buttons without JavaScript, and no layout shift when they appear.

## UI

- **Save button** (bookmark icon) in the card's reserved top-right slot and in the event detail
  page's action group. Static accessible name `Save <short name or title>` with
  `aria-pressed={saved}` (no label swapping). A single polite `role="status"` live region, owned by
  the explorer and separate from the result count, announces "Saved ASA 2027" or "Removed ASA
  2027".
- **Removing in the saved view:** the card stays in place, dimmed, with "Removed. Undo" until the
  next filter change, so keyboard focus is not lost.
- **Saved filter:** a "Saved only" toggle at the top of the filter panel with the count, URL
  parameter `saved=1`. When `saved=1` and the URL has no explicit `status`, the effective status
  is "All" (computed, not written into state), so `?saved=1` shows past saved events too while
  `?saved=1&status=cfp-open` still works. Turning Saved off does not leave `status=all` behind.
- **Header link:** "Saved" plus a count badge in `BaseLayout.astro`, as a plain link to
  `?saved=1` with a small Astro `<script>` (no React) that reads the store and listens for
  `agora:watchlist` and `storage`. The count is hidden until the script runs.
- **Saved view toolbar** (when `saved=1`): "Download calendar (.ics)" builds a one-off file
  client-side with the iCalendar library (no feed headers); "Copy share link" copies a URL with
  `?ids=a,b,c` containing known ids only. If that URL would exceed about 2,000 characters the button
  is disabled with a hint to download the calendar instead.
- **Shared lists:** `?ids=...` shows exactly those events, bypassing the status and facet filters
  (search still applies), with a banner "Viewing a shared list of N events", a "Save all" button,
  and a "View all events" exit. Unknown ids are ignored and never echoed into the page; if none are
  known, the banner says the list is unavailable and "Save all" is disabled. Shared links never
  change storage unless "Save all" is clicked.
- **Counts:** the header badge shows the stored count. On the home page, the "Saved only" count is
  the number of known events; if some saved ids are no longer listed, the saved view offers
  "N saved events are no longer listed. Remove them".
- **Empty state:** "You have not saved any events yet. Use the bookmark on any event to keep it
  here."
- **Privacy and backup note** in the saved view: "Saved in this browser only. Some browsers, such
  as Safari and private windows, may clear this data; download a calendar file or copy a share
  link as a backup."

## Calendar entry points (uses the iCalendar step)

- Event detail page, "Add to calendar" group: "Download .ics" (static `/events/<id>.ics`), and
  static Google Calendar links for the conference dates and for each listed deadline (built at
  build time; no "next deadline" logic that would go stale).
- New `/subscribe/` page (static, works without JavaScript): explains subscribing; for
  `/calendar.ics` and each discipline feed it shows the `https://` URL as selectable text with a
  Copy button first, then a `webcal://` link labelled for Apple Calendar and Outlook, and a Google
  Calendar "add by URL" link (`https://calendar.google.com/calendar/r?cid=<encoded webcal URL>`).
  Notes that Google refreshes subscriptions every 12 to 24 hours and ignores reminders. All URLs
  are built from `Astro.site` plus `withBase()`. Linked from the footer and the saved view.

## URL parameters added

| Param   | Meaning                                                                               |
| ------- | ------------------------------------------------------------------------------------- |
| `saved` | `1` shows only saved events; effective status defaults to All                         |
| `ids`   | Shared list: up to 100 slugs; bypasses status and facets; takes precedence over saved |

Both go through `searchParamsToState` / `stateToSearchParams`, sharing the slug pattern with the
store. The calendar view (next step) renders from the same filtered set, so saved and shared lists
also work there.

## Testing

- Store: add, toggle, remove, clear, dedupe, cap result, invalid JSON, unknown version, storage
  unavailable, `setItem` failure mid-session, `storage` events (including cleared), custom event
  sync between two store instances, snapshot stability, `EMPTY_SNAPSHOT` identity.
- URL state: `saved` and `ids` round trip, ids capped and validated, effective status rules.
- Client calendar export: valid one-off calendar without feed headers for a saved list.

## Acceptance criteria

- Saving on a card updates the header count and the detail page in the same tab and in another
  tab.
- No hydration warnings; without JavaScript everything except saving works and no dead buttons
  appear.
- `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build` pass.

## Review notes

The second opinion led to: custom-event sync and storage-clear handling, dynamic `persistent`,
version and cap semantics, `EMPTY_SNAPSHOT`, mounted placeholders, computed (not stored) status for
saved views, `ids` bypass rules and caps, share-link length limits, static ARIA labels with one
live region, undo instead of vanishing cards, stored-count versus known-count rules, an Astro
script instead of a React island in the header, honest storage-eviction copy, static Google links,
and a `/subscribe/` page that leads with `https://` URLs.

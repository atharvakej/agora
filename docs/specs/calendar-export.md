# Spec: calendar file export (iCalendar)

Status: approved after review (Gemini Neon second opinion incorporated). Phase 2.

## Goal

Let people put conference dates and submission deadlines into the calendar they already use,
either one event at a time or as a subscription that stays up to date.

## Scope of this step

The iCalendar library, static feeds, and per-event files, all tested. The visible buttons and the
subscribe page are wired up in the watchlist step, so this step does not touch existing UI
components or layouts.

## Library: `src/lib/ics/`

Browser-safe and Zod-free (no Node APIs, no schema imports), so the watchlist can build files
client-side.

### Input

A narrow interface satisfied by both `AgoraEvent` and `EventSummary`:

```ts
interface CalendarSourceEvent {
  id: string;
  title: string;
  shortName?: string;
  discipline: string;
  format: 'in-person' | 'hybrid' | 'online';
  location: { city?: string; country?: string };
  dates: { start: string; end: string };
  cfp?: {
    abstractDeadline?: string;
    paperDeadline?: string;
    notification?: string;
    timezone: string;
    url?: string;
  };
  websiteUrl: string;
  summary?: string;
  verified: boolean;
  lastVerifiedAt?: string;
}
```

A small adapter maps `AgoraEvent` (`provenance.status`, `provenance.lastVerifiedAt`) to this shape.

### Entries: `eventToEntries(event, { siteUrl, now })`

- **Conference dates:** an all-day `VEVENT` with `DTSTART;VALUE=DATE` = start and
  `DTEND;VALUE=DATE` = the day after `end` (exclusive end). `SUMMARY` is the short name or title.
  `LOCATION` is "City, Country", "City, Country (Hybrid)", or "Online"; omitted when neither city
  nor country is known. `URL` is the official website. `DESCRIPTION` holds the summary (when
  present), the official link, and the Agora event page link.
- **Each submission deadline (abstract, paper):** a timed `VEVENT` in UTC (`...Z`) that ends at
  the deadline instant from `endOfDayInstant` plus 1 ms (so exactly the next minute) and starts 30
  minutes earlier. `SUMMARY` is "Abstracts due: ASA 2027" or "Papers due: ASA 2027".
  `TRANSP:TRANSPARENT` so it does not mark the person as busy. `DESCRIPTION` spells out the
  official deadline and, when the instant falls on a different UTC date, says so, for example
  "Official deadline: end of Feb 25, 2027, Anywhere on Earth (UTC-12), which is 12:00 UTC on
  Feb 26, 2027." It also links the call for papers.
  Two alarms, each:

  ```
  BEGIN:VALARM
  ACTION:DISPLAY
  TRIGGER:-P7D
  DESCRIPTION:Papers due in 7 days: ASA 2027
  END:VALARM
  ```

  (`TRIGGER:-P1D` with "due tomorrow" for the second.) Note: Google Calendar ignores alarms in
  subscribed calendars; they work on import and in Apple Calendar and Outlook.

- **Notification date** (when present): an all-day `VEVENT` "Decisions expected: ...",
  `TRANSP:TRANSPARENT`, no alarm.
- Unverified (auto-discovered) events: `SUMMARY` prefixed with "[Unverified] " and a sentence in
  the description.
- Optional `CATEGORIES:<discipline>`.
- `LAST-MODIFIED` from `lastVerifiedAt` (`YYYYMMDDT000000Z`) when present.

### Calendar: `buildCalendar({ entries, now, feed? })`

- Always: `VERSION:2.0`, `PRODID:-//Agora//Conference calendar//EN`, `CALSCALE:GREGORIAN`,
  `METHOD:PUBLISH`.
- Only when `feed` is given (subscribed feeds, never one-off downloads): `NAME`,
  `X-WR-CALNAME`, `DESCRIPTION`, `X-WR-CALDESC`, `REFRESH-INTERVAL;VALUE=DURATION:P1D`,
  `X-PUBLISHED-TTL:P1D`. Including these in single-event or watchlist downloads makes Outlook open
  a separate calendar instead of importing.
- No `VTIMEZONE` (all times are UTC or floating dates) and no `SEQUENCE` (there is no revision
  counter; clients update by `UID`).

### Identity

`UID` = `<event-id>.<kind>@atharvakej.github.io` (kind: `event`, `abstract`, `paper`,
`notification`). The host is a hard-coded constant, never derived from the site URL, so a future
custom domain does not duplicate every entry for subscribers. `DTSTAMP` = generation time (UTC).

### Text and line rules (RFC 5545)

- CRLF line endings.
- Escape backslash, semicolon, comma, and newline in TEXT values only (`SUMMARY`,
  `DESCRIPTION`, `LOCATION`, `NAME`, `X-WR-*`); never in `URL` or `UID`. Normalize `\r\n` and `\r`
  to `\n` first, and strip control characters `0x00-0x08`, `0x0B-0x0C`, `0x0E-0x1F`, `0x7F`.
- Fold lines longer than 75 octets (UTF-8 bytes, excluding CRLF); continuation lines start with a
  single space and carry at most 74 content octets. Iterate by Unicode code point so multi-byte
  characters and surrogate pairs (emoji) are never split.

### Google Calendar links: `googleCalendarUrl(entry)`

`https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...&location=...`
with `dates=YYYYMMDD/YYYYMMDD` (exclusive end) for all-day entries and
`dates=YYYYMMDDTHHMMSSZ/YYYYMMDDTHHMMSSZ` for timed ones. Built from unescaped text (plain
newlines), `location` omitted when empty, `details` capped at about 1500 characters.

## Static routes (prerendered at build)

| Route                        | Contents                                                       |
| ---------------------------- | -------------------------------------------------------------- |
| `/events/<id>.ics`           | That event's conference dates, deadlines, and notification.    |
| `/calendar.ics`              | Feed: events that have not ended, with their future deadlines. |
| `/calendar/<discipline>.ics` | Feed: the same, for one discipline (valid even when empty).    |

- `src/pages/events/[id].ics.ts` sits beside `src/pages/events/[id].astro`; output is
  `dist/events/<id>.ics` next to `dist/events/<id>/index.html`.
- Endpoints set `Content-Type: text/calendar; charset=utf-8` (GitHub Pages infers it from the
  extension in production; the header matters for dev and preview).
- All Agora URLs inside files are absolute and include the base path, built from `Astro.site` and
  `withBase()` (`https://atharvakej.github.io/agora/events/asa-2027/`).
- Feeds include only entries still in the future at build time plus conferences that have not
  ended; the daily deploy keeps them fresh.

## Testing

- Unit tests on raw output: CRLF everywhere, every physical line at most 75 UTF-8 octets,
  folding with accented text and emoji, TEXT escaping and control-character stripping, no
  escaping in `URL`/`UID`, all-day exclusive end dates across month and year boundaries, deadline
  instants for AoE, a DST zone, and a half-hour zone, the "different UTC date" sentence, UID
  stability, alarm structure including `DESCRIPTION`, `TRANSP`, feed headers present only for
  feeds, and Google Calendar URL formats.
- Round trip: parse output with `ical.js` (v2, dev dependency) and assert events, times, and
  alarms. `ical.js` is lenient, so the raw-format tests above are still required.
- Build: the routes exist in `dist/` and parse.

## Acceptance criteria

- `/events/asa-2027.ics` imports as an all-day conference span plus a deadline at the correct
  local time (verified through the round-trip tests; the PR notes a manual import check).
- `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build` pass.

## Review notes

The second opinion led to: required alarm `DESCRIPTION`, feed-only calendar headers, the
`CalendarSourceEvent` interface compatible with `EventSummary`, TEXT-only escaping with
control-character stripping and code-point-safe folding, the explicit AoE date-shift sentence,
base-path-aware absolute URLs, `TRANSP:TRANSPARENT`, the Google URL formats, a frozen UID host,
`LAST-MODIFIED`, hybrid and missing locations, and no `SEQUENCE` or `VTIMEZONE`.

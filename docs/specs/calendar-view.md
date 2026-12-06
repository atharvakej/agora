# Spec: calendar view

Status: approved after review (Gemini Neon second opinion incorporated). Phase 2, implemented
last because it extends the explorer that the other steps also change.

## Goal

Show deadlines and conference dates on a month calendar, so people can see what is coming up at
a glance and plan around clusters of deadlines. It reuses the explorer's search and filters.

## Where it lives

- A "List | Calendar" segmented switch in the explorer toolbar (space reserved by design polish),
  URL parameters `view=calendar` and `month=YYYY-MM`. `month` is written only when
  `view=calendar`; it is validated (`01` to `12`, years 2000 to 2100) and defaults to the current
  month in the visitor's time zone.
- Server HTML always renders the list view. The switch is hidden until mount, and the calendar
  renders only on the client, which avoids hydration mismatches from time zones and week starts.
  Search engines and no-JavaScript visitors get the list.
- "Clear filters" and active-filter detection operate on `filters` only and never reset `view`
  or `month`. Switching views keeps all filter, status, and sort state.

## What it shows

- **Deadlines** (abstract and paper) as compact markers on their official date, labelled with
  `shortName ?? title` (truncated), colored by kind, and styled as closed when the deadline instant
  is before now. Their tooltip or popover shows the local closing time via `formatInstant`.
- **Conference dates** as bars from start to end, clipped at week boundaries and continued on the
  next row.
- Notification dates are not shown.
- An "Entries" control (Deadlines, Conferences, Both; default Both) as local UI state, not in the
  URL. Named "Entries" so it does not collide with the status group.
- Status handling: `upcoming`, `past`, and `all` are ignored (month navigation decides what is
  visible); `cfp-open` still applies, so "CFP open" shows only events with an open call. Saved,
  shared, facet filters, and search all apply. The Sort control is hidden in calendar view. The
  toolbar count shows the number of filtered events, labelled as such.

## Layout logic (pure, in `src/lib/calendar/`)

- `detectWeekStartsOn(locale?: string): 0 | 1 | 2 | 3 | 4 | 5 | 6` using
  `new Intl.Locale(locale).getWeekInfo?.() ?? locale.weekInfo`, mapping `firstDay % 7` (Intl uses
  1 to 7 with 7 = Sunday; date-fns uses 0 to 6 with 0 = Sunday), falling back to 1 (Monday).
- `monthGrid(month, weekStartsOn)`: the weeks covering the month (four to six), each day with
  its ISO date, whether it is in the month, and whether it is today (visitor's local date).
- `entriesForRange(events, gridStart, gridEnd)`: deadlines and conference bars touching the visible
  grid, including spillover days from adjacent months.
- `layoutWeek(days, bars, maxLanes = 2)`: bars sorted by clamped start, then longest clamped span,
  then event id; greedy lane assignment; each bar gets start and end columns within the week. Bars
  in lanes `>= maxLanes` are hidden across the whole week and counted in every spanned day's
  "+N more". At most two deadline markers per day are visible; the rest also go into "+N more".

## Interaction and accessibility

- Previous and next month buttons, "Today", and the month and year as a heading; month changes
  are announced through a polite live region.
- Structure: semantic headings and CSS grid week rows, with weekday column headers; no
  `role="grid"` (cells contain several links and multi-day bars, which conflicts with grid
  keyboard expectations). Natural tab order through links.
- Every marker and bar is a link to the event page, with an accessible name such as
  "ASA 2027, papers due Feb 25, 2027".
- "+N more" is a button labelled "3 more items on Feb 25, 2027" with `aria-expanded`. It opens one
  popover at a time listing that day's items; it flips at viewport edges and closes on Escape or
  an outside click, returning focus to the button.
- Today's cell is highlighted; days outside the month are muted.
- Empty month: "Nothing scheduled in March 2027 for these filters", with "Jump to next" and/or
  "Jump to previous" buttons that move to the nearest month with items in that direction.

## Smaller screens

Below `lg` (1024 px, since the sidebar leaves too little width for seven columns at `md`) the grid
becomes an agenda for the same month: days with items in order. Each conference appears once, on
the later of its start date and the first day of the month, labelled with `formatDateRange` (for
example "Conference, Aug 6 - 10, 2027"); deadlines show "Papers due" or "Abstracts due". Same
navigation and Entries control.

## Testing

- `detectWeekStartsOn`: Sunday, Monday, and Saturday locales and the fallback.
- Grid: month boundaries, leap years, each week start, six-week months, today flag.
- Lanes: overlaps, bars crossing week and month boundaries, single-day bars, the tie-breaker,
  hidden-lane overflow counting.
- Entries: deadlines on their official date regardless of zone, closed state from the instant,
  spillover days, notification excluded, `cfp-open` respected.
- URL state: `view` and `month` round trip, `month` omitted for list view, invalid months fall
  back, Clear filters keeps view and month.

## Acceptance criteria

- The calendar shows the same events as the list for the same filters (with the status rules
  above).
- Usable with keyboard only; screen readers announce each item's name and date.
- Works in light and dark mode; agenda at 390 px and 320 px.
- `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build` pass, and headless
  screenshots show no overlap.

## Review notes

The second opinion led to: keeping `cfp-open` in calendar view, the "Entries" name, Clear filters
preserving view and month, the `lg` breakpoint, week-level lane overflow with two lanes and two
markers, `detectWeekStartsOn` with correct day mapping, `shortName ?? title` labels and local
"today", grid-free accessible structure with a specified popover, `entriesForRange` with spillover
days, bidirectional jump buttons, agenda de-duplication, and URL hygiene for `month`.

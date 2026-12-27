# Agora architecture

Agora is a public, read-only directory of academic conferences and calls for papers (CFPs),
starting with sociology. It is a static site: the data lives as YAML files in this repository,
is validated on every change, and is compiled into HTML, JSON, and iCalendar files at build
time. There is no server and no database; personal state (saved events) stays in the visitor's
browser.

Feature-level designs, each reviewed by an independent second opinion, live in
[`docs/specs/`](specs/).

## System overview

```mermaid
flowchart LR
  subgraph sources [CFP Sources]
    WikiCFP
    HNet[H-Net]
  end
  subgraph ingest [Daily ingest workflow]
    Adapters --> Normalize --> Validate --> Dedupe
  end
  sources --> Adapters
  IgnoreList["data/ingest/ignore.yaml"] --> Dedupe
  Dedupe -->|"opens PR"| ReviewPR[Human review]
  ReviewPR -->|merge| DataFiles["data/events YAML"]
  Curated["Manual edits and issue submissions"] --> DataFiles
  DataFiles --> Loader["Loader + Zod schema"]
  Loader --> AstroBuild[Astro static build]
  AstroBuild --> Pages[GitHub Pages]
  AstroBuild --> JsonApi["events.json"]
  AstroBuild --> IcsFeeds["iCalendar files and feeds"]
```

Two paths feed the dataset: people (pull requests or issue forms) and the scheduled ingestion
workflow. Both end in the same place, a reviewed pull request that changes files under
`data/events/`. Nothing reaches the site without passing the same validation and a merge.

## Repository layout

```
data/
  disciplines.yaml              Discipline and subfield taxonomy
  events/<discipline>/<year>/   One YAML file per event; file name = event id
  ingest/ignore.yaml            Listings ingestion must never propose again
  LICENSE.md                    Data license (CC BY-SA 4.0) and source attributions
src/
  lib/schema/                   Zod schemas; enums.ts holds Zod-free constants for the browser
  lib/data/                     YAML loader, cross-file checks, client summaries, hero stats
  lib/time/                     Deadline math, time zones, formatting, key-dates timeline
  lib/filter/                   Facets, sorting, URL state, visible-set selection, filter chips
  lib/search/                   Fuse.js fuzzy search
  lib/calendar/                 Month grid, week lanes, agenda, and labels for the calendar view
  lib/ics/                      iCalendar builder, Google Calendar links, subscription URLs
  lib/watchlist/                Saved-events store and calendar export
  lib/ui/                       Tailwind class recipes and the "/" shortcut guard
  components/                   React islands: explorer, cards, filters, save buttons, key dates
  components/calendar/          Month grid, agenda, overflow popover
  components/icons/             Custom SVGs (logo mark, GitHub mark)
  layouts/, pages/              Astro layout and routes (HTML, JSON, and .ics endpoints)
scripts/
  validate-data.ts              CLI wrapper around the loader
  ingest/                       Ingestion pipeline and source adapters
tests/                          Vitest unit tests and fixtures
docs/specs/                     Reviewed feature specs
.github/workflows/              ci.yml, deploy.yml, ingest.yml
```

## Data model

Every event is one file, for example `data/events/sociology/2027/asa-2027.yaml`. The schema in
[`src/lib/schema/event.ts`](../src/lib/schema/event.ts) defines the fields. The important ones:

| Field          | Notes                                                                          |
| -------------- | ------------------------------------------------------------------------------ |
| `id`           | Lowercase kebab-case, must equal the file name.                                |
| `discipline`   | Must exist in `disciplines.yaml` and match the folder under `data/events/`.    |
| `subfields`    | Ids from that discipline's subfield list.                                      |
| `dates`        | `start` and `end` as `YYYY-MM-DD`.                                             |
| `cfp`          | Optional. At least one of `abstractDeadline` or `paperDeadline`.               |
| `cfp.timezone` | `AoE` (default) or an IANA zone such as `America/New_York`.                    |
| `websiteUrl`   | Official page, `http` or `https` only.                                         |
| `provenance`   | `verified` or `auto-discovered`, the source, and the date it was last checked. |

The loader rejects unknown keys, so typos fail loudly instead of being silently ignored.

### Validation layers

1. **Per file** (Zod schema): types, formats, allowed values, URL protocols, valid time zones,
   `start <= end`, deadlines on or before the event's last day.
2. **Per dataset** ([`src/lib/data/check.ts`](../src/lib/data/check.ts)): unique ids, no two
   events sharing a website URL in the same year, known disciplines and subfields, file name and
   folder consistency.

The same loader runs in three places: `pnpm validate:data`, the Astro build (a bad file fails the
build), and the ingestion pipeline (which refuses to run on invalid data).

### Deadlines and time zones

A deadline is a date plus a time zone, and it stays open until 23:59:59 of that date in that
zone. `AoE` ("Anywhere on Earth") means UTC-12, the latest possible end of the day, which is the
usual convention when an organizer does not name a zone. We only set an explicit IANA zone when
the organizer states one. The math lives in
[`src/lib/time/deadline.ts`](../src/lib/time/deadline.ts) and is unit tested across daylight
saving changes and half-hour offsets. Deadlines stated at a specific time of day (for example
"midday GMT") are not modelled yet.

## Build and rendering

- `getDataset()` loads and validates the data once per build.
- `/` renders the `EventExplorer` island with a compact `EventSummary` per event (no summaries or
  provenance, to keep the payload small) and a hero stats line computed at build time.
- `/events/<id>/` is a static page per event with schema.org `Event` JSON-LD, a live key-dates
  timeline (`KeyDates` island), a save button island, and an "Add to calendar" menu that works
  without JavaScript.
- `/subscribe/` explains calendar subscriptions and lists every feed.
- `/events.json` publishes the full validated dataset (with its license) for anyone to reuse.
- iCalendar files: `/events/<id>.ics`, `/calendar.ics`, and `/calendar/<discipline>.ics`.
- `@astrojs/sitemap` writes the sitemap. The site is served under the `/agora` base path, so
  internal links go through `withBase()` and absolute ones through `absoluteUrl()` in
  [`src/lib/paths.ts`](../src/lib/paths.ts).

### Hydration and "now"

Statuses and countdowns depend on the current time, which differs between the build and the
visitor's browser. Islands start from the build timestamp (`builtAt`) so the server HTML and the
first client render match exactly, then switch to the real clock after mount (`useNow`). Before
mount the UI shows dates only, never a countdown, so visitors without JavaScript never see a
stale "N days left". The same pattern hides save buttons (fixed-size placeholders) and the
List/Calendar switch until mount. The daily scheduled deploy keeps the static HTML current.

### Design system

Tokens live in [`src/styles/global.css`](../src/styles/global.css): self-hosted Source Serif 4
and Inter variable fonts, a "clay" accent scale with separate light and dark shades, and system
dark mode (`color-scheme: light dark`). Components use the class recipes in
[`src/lib/ui/styles.ts`](../src/lib/ui/styles.ts) (`button`, `badge`, `chip`, `segmented`,
`card`, `focusRing`, and so on), written as complete class literals so Tailwind finds them.
Icons come from `lucide-react`, imported individually. Below `md`, filters open in a native
`<dialog>` drawer; the filter panel is only ever rendered once.

### Explorer state in the URL

Filters, sort, view, and month sync to the query string, so any view can be bookmarked or
shared. Defaults are omitted and unknown values are dropped.

| Param        | Values                                                                          |
| ------------ | ------------------------------------------------------------------------------- |
| `q`          | Free-text search                                                                |
| `status`     | `upcoming` (default), `cfp-open`, `past`, `all`                                 |
| `discipline` | Discipline id                                                                   |
| `subfield`   | Comma-separated subfield ids                                                    |
| `format`     | Comma-separated `in-person`, `hybrid`, `online`                                 |
| `region`     | Comma-separated region ids                                                      |
| `type`       | Comma-separated event types                                                     |
| `sort`       | `deadline` (default), `start-date`, `recent`                                    |
| `saved`      | `1` shows saved events; the effective status then defaults to all               |
| `ids`        | A shared list of up to 100 ids; bypasses status and facets (search still works) |
| `view`       | `calendar` for the calendar view (list is the default)                          |
| `month`      | `YYYY-MM`, written only in calendar view                                        |

Within one facet, options are OR-ed; across facets they are AND-ed. The visible set comes from
`selectEvents()` in [`src/lib/filter/select.ts`](../src/lib/filter/select.ts), shared by both
views. "Clear all" resets filters only, never the view or month.

### Saved events

[`src/lib/watchlist/store.ts`](../src/lib/watchlist/store.ts) keeps saved ids in `localStorage`
(`agora:watchlist`, versioned, validated, capped at 500). Writes dispatch a window
`agora:watchlist` event so separate islands and the header's plain Astro script stay in sync;
the `storage` event syncs other tabs. If storage is blocked or full, the store falls back to
memory and says so. React reads it through `useWatchlist()` (`useSyncExternalStore` with a frozen
empty server snapshot). The saved view can download a one-off `.ics` file built in the browser and
copy a share link (`?ids=`); unknown ids are never rendered.

### Calendar view

The calendar renders only on the client, after mount, so search engines and visitors without
JavaScript always get the list. From `lg` up it is a month grid: deadline markers on their
official date, conference bars that continue across week rows (two lanes per week, the rest in a
"+N more" popover), today highlighting, and month navigation announced to screen readers. Below
`lg` it becomes an agenda. The week start follows the visitor's locale through `Intl.Locale`
week info, falling back to Monday. In calendar view only the `cfp-open` status filters; the
other status values are ignored because month navigation decides what is visible. The pure
layout logic lives in [`src/lib/calendar/`](../src/lib/calendar/).

### Calendar files

[`src/lib/ics/`](../src/lib/ics/) builds RFC 5545 output without Zod or Node APIs, so it runs at
build time and in the browser. Conferences are all-day events (exclusive end dates). Each
deadline is a 30-minute UTC block ending at the deadline instant, marked free, with reminders 7
days and 1 day before, and a description that states the official deadline and its UTC date.
UIDs use a frozen host so subscribers get updates instead of duplicates. Feed headers
(`X-WR-CALNAME`, refresh intervals) appear only on subscribed feeds, never on one-off downloads,
because Outlook would otherwise open those as separate calendars. Feeds include only entries
still in the future at build time, and the daily deploy refreshes them.

## Ingestion

`pnpm ingest` runs every adapter registered in
[`scripts/ingest/adapters/index.ts`](../scripts/ingest/adapters/index.ts). An adapter implements:

```ts
interface SourceAdapter<Raw> {
  id: string;
  name: string;
  // Network; skips known sources. On a rate limit or exhausted budget it returns partial
  // results with `stopped` set instead of throwing.
  fetchRaw(ctx: IngestContext): Promise<{ items: Raw[]; stopped?: string }>;
  normalize(raw: Raw, ctx: IngestContext): NormalizeResult; // pure; event or skip reason
}
```

The pipeline ([`scripts/ingest/pipeline.ts`](../scripts/ingest/pipeline.ts)) then:

1. Validates each candidate with the same `EventSchema` the site uses.
2. Dedupes against existing data, earlier candidates in the same run, and the ignore list. It
   matches on source URL, website URL plus year, short name plus year, and title similarity
   (Jaccard of distinctive words at least 0.8, same year, with "Call for papers" style phrases
   stripped).
3. Writes new files with `provenance.status: auto-discovered` and a review header comment.
4. Produces a Markdown report used as the pull request body: a review checklist, notes on
   anything the adapter had to guess, skipped listings, source warnings (sources that stopped
   early), and source failures.

A failing source is recorded and skipped; it never blocks the others. The run exits non-zero
only if every source fails.

All network access goes through a polite fetcher
([`scripts/ingest/http.ts`](../scripts/ingest/http.ts)): a descriptive `AgoraBot` user agent, at
least five seconds between requests to the same host, timeouts, manual redirects with a per-host
cookie jar, no retries on HTTP 429 (`RateLimitedError`), retries for server errors only, and a
per-source request budget (40 per run, redirects and retries included). Tests never touch the
network; adapters are tested against fixtures in `tests/fixtures/`.

### Sources

| Source           | Status   | Notes                                                                   |
| ---------------- | -------- | ----------------------------------------------------------------------- |
| WikiCFP          | Enabled  | Sociology RSS feed plus event pages; CC BY-SA 3.0                       |
| H-Net H-Announce | Enabled  | Listing plus post pages; CC BY-NC-ND 4.0; pagination is rate limited    |
| ISA, BSA         | Deferred | Their terms require permission; research notes in the more-sources spec |
| ESA              | Later    | Only an undocumented GraphQL API                                        |
| ASA, TASA        | Rejected | Bot protection blocks access                                            |

Every adapter imports factual fields only (never description text) and links each event back to
its listing in `provenance.sourceUrl`.

**WikiCFP** reads the per-category RSS feed (currently `sociology`, about 20 items), skips past or
known listings, and fetches each remaining event page for its deadlines and official link. Its
social-science categories include low-quality and predatory conferences, which is the main
reason discovered events go through review.

**H-Net** walks the H-Announce listing, selects Sociology posts of event types (call for papers,
conference, workshop, symposium) from the listing alone, excludes journal and book calls, and
parses post pages with cheerio: related dates (with a rule for calls whose dates are a submission
window), body-text deadlines, location, and format. H-Net returns HTTP 429 for paginated listing
pages, and has also rate limited the first page from GitHub's runners, so coverage is partial;
the adapter stops politely and the report shows a warning. A feed or permission from H-Net would
fix this. Its tests use synthetic fixtures because the real pages contain personal contact
details.

### Review workflow

`ingest.yml` runs daily (and on demand). It opens or skips a single pull request on the
`ingest/auto-discovered` branch:

- If a previous batch is still open, the run is skipped, so reviewer edits on that branch are
  never overwritten.
- Pull requests opened with `GITHUB_TOKEN` start `pull_request` workflows that wait for a
  maintainer to select **Approve workflows to run** (GitHub's June 2026 bot PR policy), so the
  ingest job still runs `validate:data` and the tests itself before opening the pull request.
- To reject an event, delete its file from the branch and add its source URL to
  `data/ingest/ignore.yaml` so it is not proposed again.

### Adding a source

1. Check the source's robots.txt and terms first, and record the policy in the adapter's header.
2. Create `scripts/ingest/adapters/<id>.ts` implementing `SourceAdapter`, using `ctx.fetchText`
   for every request, `ctx.isKnownSource` to avoid refetching, and returning partial results when
   the fetcher throws a stop error (`isStopError`).
3. Keep parsing in pure functions and test them against fixtures (synthetic ones if the source's
   license or personal data rules out committing real pages).
4. Register it in `scripts/ingest/adapters/index.ts`.

## CI and deployment

| Workflow     | Trigger                         | What it does                                              |
| ------------ | ------------------------------- | --------------------------------------------------------- |
| `ci.yml`     | Pushes to `main`, pull requests | Validate data, check formatting, test, type-check, build. |
| `deploy.yml` | Pushes to `main`, daily, manual | Build with `withastro/action` and deploy to GitHub Pages. |
| `ingest.yml` | Daily, manual                   | Discover events and open a review pull request.           |

Scheduled workflows in a public repository are disabled automatically after 60 days without
repository activity; re-enable them in the Actions tab if that happens.

## Design decisions

- **Static site over a database.** A directory of a few thousand events is a few megabytes of
  JSON. Static hosting costs nothing, never sleeps, and gives the best possible SEO. If user
  accounts or reminders are added later, the YAML can be seeded into Postgres.
- **Plain loader over Astro content collections.** The same schema module must run inside Astro
  pages and in standalone `tsx` scripts. A plain `yaml` + `zod` loader avoids coupling to the
  Zod version bundled with Astro.
- **Zod-free client bundle.** Enum constants and time-zone helpers live in modules without Zod
  imports, so the browser bundle stays small.
- **Review before publish.** Auto-discovered data is useful for coverage but unreliable for
  accuracy, so it goes through the same pull request review as human contributions.
- **No accounts.** Saved events live in the browser, with calendar files and share links as the
  ways to move them elsewhere.

## Licensing

The code is MIT licensed (`LICENSE`). The data in `data/` and the published `events.json` are
CC BY-SA 4.0 (`data/LICENSE.md`), which keeps the dataset compatible with the share-alike terms
of WikiCFP (CC BY-SA 3.0, whose adaptations may use later versions). H-Net-derived events are
facts only, each linking to its post. `events.json` carries the license and attribution in its
`license` field, and the site footer links both licenses.

## Roadmap

Phase 2 (calendar view, saved events, calendar files, design polish, H-Net) is complete. Ideas
for next:

- Deadline times of day in the schema (needed for sources such as BSA).
- A feed or crawling permission from H-Net, and ESA as a source.
- More disciplines beyond sociology.
- Social preview images for event pages.

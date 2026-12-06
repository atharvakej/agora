# Agora architecture

Agora is a public, read-only directory of academic conferences and calls for papers (CFPs),
starting with sociology. It is a static site: the data lives as YAML files in this repository,
is validated on every change, and is compiled into HTML at build time. There is no server and
no database.

## System overview

```mermaid
flowchart LR
  subgraph sources [CFP Sources]
    WikiCFP
    FutureSources[More adapters later]
  end
  subgraph ingest [Scheduled ingest workflow]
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
src/
  lib/schema/                   Zod schemas and enum constants (single source of truth)
  lib/data/                     YAML loader, cross-file checks, client summaries
  lib/time/                     Deadline math, time zones, date formatting
  lib/filter/                   Facet filters, sorting, URL query state
  lib/search/                   Fuse.js fuzzy search
  components/                   React islands (EventExplorer, cards, filters, badges)
  layouts/, pages/              Astro layout and routes
scripts/
  validate-data.ts              CLI wrapper around the loader
  ingest/                       Ingestion pipeline and source adapters
tests/                          Vitest unit tests and saved source fixtures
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
saving changes and half-hour offsets.

## Build and rendering

- `getDataset()` loads and validates the data once per build.
- `/` renders the `EventExplorer` React island with a compact `EventSummary` per event (no
  summaries or provenance, to keep the payload small).
- `/events/<id>/` is a static page per event, with schema.org `Event` JSON-LD for search engines.
- `/events.json` publishes the full validated dataset for anyone to reuse.
- `@astrojs/sitemap` writes the sitemap. The site is served under the `/agora` base path, so
  internal links go through `withBase()` in [`src/lib/paths.ts`](../src/lib/paths.ts).

### Hydration and "now"

Statuses and countdowns depend on the current time, which differs between the build and the
visitor's browser. Islands start from the build timestamp (`builtAt`) so the server HTML and the
first client render match exactly, then switch to the real clock after mount (`useNow`). Before
mount the UI shows dates only, never a countdown, so visitors without JavaScript never see a
stale "N days left". The daily scheduled deploy keeps the static HTML close to current.

### Explorer state in the URL

Filters and sort order sync to the query string, so any view can be bookmarked or shared.
Defaults are omitted and unknown values are dropped.

| Param        | Values                                          |
| ------------ | ----------------------------------------------- |
| `q`          | Free-text search                                |
| `status`     | `upcoming` (default), `cfp-open`, `past`, `all` |
| `discipline` | Discipline id                                   |
| `subfield`   | Comma-separated subfield ids                    |
| `format`     | Comma-separated `in-person`, `hybrid`, `online` |
| `region`     | Comma-separated region ids                      |
| `type`       | Comma-separated event types                     |
| `sort`       | `deadline` (default), `start-date`, `recent`    |

Within one facet, options are OR-ed; across facets they are AND-ed.

## Ingestion

`pnpm ingest` runs every adapter in [`scripts/ingest/adapters/`](../scripts/ingest/adapters/).
An adapter implements:

```ts
interface SourceAdapter<Raw> {
  id: string;
  name: string;
  fetchRaw(ctx: IngestContext): Promise<Raw[]>; // network; skips sources already known
  normalize(raw: Raw, ctx: IngestContext): NormalizeResult; // pure; event or skip reason
}
```

The pipeline ([`scripts/ingest/pipeline.ts`](../scripts/ingest/pipeline.ts)) then:

1. Validates each candidate with the same `EventSchema` the site uses.
2. Dedupes against existing data, earlier candidates in the same run, and the ignore list. It
   matches on source URL, website URL plus year, short name plus year, and title similarity
   (Jaccard of distinctive words at least 0.8, same year).
3. Writes new files with `provenance.status: auto-discovered` and a review header comment.
4. Produces a Markdown report used as the pull request body, with a review checklist and notes
   on anything the adapter had to guess (for example the organizer name).

A failing source is recorded and skipped; it never blocks the others. The run exits non-zero
only if every source fails.

All network access goes through a polite fetcher
([`scripts/ingest/http.ts`](../scripts/ingest/http.ts)): a descriptive `AgoraBot` user agent, at
least five seconds between requests to the same host, timeouts, and retries for server errors
only. Tests never touch the network; adapters are tested against saved fixtures in
`tests/fixtures/`.

### WikiCFP

The first adapter reads WikiCFP's per-category RSS feeds (currently `sociology`), skips past or
already-known listings, and fetches each remaining event page for its deadlines and official
link. WikiCFP's crawler policy asks for at most one request every five seconds, which the
fetcher enforces. WikiCFP content is licensed CC BY-SA 3.0, so the adapter imports factual fields
only (no description text) and every imported event links back to its WikiCFP listing in
`provenance.sourceUrl`.

WikiCFP's social-science categories include low-quality and predatory conferences. That is the
main reason discovered events go through review instead of being published automatically.

### Review workflow

`ingest.yml` runs every two days (and on demand). It opens or skips a single pull request on the
`ingest/auto-discovered` branch:

- If a previous batch is still open, the run is skipped, so reviewer edits on that branch are
  never overwritten.
- Pull requests opened with `GITHUB_TOKEN` do not trigger other workflows, so the ingest job runs
  `validate:data` and the tests itself before opening the pull request. Closing and reopening the
  pull request also starts CI.
- To reject an event, delete its file from the branch and add its source URL to
  `data/ingest/ignore.yaml` so it is not proposed again.

### Adding a source

1. Create `scripts/ingest/adapters/<id>.ts` implementing `SourceAdapter`, using `ctx.fetchText`
   for every request and `ctx.isKnownSource` to avoid refetching.
2. Keep parsing in pure functions and test them against saved fixtures.
3. Register it in `scripts/ingest/adapters/index.ts`.
4. Check the source's robots.txt and terms first, and record the policy in the adapter's header.

## CI and deployment

| Workflow     | Trigger                         | What it does                                              |
| ------------ | ------------------------------- | --------------------------------------------------------- |
| `ci.yml`     | Pushes to `main`, pull requests | Validate data, check formatting, test, type-check, build. |
| `deploy.yml` | Pushes to `main`, daily, manual | Build with `withastro/action` and deploy to GitHub Pages. |
| `ingest.yml` | Every two days, manual          | Discover events and open a review pull request.           |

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

## Licensing

The code is MIT licensed (`LICENSE`). The data in `data/` and the published `events.json` are
CC BY-SA 4.0 (`data/LICENSE.md`), which keeps the dataset compatible with the share-alike terms
of WikiCFP (CC BY-SA 3.0, whose adaptations may use later versions). `events.json` carries the
license and attribution in its `license` field, and the site footer links both licenses.

## Roadmap (phase 2)

- Calendar and timeline view of deadlines and event dates.
- Watchlist stored in `localStorage`, and `.ics` calendar export.
- Visual design polish.
- More sources: H-Net announcements and association calendars.
- A larger verified seed dataset.

# Spec: more sources (H-Net now, association calendars after permission)

Status: approved after review (Gemini Neon second opinion incorporated). Phase 2. Touches only
ingestion code, tests, and data docs, so it runs in parallel with the UI work.

## Goal

Widen coverage beyond WikiCFP with moderated, sociology-relevant sources, while respecting each
source's crawling rules and terms. Every new listing still goes through the review pull request.

## Research summary (December 2026)

None of the candidates publishes RSS, iCal, or JSON feeds, so adapters parse server-rendered
HTML.

| Source                      | robots.txt                                       | Terms                                                                                     | Decision                                                                 |
| --------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| H-Net H-Announce            | Allowed, `Crawl-delay: 5`; `/search/` disallowed | Posts licensed CC BY-NC-ND 4.0                                                            | **Build now** (facts only, link back)                                    |
| ISA "Calls for Conferences" | Allowed except `/search`                         | "Reproduction ... expressly prohibited without the express written permission of the ISA" | **Deferred** until written permission                                    |
| BSA key events              | `Allow: /`                                       | Personal use only without a licence                                                       | **Deferred** until written permission (also needs deadline-time support) |
| ESA                         | none                                             | Default copyright; undocumented GraphQL API                                               | Later                                                                    |
| ASA, TASA                   | Bot protection blocks access                     |                                                                                           | Rejected                                                                 |
| CSA                         | Lists only its own meeting                       |                                                                                           | Add manually                                                             |

Facts such as titles, dates, places, and deadlines are imported; description text never is.
Every imported event keeps `provenance.sourceUrl` pointing at the original post. No scraper code
is written for ISA or BSA until permission exists; their notes are kept below for later.

## Contract change: partial results (`scripts/ingest/types.ts`)

`fetchRaw(ctx)` returns `Promise<{ items: Raw[]; stopped?: string }>`. An adapter that hits a
rate limit or its request budget returns what it already fetched plus a reason in `stopped`. The
pipeline records stopped sources in a new `report.warnings` list, rendered in the pull request
body. The WikiCFP adapter is updated to the new shape and must stop (not continue to the next
item) on a rate limit.

## Fetcher changes (`scripts/ingest/http.ts`)

- **Cookies and redirects:** `redirect: 'manual'`, following 301, 302, 303, 307, and 308 up to 5
  hops. Read cookies with `response.headers.getSetCookie()`, keep only `name=value`, store them per
  host, and send them back on later requests to that host. Resolve relative `Location` headers with
  `new URL(location, currentUrl)`. Each hop respects the per-host minimum interval. H-Net answers
  the first request with a 302 to itself plus a session cookie and loops without it.
- **Rate limiting:** HTTP 429 throws `RateLimitedError` immediately, without retrying.
- **Budget:** `ctx.maxRequests` (default 40 per source per run) enforced by the context's fetcher;
  exceeding it throws `BudgetExceededError`, which adapters treat like a rate limit.
- The 5-second minimum interval per host stays and satisfies H-Net's crawl delay.

## HTML parsing

Add `cheerio` (dev dependency, scripts only) for the H-Net adapter. The WikiCFP adapter keeps its
existing parsing.

## H-Net adapter (`scripts/ingest/adapters/hnet.ts`)

- **Listing:** `https://networks.h-net.org/group/73374/all-content?page=N`, from page 0, stopping
  when every post on a page is older than 14 days (posted date in `span.date-line`, `MM/DD/YYYY`),
  after 20 pages, or when the request budget runs out. Never use `/more/` paths (they rate-limit
  aggressively) or `/search/` (disallowed). A listing page with zero `.views-row` items is an error
  (markup drift) and lands in `report.failures`.
- **Selection from the listing alone:** subject fields (`.field--name-field-subject-fields
.field__item`) must include "Sociology"; post type from `.date-title` or, when absent,
  `.field--name-field-announcement-type .field__item`, must be "Call for Papers", "Conference",
  "Workshop", or "Symposium". Only then fetch the detail page.
- **Exclusions:** skip when the title mentions a non-conference call (special issue, journal,
  edited volume, edited collection, book chapter, chapter proposal, monograph), checked on the
  title independently of body text.
- **Title:** strip anchored leading or trailing CFP phrases ("Call for Papers:", "CFP:", "Call for
  Abstracts", "_Call Extended_", "- Call for Papers").
- **Dates** from `.field--name-field-related-date time[datetime]`, first 10 characters (noon-UTC
  placeholders, so no time-zone conversion):
  - "Conference", "Workshop", "Symposium": the event dates.
  - "Call for Papers": treat the range as a **submission window** (deadline = range end) when it
    spans more than 14 days, starts on or before the posted date plus 7 days, and ends on or after
    the posted date; also when start, end, and posted date are the same day. Otherwise treat it as
    the event dates. In the window case, event dates must come from the body text; if none are
    found, skip the post.
  - Always add a reviewer note that H-Net dates on calls are ambiguous.
- **Deadline from body text:** only within the same sentence and at most 80 characters after a
  keyword ("deadline", "due", "submit by", "submissions by", "no later than"), ignoring sentences
  about registration, payment, or notification. Dates may be written "Feb. 20, 2027",
  "February 20, 2027", "20 February 2027", "15th of January 2027". When found it overrides the
  window rule's deadline; when neither yields a date there is no `cfp`.
- **Location** from `.field--name-field-announcement-location .address`: the last part is the
  country; a US state name is dropped instead of being stored as the city.
- **Format:** `online` only when there is no physical address; `hybrid` when an address exists
  and the body says "hybrid" or "and online"/"or online"; otherwise `in-person`. Phrases such as
  "register online" do not count.
- **Website** from the announcement URL field, falling back to the H-Net post. URL shorteners
  (for example `lnkd.in`, `bit.ly`) get a reviewer note.
- **Organizer:** the website domain as a placeholder with a reviewer note (as WikiCFP does).
- **Time zone:** AoE.
- **Identity:** `sourceUrl` = `https://networks.h-net.org/node/<node-id>`, stable if the slug
  changes.

## Shared improvements

- `normalize.ts`: date parsing for "6 May 2027", abbreviated months with a period, ordinals
  ("15th"), day ranges within a month, ranges across months and years, and en or em dashes in
  source text normalized to hyphens before parsing.
- `dedupe.ts`: strip the anchored CFP phrases above in `titleTokens`, so the same conference from
  two sources matches.
- `geo.ts`: add the missing aliases "Republic of North Macedonia" and "Hong Kong SAR", plus a US
  state name list used only to keep states out of `location.city`.

## Fixtures and licensing

- H-Net pages are CC BY-NC-ND and contain personal contact details, so they are not committed.
  Tests use small synthetic fixtures under `tests/fixtures/hnet/` that mirror the real Drupal
  markup (classes, nesting, date formats) with invented events and no personal data. A README
  states they are synthetic.
- `data/LICENSE.md` gains an H-Net note: facts only, each linking to its H-Net post.

## Testing

- Fetcher: cookie round trip through a self-redirect, relative `Location`, redirect cap, 429
  raising `RateLimitedError` without retry, budget exhaustion.
- Pipeline: partial results kept and a warning recorded when a source stops early; failures for
  markup drift.
- H-Net: listing parsing (type with both selectors, subject fields, posted date, node id),
  selection and exclusions, title cleanup, each date rule including the window case where the
  range starts before the posted date, body deadline extraction with each date style and the
  registration exclusion, location and US state handling, format rules, shortener note.
- Dedupe: the same conference from WikiCFP and H-Net with different prefixes.

## Acceptance criteria

- `pnpm ingest --dry-run --source hnet --limit 5` against the live site produces valid candidates
  or clear skip reasons within the crawl delay and request budget.
- The scheduled workflow runs WikiCFP and H-Net.
- `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build` pass.

## Deferred: notes for ISA and BSA (after written permission)

- **ISA** (`www.isa-sociology.org/opportunities?field_type_target_id=230&field_country_value=All`):
  one listing page, open calls only, no detail pages. Items are
  `article.node--opportunity[data-history-node-id]` (an outer wrapper also matches
  `article[data-history-node-id]`); the subtitle reads "Organizer | Venue, City, 6-7 May 2027" but
  may lack the pipe or the city; `.teaser__date` holds the country; `.teaser__deadline` holds
  "Deadline: 6 Dec 2026"; the link is `a.absolute-link` (sometimes a PDF); "& online" means hybrid.
  The `h2` is often the theme rather than the conference name. Check whether `/node/<id>` resolves
  before using it as `sourceUrl`.
- **BSA** (`www.britsoc.co.uk/events/key-bsa-events-lister/`): a table with dates (`DD/MM/YYYY` or
  ranges), a multi-line address (sometimes blank, so fall back to the detail page), CFP status, and
  a detail link; detail pages give the organizer and deadline sentences such as "midday (GMT) on 12
  February 2027", which needs deadline-time support in the schema first. Filter out webinars, and
  use event page URLs as `sourceUrl` (not bare GUIDs).

## Review notes

The second opinion led to: deferring ISA and BSA entirely, synthetic H-Net fixtures (license and
personal data), cheerio, listing-level selection with a fallback type selector, the partial-result
contract and stop-on-429 in WikiCFP, the corrected submission-window rule, tighter body deadline
extraction, hybrid and US state handling, detailed cookie and redirect rules, a larger page cap
with a request budget and markup-drift errors, a longer exclusion list, anchored title cleanup, and
trimming redundant geo aliases.

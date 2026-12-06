# Contributing to Agora

Thanks for helping keep Agora accurate and complete. There are three ways to contribute.

By contributing, you agree that code contributions are licensed under the [MIT License](LICENSE)
and data contributions under [CC BY-SA 4.0](data/LICENSE.md).

## 1. Suggest an event or a correction (no code)

- [Submit a conference](https://github.com/atharvakej/agora/issues/new?template=submit-conference.yml)
- [Report a correction](https://github.com/atharvakej/agora/issues/new?template=report-issue.yml)

A maintainer verifies the details against the official website and adds or fixes the listing.

## 2. Add or edit an event file

Each event is one YAML file at `data/events/<discipline>/<year>/<id>.yaml`, where `<year>` is the
year the event starts and `<id>` is the file name without `.yaml`.

```yaml
id: sssp-2027
title: 77th SSSP Annual Meeting
shortName: SSSP 2027
organizer: Society for the Study of Social Problems
discipline: sociology
subfields: [social-problems, inequality]
eventType: conference # conference | workshop | symposium | colloquium
format: in-person # in-person | hybrid | online
location:
  city: Chicago
  country: United States
  region: north-america # africa | asia | europe | latin-america | middle-east | north-america | oceania | global
dates:
  start: 2027-08-05
  end: 2027-08-08
cfp:
  abstractDeadline: 2027-01-31
  notification: 2027-04-15
  timezone: America/New_York # omit to use AoE (Anywhere on Earth)
  url: https://www.sssp1.org/index.cfm/m/1092/fuseaction/ssspsession2.publicView
websiteUrl: https://www.sssp1.org/index.cfm/pageid/2706/2027_Annual_Meeting/
summary: >-
  One to three factual sentences: the theme, who can submit, and anything unusual.
tags: [annual-meeting]
provenance:
  status: verified
  source: manual
  sourceUrl: https://www.sssp1.org/index.cfm/pageid/2463
  lastVerifiedAt: 2026-12-06
```

Guidelines:

- **Use official sources.** Copy dates and deadlines from the organizer's own pages and link the
  page you used in `provenance.sourceUrl`.
- **Time zones.** Only set `cfp.timezone` when the organizer states one, using an IANA name
  (`Europe/London`, `Asia/Kolkata`). Otherwise leave it out and Agora treats the deadline as
  Anywhere on Earth.
- **Deadlines.** Use `abstractDeadline` for abstracts or proposals and `paperDeadline` for full
  papers. If a call is not open yet, still record its closing date.
- **Subfields** must come from [`data/disciplines.yaml`](data/disciplines.yaml). To propose a new
  subfield or discipline, edit that file in the same pull request.
- **Summaries** are written in your own words. Do not paste text from the call for papers.
- **Same series, new year.** Each edition gets its own file, for example `asa-2027` and `asa-2028`.

Check your change before opening a pull request:

```sh
pnpm validate:data
```

The same check runs in CI, along with the tests and the build.

## 3. Review auto-discovered events

The daily ingestion workflow opens a pull request labeled `auto-discovered` when it finds new
events (and waits while one is still open). For each
new file:

1. Open the official website and confirm the dates, deadlines, location, and format.
2. Replace the placeholder `organizer`, set `subfields`, and add a short `summary` if useful.
3. Set `provenance.status: verified` and update `lastVerifiedAt`.
4. If the event is not a genuine academic event (for example a predatory conference), delete the
   file and add its source URL to [`data/ingest/ignore.yaml`](data/ingest/ignore.yaml).

Close and reopen the pull request to run CI on your edits before merging.

## Code contributions

- Read [docs/architecture.md](docs/architecture.md) first.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`,
  `refactor:`, `test:`, `chore:`), and reference issues as `#123`.
- Keep pull requests small and focused, with tests for behavior changes.
- Before pushing, run `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build`.

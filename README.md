# Agora

Academic conferences and calls for papers, in one place. Agora starts with sociology and is
built to add other disciplines without changing the app.

**Live site:** https://atharvakej.github.io/agora/

## What it does

- Lists upcoming conferences, workshops, and symposia with their submission deadlines.
- Sorts by the next open deadline, with countdowns shown in the visitor's local time.
- Filters by status (upcoming, CFP open, past), subfield, format, region, and event type, and
  keeps the filters in the URL so any view can be shared.
- Shows deadlines and conference dates on a month calendar (an agenda on phones) with the same
  search and filters, in the visitor's time zone and week start.
- Lets visitors save events in their browser (no account), share a saved list as a link, and
  download it as a calendar file. Every event also has an `.ics` file and Google Calendar links,
  and [calendar feeds](https://atharvakej.github.io/agora/subscribe/) keep deadlines in sync.
- Publishes the whole dataset as [`events.json`](https://atharvakej.github.io/agora/events.json).
- Discovers new calls for papers daily (from WikiCFP and H-Net) and proposes them as pull
  requests for review.

## How it works

The data is a set of YAML files in [`data/`](data/), one per event, validated by a shared Zod
schema. Astro compiles them into a static site with React islands for search and filtering,
deployed to GitHub Pages. See [docs/architecture.md](docs/architecture.md) for the full design.

## Getting started

Requires Node 22.23.5 (see [`.nvmrc`](.nvmrc)) and pnpm 11 (pinned in `package.json`).

```sh
nvm use            # or install the version in .nvmrc
corepack enable    # provides the pinned pnpm
pnpm install
pnpm dev           # http://localhost:4321/agora/
```

| Command              | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `pnpm dev`           | Start the dev server.                                          |
| `pnpm build`         | Build the static site into `dist/` (fails on invalid data).    |
| `pnpm preview`       | Serve the built site locally.                                  |
| `pnpm validate:data` | Validate every file under `data/`.                             |
| `pnpm test`          | Run the unit tests.                                            |
| `pnpm check`         | Type-check Astro, TypeScript, and test files.                  |
| `pnpm format`        | Format the code with Prettier.                                 |
| `pnpm ingest`        | Discover new events (`--dry-run`, `--limit N`, `--source ID`). |

## Contributing

Know a conference that is missing, or spotted a wrong date? Use the
[submission form](https://github.com/atharvakej/agora/issues/new?template=submit-conference.yml)
or the [correction form](https://github.com/atharvakej/agora/issues/new?template=report-issue.yml),
or add the YAML file yourself. [CONTRIBUTING.md](CONTRIBUTING.md) explains how.

Always confirm deadlines on the organizer's official website before submitting your work.

## License

- **Code:** [MIT](LICENSE).
- **Data** (`data/` and `events.json`): [CC BY-SA 4.0](data/LICENSE.md). Credit "Agora
  contributors" and share adaptations under the same license. Events imported from WikiCFP are
  derived from listings licensed CC BY-SA 3.0 and link back to their source.

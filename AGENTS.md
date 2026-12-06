## Project

Agora is a static Astro site listing academic conferences and calls for papers. Event data lives
in `data/` as YAML validated by the Zod schemas in `src/lib/schema/`. Read
`docs/architecture.md` before making structural changes.

- Node is pinned in `.nvmrc` (Astro 7 needs at least 22.23.4); run `nvm use` first.
- Before finishing a change, run:
  `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build`.
- Browser code must not import Zod: import constants from `@/lib/schema/enums` and time-zone
  helpers from `@/lib/time/zones`, and use `import type` for schema types.
- Ingestion tests use saved fixtures in `tests/fixtures/`; never call the network from tests.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

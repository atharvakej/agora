# Spec: design polish

Status: approved after review (Gemini Neon second opinion incorporated). Phase 2, implemented
first because the other UI features build on its tokens and primitives.

## Goal

Make Agora look and feel like a calm, trustworthy academic reference: editorial typography,
one restrained accent color, excellent readability on phones, and full keyboard and
screen-reader support. No new product features; this is the visual and interaction foundation.

## Non-goals

- No new data or pages beyond the ones that exist today.
- No user-selectable theme toggle (system dark mode only).
- No component library dependency (no shadcn, MUI, and so on).

## Design language

- **Typography:** headings in Source Serif 4 (variable), body and UI in Inter (variable), both
  self-hosted with `@fontsource-variable/source-serif-4` and `@fontsource-variable/inter` (no
  third-party font CDN). Use the packages' default imports so `unicode-range` lazy-loads
  subsets; `latin-ext` matters for city names such as Kraków, Łódź, and İstanbul. Map them in
  Tailwind v4 `@theme` as `--font-serif` and `--font-sans`. Preload the two Latin `.woff2` files
  (Vite `?url` imports) to limit the flash of unstyled text. Use `tabular-nums` for dates and
  countdowns.
- **Color:** neutral `stone` scale for surfaces and text. One accent, "clay" (a muted
  terracotta, about `#b4532a` at 600), defined as `@theme` tokens `--color-clay-50` to
  `--color-clay-950`. Use `clay-600`/`clay-700` for accent text and focus rings on light
  surfaces and `clay-300`/`clay-400` on dark surfaces; never `clay-600` text on `stone-900`.
  Keep clay visually distinct from the urgent red and soon amber status colors. Status colors
  stay semantic (urgent red, soon amber, later emerald, closed stone) and are tuned for both
  themes.
- **Dark mode:** follows `prefers-color-scheme` through Tailwind's default `dark:` variant. Set
  `color-scheme: light dark` on `html` and add `<meta name="color-scheme" content="light dark">` so
  native controls (`select`, scrollbars, `dialog`) follow the theme. Every component gets dark
  styles; contrast meets WCAG AA in both themes.
- **Shape and depth:** `rounded-xl` cards, hairline borders, very soft shadows; no gradients.
- **Motion:** 150 ms color and shadow transitions only; disabled under
  `prefers-reduced-motion`.

## Building blocks

- `src/lib/ui/styles.ts`: class recipes as plain functions, for example
  `button({ variant: 'primary' | 'secondary' | 'ghost', size: 'sm' | 'md' })`, `badge(tone)`,
  `chip({ active })`, `segmented()` (shared by the status control, the future List/Calendar
  switch, and the calendar's entry toggle), `card()`, and `focusRing`. Every class must appear as a
  complete string literal (no interpolated fragments) so Tailwind's scanner finds it. Plain strings
  mean Astro pages and React islands share them without hydrating anything.
- Icons: import `lucide-react` icons directly where they are used (tree-shaken), with
  `aria-hidden="true"` on decorative icons. `src/components/icons/` holds only custom SVGs: the
  Agora logo mark and the GitHub mark (brand icons are not available in recent `lucide-react`).
- Brand: a simple SVG logo mark (a stylized portico or column, clay on transparent) and the
  "Agora" wordmark in the serif. Replace Astro's default `favicon.svg`; drop `favicon.ico` unless a
  matching one is generated.

## Page-by-page changes

### Global layout (`BaseLayout.astro`)

- Skip-to-content link as the first focusable element.
- Sticky header with a translucent background and bottom hairline: logo mark plus wordmark,
  nav links (Browse, Submit, GitHub icon link). It must also fit a later "Saved" link with a count
  at 320 px wide.
- Footer in three short groups: about (one sentence plus the "dates change" disclaimer), data
  (events.json, licenses), and contribute (suggest, report, GitHub).

### Home (`index.astro` and the explorer island)

- Hero: serif headline, one-sentence subline, and a build-time stats line, for example
  "3 calls for papers open, next one closes Jan 22". Static HTML only; the daily deploy keeps it
  current. Remove the hover-only "Hover a deadline" copy.
- Heading order: `h1` in the hero, an `h2` (visually hidden if needed) above the results, and
  cards use `h2` or `h3` consistently beneath it with no skipped levels.
- Search: full-width input with a search icon, a clear button, and `/` to focus. The shortcut is
  ignored while typing in an input, select, or editable element, when a modifier key is held, or
  while a dialog is open.
- Toolbar row: result count, sort select, and room on the right for the future List/Calendar
  switch. Active filter chips (each removable with an "x") and "Clear all" go on their own
  wrapping row below it.
- Filters:
  - md and up: the current left sidebar, sticky, restyled with the recipes.
  - below md: a "Filters" button showing the active count, which opens a native `<dialog>` with
    `showModal()`, `aria-labelledby` pointing at its heading, a close button, Escape and backdrop
    click to close, body scroll lock while open, and focus returned to the trigger on the
    `close` event. Changes apply live.
  - `FilterPanel` is rendered once at a time: in the sidebar at md and up, or inside the dialog
    only while it is open, so the status radio group never exists twice. Radio `name`s are scoped
    with `useId()`.
- The status selector becomes a segmented control with radio semantics; labels show a visible
  focus ring when their input has keyboard focus (`has-focus-visible:` ring).

### Event card

- Date tile: month abbreviation and day of the next open deadline (labelled "Abstracts" or
  "Papers", accent styling), or of the event start when no deadline is open (labelled "Event",
  muted stone styling so a closed call never looks open). Use `<time datetime>`.
- At `sm` and up the tile sits on the left; below `sm` it collapses into a compact top strip so
  the text keeps the full width at 320 px.
- Countdown text sits under the tile in a line whose height is reserved before mount, so it does
  not shift the layout when it appears.
- Body: kicker (short name and organizer), serif title link, meta row with icons (dates,
  location, format), subfield chips, and an actions row (Call for papers, Website, Details).
- Reserve a top-right slot for the future save button.
- The card itself is not a link (it contains several); the title is the primary link.
- Local closing time must not live only in a `title` tooltip (unreachable on touch and keyboard);
  the detail page shows it inline.

### Event detail page

- Title block (kicker, serif title, meta row with icons) and a primary action group that leaves
  room for the future Save and "Add to calendar" controls.
- "Key dates" becomes a vertical timeline: abstract deadline, paper deadline, notification, event
  dates. Each row has a dot: filled for past dates, accent for the next upcoming date, hollow for
  later ones. Dot states are computed in the existing `LiveDeadline`-style island (or a small
  timeline island) from the live clock, starting from the build time so hydration matches. Rows
  show the official date with its time zone label and, after mount, the closing time in the
  visitor's time zone.
- Details card (discipline, subfields, region, listing provenance) and "Report a correction".

### Submit and 404 pages

Restyled with the same recipes; no content changes beyond tightening copy.

## Accessibility and quality bar

- Visible `focus-visible` rings on every interactive element.
- Icon-only controls have accessible names; decorative icons are hidden from assistive tech.
- Landmarks: one `header`, `nav`, `main`, `footer`; headings in order.
- Text contrast at least 4.5:1 (large text 3:1) in both themes.
- Layout works from 320 px wide with no horizontal scrolling.
- JavaScript: the explorer island and the existing detail-page island only; no new islands on
  other pages. Fonts are limited to the two variable families.

## Acceptance criteria

- Home, filtered home, event detail, submit, and 404 pages restyled in light and dark mode.
- Mobile filter drawer works with keyboard and screen readers.
- `pnpm format && pnpm validate:data && pnpm test && pnpm check && pnpm build` pass.
- Headless screenshots at 1280, 390, and 320 px, light and dark, show no overflow or overlap, and
  the browser console has no errors or hydration warnings.
- Existing unit tests still pass; new pure helpers have tests.

## Review notes

The second opinion led to: `color-scheme: light dark`, per-theme accent shades, a single
`FilterPanel` instance with a fully specified dialog, focus rings on segmented labels, heading
order, a static-only hero stats line, reserved countdown height, a collapsing date tile at small
widths, a muted "Event" tile, the `segmented` recipe and toolbar room for the view switch,
`@theme` font mapping with `latin-ext`, and dropping per-icon wrappers.

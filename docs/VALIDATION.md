# Validation

What has actually been verified, and how. Update only with things that were run or read.

## Day 2: commands run (2026-12-12, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                  | Result                                                      |
| ------------------------ | ----------------------------------------------------------- |
| `npm run typecheck`      | exit 0                                                      |
| `npm run lint`           | exit 0                                                      |
| `npm run format:check`   | exit 0                                                      |
| `npm test`               | 5 files, 48 tests passed                                    |
| `npm run build`          | exit 0; CSS 16.7 kB (4.4 kB gzip), JS 241 kB (74.8 kB gzip) |
| `npm install` (Tailwind) | 0 vulnerabilities reported                                  |

What the 48 tests cover: `summarise` (empty input, per-status counts, resolved findings
excluded, demo-data consistency), `formatDuration` / `formatDateTime` (including invalid
input), `routeFromHash` and the route table (unique ids/paths, every nav href resolves, the
eight required labels in order), badges and `SummaryCard` markup (text labels, `dt`/`dd`),
and App-level behaviour: default overview, one `<h1>`, nav links and `aria-current`, every
route reaching a real page, placeholder and not-found pages, focus moved to the heading
after navigation (not on first load), drawer open/close/Escape with focus return and
`inert`, demo-data labelling, card values matching the data, table headers and rows,
focusable scroll region, and that the only buttons are the two menu controls.

### Inspected in the browser (Browser pane, Chromium-based, dev server on 127.0.0.1:5173)

Viewport emulation at 1440x900, 768x1024 and 375x812; screenshots viewed and DOM measured
with script:

| Check                                            | 1440 | 768         | 375         |
| ------------------------------------------------ | ---- | ----------- | ----------- |
| Page horizontal overflow (scrollWidth > width)   | none | none        | none        |
| Sidebar permanently visible / menu button hidden | yes  | no (drawer) | no (drawer) |
| Summary cards per row                            | 4    | 2           | 1           |

- At 375px the table scrolls inside its own region (341px visible, 640px content), not the page.
- At 375px every visible link/button measured at least 44x44px. The only smaller element
  is the visually hidden skip link, which is shown only on keyboard focus.
- Drawer, real click and key events: opens with focus on Close; page behind is `inert`;
  Escape closes it and returns focus to the menu button; choosing "Reports" navigates,
  closes the drawer, updates the title and focuses the heading; unknown hash shows
  "Page not found"; browser Back restores the previous page.
- Keyboard focus ring visible on a sidebar link after Tab (2px solid accent).
- Console: no errors or warnings (only Vite connection and React DevTools info messages).
- A bug found by inspection and fixed: the "Not run" badge wrapped onto two lines in the
  table; badges now do not wrap (re-measured: one line, 20px).

### Colour contrast (computed from the tokens in `src/index.css`)

WCAG 2.x relative-luminance ratios, calculated with a throwaway script (not committed):
ink on surface 17.85:1; muted on surface 7.58:1; accent on surface 6.70:1; and every
status/severity text on its soft background between 5.59:1 (failed) and 7.08:1 (critical).
Focus ring (accent) on surface 6.70:1, on canvas 6.25:1. These are measurements of token
pairs, not an accessibility audit.

### Not verified on Day 2

- No screen-reader testing (NVDA, VoiceOver) and no automated axe scan of the dashboard.
- Only one browser engine; Firefox and Safari not tried. `inert` is supported in current
  evergreen browsers but was not checked in each.
- Viewport sizes were emulated in a desktop pane, not on physical phones or tablets;
  touch behaviour was not tested.
- Clicking the drawer backdrop to close was not exercised (the close button and Escape were).
- Hover states were not visually inspected.
- Dark mode does not exist.

## Day 1: commands run (2026-12-12, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                    | Result                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm install`              | 215 packages added, 0 vulnerabilities reported                                                                       |
| `npm run typecheck`        | exit 0                                                                                                               |
| `npm run lint`             | exit 0                                                                                                               |
| `npm run format:check`     | exit 0, all files formatted                                                                                          |
| `npm test`                 | 1 file, 1 test passed (App smoke test)                                                                               |
| `npm run build`            | exit 0, `dist/` produced (219 kB JS, 68.6 kB gzip)                                                                   |
| `npm run dev` + HTTP probe | `GET http://127.0.0.1:5173/` returned 200 with `#root`; listener bound to 127.0.0.1 only; process stopped afterwards |

**Limits of this evidence.** The only test is a render smoke test; it proves the toolchain,
not product behaviour. The page was fetched over HTTP, not inspected in a browser.
No cross-OS or CI run has happened.

## Research notes (web search, 2026-12-12; not independently verified)

- Playwright visual comparisons: <https://playwright.dev/docs/test-snapshots>. Search
  results were mostly third-party mirrors; **read the official page and confirm the
  default `threshold` and snapshot-naming behaviour on Day 6** before relying on them.
  Playwright itself warns rendering varies by OS, hardware and headless mode.
- Argos: <https://argos-ci.com/> describes MIT-licensed SDKs and a Playwright SDK
  (`@argos-ci/playwright`). Paid pricing figures conflict across sources; not used.
- Chromatic: <https://chromatic.com/pricing> lists a free tier (reported 5,000
  snapshots/month) and Playwright support. Paid prices unconfirmed.
- Vendor comparison pages are marketing; treat their claims as such.

## Dependency facts checked with `npm view` (2026-12-12)

Peer/engine ranges for typescript-eslint, Vite, Vitest, `@vitejs/plugin-react`,
`@tailwindcss/vite`, Playwright and `@axe-core/playwright`; licences: Playwright
Apache-2.0, `@axe-core/playwright` MPL-2.0, Vite/Vitest/React MIT.

## Not yet validated

Everything about the product hypothesis. Plan: Day 10 write-up comparing the workflow
with plain Playwright, and if possible feedback from 2 or 3 students or small-team devs.

# Validation

What has actually been verified, and how. Update only with things that were run or read.

## Day 3: commands run (2026-12-13, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                | Result                                                       |
| ---------------------- | ------------------------------------------------------------ |
| `npm run check`        | exit 0 (typecheck, lint, format check, tests)                |
| `npm test`             | 9 files, **151 tests passed**                                |
| `npm run build`        | exit 0; CSS 19.9 kB (4.85 kB gzip), JS 261 kB (80.2 kB gzip) |
| `npm audit --omit=dev` | 0 vulnerabilities                                            |

Tests per file: `shared/validation` 55, `server/store` 20, `server/app` 17, `App` shell 11,
`workflow` (UI flows) 13, `format` 10, `routes` 10, `badges` 9, `stepDraft` 6.

What they cover:

- **Validators:** every field, boundary lengths, loopback hosts accepted and remote/
  credentialed/query URLs rejected, path traversal forms, selector engine prefixes, unknown
  step types, malformed payloads, error keys like `steps.2.selector`.
- **Store (real files in a temp directory):** save then reload through a fresh store;
  missing file is empty; malformed JSON and several wrong shapes (wrong version, missing arrays, dangling project reference) raise a corrupt-store error and the
  file is byte-for-byte unchanged; edit preserves `id`/`createdAt` and changes `updatedAt`;
  missing project rejected; **25 overlapping creates all kept**; no temp file left behind.
- **API (real server on an ephemeral loopback port):** CRUD, status codes, non-loopback
  `Host` and `Origin` refused, no CORS headers, 415 for wrong content type, 413 for large
  bodies, 404/405, and a corrupt data file reported as a clear 500 that is left untouched (the message names the file on purpose).
- **UI flows (real service and store behind a stubbed `fetch`):** empty store, create
  project, create a journey with Navigate/Click/Assert steps, remount (refresh), restart the
  service, edit and reorder, persisted; field errors beside fields, focus on first invalid
  field, input kept when the service is down then saved after it returns; overview counts
  and "No runs yet"; no demo text remains.
- **Mutation check:** I temporarily replaced the store's serialising queue with a direct
  call. The overlapping-create test then failed (only 1 of 25 records kept). The change was
  reverted and confirmed gone.

### Real browser walkthrough (Browser pane, Chromium-based, `npm run dev`)

Fresh start with no `data/` directory, then:

1. Projects page showed the empty state. Submitting an empty form showed two errors beside
   the fields, kept the input, and moved focus to "Project name". `https://example.com` was
   rejected with a reason. A valid project saved and showed a success panel.
2. Created a journey with Navigate, Click and Assert text steps; new steps were announced
   in the live region and focus moved to them. Saved; success panel said it has not been run.
3. Reloaded the page: journey listed with project, "Mobile viewport", step summary and
   "Not run". `data/journeyledger.json` inspected on disk: correct content, no temp files.
4. Stopped both processes and started `npm run dev` again: journey still listed.
5. Edited: renamed, moved the Assert step above the Click step, saved. On disk: same `id`
   and `createdAt`, new `updatedAt`, order `navigate, assert-text, click`, same step ids.
   Project select is disabled on edit.
6. Layout at 1440x900, 768x1024 and 375x812: no horizontal page overflow; at 375 every
   visible control measured at least 44px tall; step editor and overview readable.
7. Console: no errors. Both listeners bound to 127.0.0.1 only (checked with
   `Get-NetTCPConnection`). `data/` not reported by `git status`.

## Not verified on Day 3

- Firefox, Safari, real phones, macOS/Linux, CI.
- Screen reader behaviour and an automated accessibility audit (planned Day 7).
- A hand-corrupted file through the real UI (covered by store and API tests only).
- Two browser tabs editing the same record (last save wins by design, untested).
- Any execution of journeys: there is none yet.
- The product hypothesis (see below).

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

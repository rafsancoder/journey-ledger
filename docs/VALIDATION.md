# Validation

What has actually been verified, and how. Update only with things that were run or read.

## Day 7: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, axe-core 4.14.1)

| Command                         | Result                                                           |
| ------------------------------- | ---------------------------------------------------------------- |
| `npm test` (code, no new tests) | 18 files, 249 tests passed (existing suite vs the Day 7 changes) |
| `npm run check` (after)         | exit 0 (typecheck, lint, format check), 21 files, **291 tests**  |
| `npm run build`                 | exit 0; CSS 25.8 kB (5.7 kB gzip), JS 325 kB (94.5 kB gzip)      |
| `npm audit`                     | found 0 vulnerabilities (with axe-core 4.14.1)                   |

Engine facts checked: `npm view axe-core` 4.14.1 (MPL-2.0); `@axe-core/playwright` 4.14.1 exists
but was not used (D-023); a node check of the installed engine showed `axe.source` is a string
and the requested tags select 62 (`wcag2a`), 3, 1, 3 and 1 rules (`wcag2aa`, `wcag21a`,
`wcag21aa`, `wcag22aa`), 105 rules in all. A throwaway script (deleted) ran the real runner on
the demo's `/a11y` page before the tests were written: 2 violations (`button-name` on `.icon`,
`label` on `input`), 13 passed rules, 50 inapplicable, 140 ms.

### Automated, by area (42 new tests)

- Real Chromium + real axe-core + the real demo site (`server/accessibility/accessibility.test.ts`,
  16): the fixture serves problems only on `/a11y` and a corrected page on request; scanning off
  leaves no record; steps pass while exactly the two deliberate rules are reported with targets
  `input` and `.icon`, page URL, checkpoint (final step id, position 3), viewport, engine
  version, profile, times, nearby screenshot id; the run has no notes and no error (popup and
  origin guards untouched); a restart reloads the scan; a fixed page gives a NEW run and scan
  without those rules while the first scan's stored JSON is byte-identical; a failed step gives
  `skipped` with a reason and no results; an unreachable base page gives run `error` and a
  skipped scan; too little time gives `skipped`; a scanner that never answers (the engine script
  is replaced in the real page) is stopped at its budget as `timeout`, the browser is really
  disconnected, the steps and run stay `passed`, the slot is free and a following run
  succeeds; a throwing scanner and an unreadable engine answer are `error` with no results and a
  later real scan works; unfinished scans (`running`, `pending`) become `interrupted` on startup;
  an older run has no `accessibility` key; the store refuses a completed scan without results
  and a failed scan with results; the API accepts only a real boolean and saves the
  configuration with the run; every requested tag is supported by the installed engine.
- Synthetic engine-shaped fixtures (`normalise.test.ts`, 9; clearly labelled, not real
  findings): categories kept apart (incomplete → needs review), nested shadow-DOM targets kept,
  `null` and unknown impacts, rule vs node-entry vs distinct-target counts, hostile snippets
  unchanged, the 100-entry cap with omitted count, incomplete or malformed results refused, and
  `safeGuidanceUrl` rejecting http, `javascript:`, `data:`, other hosts, look-alike hosts,
  credentials, ports and non-strings.
- UI against the real service with synthetic scan records (`accessibility.test.tsx`, 17): not
  scanned wording and the new-run button; skipped, timed-out, failed and interrupted scans show
  the reason, no counts and never "no violations"; violations and needs-review separate with
  rule and node-entry counts, impact badges including "Not specified"; no "100%", "certified" or
  score text; a hostile snippet is shown as text (no `img`, no script, no side effect) and a
  nested target keeps its grouping; unsafe help URLs get no link and safe ones open with
  `noopener`; the impact filter (labelled select) including "Not specified"; a clean scan wording;
  list page empty state and ordering; the unticked checkbox sends no scan option and ticking
  it sends `accessibility: true` (request intercepted, no browser started).

### Real walkthrough (Browser pane, isolated temporary data file, repo `data/` untouched)

Started the service, demo site and Vite with a temporary data file and ran `npm run demo:seed`
(the fourth example journey is new). On Test Journeys the checkbox was unticked; ticking it and
running "Demo: accessibility page" gave a passed run and **Scan completed**: 2 rules with
violations (`button-name` "Buttons must have discernible text" on `.icon` and `label` "Form
elements must have labels" on `input`, both Critical), 0 needs review, 13 passed, 50 not
applicable, the page URL, "after the final step (step 3)", viewport, axe-core 4.14.1, the five
tags, scope text, time budget, a link to the nearby screenshot and the "not the same instant"
note. After `npm run demo:a11y -- fixed` a second scanned run passed and its scan said "No
automated violations detected in this scanned state". The Accessibility list showed both scans;
the first still said 2 rules. After stopping and restarting the service (by PID) the API still
returned both scans with the same counts. At a 375 px viewport the findings page had no
horizontal overflow (document scroll width 375). The sidebar footer was corrected from "Day 6"
text. Processes I started were stopped by PID; viewport emulation was reset.

### Not verified on Day 7

- The new screens were **not** scanned with axe themselves and not tested with a screen reader;
  keyboard operation relies on native controls (checkbox, select, links, `details`) and was not
  walked through by hand. Focus rings come from the existing global style.
- Real needs-review results from a real page (the demo produces none); that shape is only tested
  with synthetic fixtures. Real shadow-DOM or iframe pages were not scanned.
- Other browsers or operating systems; heavy pages near the 100-entry cap or the time budget.
- Reproducing a finding in another tool is documented, not automated.

## Day 6: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19)

| Command                  | Result                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npm run check` (before) | exit 0, 14 files, 202 tests passed (Day 5 baseline)             |
| `npm run check` (after)  | exit 0 (typecheck, lint, format check), 18 files, **249 tests** |
| `npm run build`          | exit 0; CSS 25.3 kB (5.6 kB gzip), JS 304 kB (89.7 kB gzip)     |
| `npm audit`              | found 0 vulnerabilities (with pixelmatch 8.0.0, pngjs 7.0.0)    |

Libraries: `npm view` gave pixelmatch 8.0.0 (ISC, ESM, ships types), pngjs 7.0.0 (MIT, node

> = 14.19), @types/pngjs 6.0.5. pixelmatch's README (read in `node_modules`) gives defaults
> threshold 0.1, `includeAA` false, and requires equal dimensions; `effectiveSettings()` reads the
> installed versions at run time and a test asserts they are recorded.

### Automated, by area

- Arithmetic on small synthetic PNGs: identical images give 0 differences; a 40×20 block gives
  exactly 800 differing pixels and 800 / (w×h) percent (not per channel); threshold 0.1 vs 0
  on the same pair gives 0 vs every pixel (sensitivity and allowed count are separate); a
  different size is reported, never resized; empty, truncated, corrupt, oversized and
  absurd-header files are refused with a named reason.
- Workflow (no browser): unreviewed is not a pass; approval keeps scope, context, source ids and
  a private image copy; ineligible candidates (failure screenshot, other run, other step, failed
  run or step, no evidence, missing, corrupt or wrong-size file, unrecorded capture context) are
  rejected and leave no baseline or stray file; matched, changed, incompatible (size, browser
  major version, scale, profile, missing context) and error (missing, corrupt, tampered
  baseline) results; a failed diff write is an `error`, not a success; one comparison at a time;
  v2 replaces v1 while v1, its image and earlier comparisons stay byte-identical; stale and
  overlapping approvals give a conflict and no orphan files; runs used by a comparison survive
  the 200-run cap; a journey edit (selector) needs fresh review, a rename does not; the saved
  run snapshot is used; other viewports and steps are separate; HTTP statuses; restart; a Day 5
  (version 2) file upgrades to 3; a damaged baseline record is reported and not overwritten.
- UI against the real service: unreviewed state, review panel, approve, cancel, failed run,
  conflict message, matched, "Functional checks passed · visual change detected", comparison
  viewer (three images, legend, settings, original links), approve v2 from the viewer, old
  comparison still on v1, incompatible explanation, Visual Changes list after a restart.
- Real Chromium end to end (`server/visual/endToEnd.test.ts`): A approve v1, B unchanged run
  matches (0 of 1,024,000 pixels), C change the demo look, D run passes and both compared
  steps are changed, E approve v2, F matches v2, G the earlier comparison is byte-identical and
  still on v1; the demo's default page is byte-identical to the Day 5 page.

### Real walkthrough (Browser pane, isolated temporary data file, repo `data/` untouched)

Ran the desktop journey from the UI; every screenshot Unreviewed; opened the review panel
(image, project, journey, step, viewport, `chromium 160.0.8195.19`, OS, locale, time zone);
approved step 1 in the UI and step 3 by API. After `npm run demo:theme -- changed` a new run
passed and steps 1 and 3 were compared as changed: **6,574 of 1,024,000 pixels (0.64%)**; step
2 was skipped as unreviewed. The comparison page showed baseline v1, current and difference
(red button area) with legend and settings. Approved v2 for steps 1 and 3; a new run matched
(0 pixels, v2). The first comparison was byte-for-byte the same afterwards and still said v1.
The API was restarted; Visual Changes still listed everything, the old comparison said "since
replaced by v2". On a 375 px wide viewport the pages had no horizontal overflow. Processes I
started were stopped by PID.

### Not verified on Day 6

- Other browsers, operating systems or machines; behaviour with a different font set.
- A real disk-full when saving a diff (simulated by a failing write).
- Screen-reader and automated accessibility audit of the new screens (Day 7 adds scanning);
  keyboard use was reasoned about (native buttons and links) and not exercised by hand beyond
  the tests' role queries.
- Very large images and heavy workloads beyond the enforced bounds.

## Day 5: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19)

| Command                  | Result                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npm run check` (before) | exit 0, 12 files, 181 tests passed (Day 4 baseline)             |
| `npm run check` (after)  | exit 0 (typecheck, lint, format check), 14 files, **202 tests** |
| `npm run build`          | exit 0; CSS 24.0 kB (5.5 kB gzip), JS 280 kB (84.7 kB gzip)     |

New automated coverage (real Chromium and the real demo site unless noted):

- **Capture:** three after-step PNGs for a passing desktop run, each linked to its step id,
  1280×800 read from the file and equal to the recorded size, byte size equal to the file, the
  first and last image differ; mobile is a separate run with 390×844 images and its own ids;
  no image data in the JSON file; environment fields present (browser version, Playwright
  version, time zone, scale factor 1, tested revision `unknown`).
- **Failure image:** failing assertion gives two after-step images and exactly one `failure`
  image for step 3, none for skipped step 4.
- **Capture failure:** a store whose writes always fail (simulated disk full): the run stays
  `passed`, all three captures are `failed` with the reason, evidence is `incomplete 0 of 3`,
  and the run summary still says `passed`. Failing run plus failing failure-capture: still
  `failed`, original assertion text unchanged and not replaced by the disk error.
- **Timeout:** run limit 2.5 s on a hanging page: `error/run_timeout`, finished well inside
  15 s, browser disconnected, the cut-off step has no image, step 1 does, evidence
  `incomplete`; a following run passes with three images.
- **API:** image by id (200, `image/png`, inline; `?download=1` attachment with an id-built name;
  bytes equal the file); the same image and run after building a brand-new store, manager and
  server on the same folder ("restart"); unknown id, six traversal spellings (`..`, encoded
  slashes and backslashes, a run-id/artifact-id pair, a drive path), no id, wrong method:
  404 or 405 as JSON; a deleted file: 404 `image_missing` with neither the temp folder nor
  the word "artifacts" in the body; a capture that failed has no image (404).
- **Store and older data:** unsafe ids rejected, atomic write leaves no `.tmp`, folders of runs
  no longer stored are removed, a run without `evidence` loads and reports status `none`, a
  malformed `evidence` is reported as a damaged file and the file is left in place.
- **Viewer (jsdom, runs written straight into the data file):** one image per step with alt
  text, real width and height, open-in-new-tab with `noopener`, download link; no wording that
  claims a comparison passed; settings list with "Unknown" tested revision and "Not recorded"
  for a missing value; "Passed" with "Screenshots incomplete (1 of 3)", failed and skipped
  reasons, also on the run list; failure label and no image for a skipped step; older run with
  no evidence (no alert, no settings); missing image file; running run.

### Real runs (Browser pane, `npm run dev` with a temporary data file; the real `data/` folder was not touched)

1. `npm run demo:seed` added the project and three journeys.
2. Ran, from the Test Journeys page: desktop pass, mobile pass, mobile fail. Results: Passed 3/3,
   Passed 3/3, Failed at step 3 (step 4 skipped).
3. **The PNGs were opened and looked at.** Desktop step 1 shows "Idle", step 2 "Working...",
   step 3 "Task complete" (1280×800); mobile step 1 shows "Idle" at 390×844; the failure image
   of the failing mobile run shows "Task complete" while the assertion expected "Task finished
   successfully", i.e. the real page at the time of failure. The recorded sizes in the store
   (1280×800, 390×844) match the images. Identical steps gave byte-identical files across
   the two mobile runs (9286, 9935, 10232 bytes), which is an observation on this machine only.
4. Stored environment: Chromium 160.0.8195.19, Playwright 1.66.0, Windows_NT 10.0.26300 (x64),
   en-US, a local time zone, light scheme, scale factor 1, JourneyLedger revision `0d8f39d`,
   tested application revision `unknown`. The JSON file contains no PNG data.
5. Endpoint through both the Vite proxy and the service: 200 `image/png`, attachment name
   `journeyledger-run-c343932c-step-3-failure.png`, `nosniff`; unknown id and traversal
   spellings gave 404.
6. Stopped and restarted the whole stack: all three runs, their "complete 3/3" evidence and
   the images were still served.
7. Deleted one PNG behind the app's back: the run page showed "The image file is missing" for
   that step, with the rest of the page intact. (A first version cached images for an hour and
   still showed the deleted one; changed to `no-store` and re-verified.)
8. 375 px: no horizontal overflow, original aspect ratio kept (177×384 thumbnails of 390×844
   images). The only target measured under 44 px was the "Capture settings" toggle (20 px);
   it was then given a 44 px minimum height. That last change was **not re-measured** in the
   browser.
9. Stack stopped by its process id; no listeners left on 5173, 8787, 4180 and no Chromium
   processes left.

### Not verified on Day 5

- The "less than 300 ms of the run budget left" skip path and a screenshot that really times out
  at 3 s: the code exists but no test produces those conditions reliably.
- A genuine full disk or permission error (write failure is simulated), and a page that crashes
  while a screenshot is taken.
- A very tall or very long page, high-DPI displays (device scale factor is always 1) and
  pages with animations or web fonts; only the small demo page was captured.
- Keyboard-only and screen-reader use of the viewer (focus styles reviewed by eye only).
- Identical output on another computer, browser version or operating system (not claimed).
- Firefox/WebKit, macOS/Linux, and the Day 4 items already listed below.

## Day 4: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 1259)

| Command                           | Result                                                      |
| --------------------------------- | ----------------------------------------------------------- |
| `npm install playwright`          | 0 vulnerabilities                                           |
| `npx playwright install chromium` | Chromium 1259 installed (about 1 GB on disk with extras)    |
| `npm run check`                   | exit 0 (typecheck, lint, format check, tests)               |
| `npm test`                        | 12 files, **181 tests passed**, about 24 s                  |
| `npm run build`                   | exit 0; CSS 23.1 kB (5.3 kB gzip), JS 273 kB (82.8 kB gzip) |
| `npm audit`                       | 0 vulnerabilities                                           |

Tests per file: `shared/validation` 55, `server/app` 21, `server/store` 20, `server/runner/runner`
13, `workflow` 13, `App` 11, `routes` 11, `format` 10, `badges` 9, `runStore` 6,
`stepDraft` 6, `runs` (UI) 6.

New Day 4 coverage:

- **Runner, real Chromium + real demo site (13 tests):** passing Navigate → Click → Assert
  (the assertion step took over 200 ms, proving it waited for the delayed message); failing
  assertion with the later step skipped and a run that is `failed`, not `error`; literal,
  case-sensitive matching (`task complete` and `Task.*` both fail); a second start while one
  runs is refused (two simultaneous starts: exactly one wins) and a later start works;
  run time limit: browser really closed (`isConnected()` false), finished far sooner than the
  30 s navigation limit, next run passes; **off-origin redirect fails clearly and the other
  server receives 0 requests**; HTTP 500 is a step failure; missing element is a step
  failure; unreachable base URL is `setup_failed` with every step skipped and none blamed;
  launch failure is recorded on the run and frees the slot; unapproved target, too many steps
  and unknown journey are rejected and save nothing; a snapshot survives editing the journey
  and a store restart; an orphaned `running` record becomes `interrupted`.
- **Store (6):** a Day 3 version 1 file loads with its data and is upgraded on first write;
  runs persist through a fresh store; a finished run cannot be changed back; interrupted
  recovery; newest-first listing; a damaged run record is reported and the file untouched.
- **API (4):** runner info, start validation (bad ids; extra properties like `url`,
  `executablePath`, `command` are not read), 404/405, 422 for an unapproved target.
- **UI with real service and Chromium (6):** empty states, disabled Run button with the
  reason, run passing and failing journeys from the list and read the detail pages, refresh,
  service restart, overview counts, and the busy message from the service.
- A first version of the request guard passed an off-origin redirect (found by a
  throw-away experiment: the other server was hit once). It was replaced and the test above
  now guards against a regression.

### Real browser walkthrough (Browser pane, `npm run dev`, temporary data file)

1. Started the stack; listeners were on 127.0.0.1 only for 5173, 8787 and 4180.
   `npm run demo:seed` added the project and two journeys; running it again added nothing.
2. Ran "should pass" from the journeys list: landed on the result page, all 3 steps Passed,
   step 3 about 1 s. Ran "should fail": the page showed the live state (step 3 Running, step 4
   Pending), then "Failed at step 3" with the expected text, what the page really said, the
   5 s wait, and step 4 Skipped. Mobile run showed 390×844.
3. Reloaded the page, opened Test Runs and the Overview: both results and correct counts
   ("1 passed · 1 failed").
4. Started a run through the API; a second start returned **HTTP 409 run_busy**. Killed the
   whole process tree mid-run (file still said `running`, no Chromium left), restarted:
   "Marked 1 unfinished run(s) as interrupted"; the run showed Interrupted with steps
   passed, passed, skipped, skipped.
5. At 375 px: no horizontal overflow on runs, run detail, journeys; after a fix every link and
   button measured at least 44 px. At 1440 px the layout matches the Day 2/3 design.
6. Console: no errors from the pages themselves. The only errors seen came from my own
   process kill (connection refused) and a syntax slip I introduced and fixed during the
   session. The real `data/journeyledger.json` was not touched.

## Not verified on Day 4

- A multi-hop redirect chain (only a single off-origin hop is tested), popups, downloads,
  JavaScript dialogs, service-worker blocking, and a blocked sub-resource: the code exists
  but has no dedicated test.
- The persistence-failure path (final save failing twice) and cleanup errors reported in
  notes.
- Chromium launch failure from a genuinely missing browser (simulated by a failing launcher).
- Firefox/WebKit (not supported), macOS/Linux, CI, real phones, screen readers.
- Any hostile or non-local page; the guard is not designed for them.
- Runs of 20 steps or a long journey end to end; the 20-step limit is tested only by
  lowering `maxSteps`.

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

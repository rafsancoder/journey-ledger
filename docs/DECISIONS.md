# Decisions

Format: context, decision, alternatives, consequences. Status is `Proposed` until the
owner approves at a checkpoint.

## D-001: Positioning and what is not novel

**Context.** Mature tools exist. Playwright has built-in visual comparison
(`expect(page).toHaveScreenshot()`, pixel diff with configurable threshold) and an HTML
reporter. Argos (MIT-licensed, Playwright SDK, hosted review UI, free tier reported as
5,000 screenshots/month) and Chromatic (Storybook/Playwright/Cypress, hosted review,
free tier reported as 5,000 snapshots/month) provide review-and-approve workflows.
Sources are in `VALIDATION.md`.

**Decision.** JourneyLedger does not claim novelty in screenshot diffing, approval flows
or axe-core scanning. The only hypothesis we test is that a **zero-account, local-only,
commit-stamped evidence bundle** (journey + screenshots + a11y + approval history) is a
useful, simple workflow for students and small teams.

**Reuse.** Playwright for browser control and (Day 6, to be evaluated) its screenshot
comparison primitives; `@axe-core/playwright` for accessibility (MPL-2.0: used as an
unmodified dependency, which is compatible with an MIT project).

**Consequence.** If Playwright's built-in tooling already satisfies a user, that is a
legitimate finding to document on Day 10, not a failure to hide.

## D-002: Single package, no monorepo

**Decision.** One `package.json`. Frontend in `src/`; a small Node service arrives in
`server/` on Day 4. **Alternatives:** npm workspaces/monorepo (more ceremony than ten days
of work justify). **Revisit** if the server and web need different dependency sets.

## D-003: Stack versions (verified 2026-12-12 via `npm view`)

Vite 8.4.2, React 19.3.1, Vitest 5.1.2, ESLint 10.17.0, typescript-eslint 8.75.0,
Prettier 3.10.2, `@vitejs/plugin-react` 6.3.1. Playwright 1.66.0 and
`@axe-core/playwright` 4.14.1 are available and will be added on Days 4 and 7.

**TypeScript is pinned to `~6.0.3`, not the newest 7.0.2.** `typescript-eslint@8.75.0`
declares peer `typescript >=4.8.4 <6.1.0`, so TS 7 would break linting. Revisit when
typescript-eslint supports it.

Node requirement is driven by Vitest 5 (`^22.12 || ^24 || >=26`), which is stricter than
Vite (`^20.19 || >=22.12`).

Deferred on purpose to avoid dependency churn: Tailwind (added Day 2, see D-008),
Playwright (Day 4), axe-core (Day 7).

Day 2 addition: `tailwindcss` and `@tailwindcss/vite` 4.3.5 (MIT; the plugin's peer range
includes Vite 8), installed as dev dependencies because they are build tooling.

## D-004: Loopback-only and local-target-only execution

**Decision.** The Vite dev server binds `127.0.0.1` with `strictPort`. The Day 4 Node
service will also bind loopback only, accept only configured `localhost`/`127.0.0.1`/`[::1]`
targets, and run journeys expressed as validated data (fixed step vocabulary), never as
scripts or shell commands. **Alternative:** a generic remote runner (rejected: SSRF and
abuse surface, against the brief).

## D-005: Local evidence is gitignored by default

`.journeyledger/` (run data) and `evidence/` are in `.gitignore` so screenshots are never
committed by accident. Journey definitions (Day 3) will live in a separate, committable
location. Publishing evidence requires a deliberate, reviewed action.

## D-006: Licence (Proposed)

MIT, copyright `rafsancoder`. Permissive and conventional for a portfolio project.
**Needs owner confirmation**; change the `LICENSE` file and `package.json` if you prefer
another.

## D-007: Tooling choices

Vitest (shares Vite config; jsdom + Testing Library for component tests). ESLint flat
config with `typescript-eslint` recommended rules and `react-hooks`. Prettier for
formatting. Strict TS flags beyond `strict`: `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, `verbatimModuleSyntax`.

## D-008: Day 2 frontend choices (Proposed)

- **Hash router, no router library.** Eight flat routes. `#/projects` links need no server
  configuration, and back/forward work. About 30 lines, unit-tested, and `routes.ts`
  doubles as the nav definition. Alternative: React Router (8.5.4), the conventional
  choice; rejected for now as unnecessary weight. **Revisit on Day 3** if journey detail
  pages need nested or parameterised routes. Consequence: a same-page `#main-content`
  skip link would collide with the router, so the skip link moves focus by script.
- **Inline SVG icons, system font stack.** No icon library and no web-font requests, so
  the app makes no network calls and has no extra dependency to audit.
- **Tailwind v4 with tokens in `@theme`.** One place to change the palette. Palette: cool
  neutrals, navy ink, a single blue accent, separate status and severity colours.
- **Light theme only.** System dark mode was optional and would need a second audited
  palette; it is deferred rather than half-done.
- **Mobile table = contained horizontal scroll.** The table keeps real table semantics
  (restyling table cells into blocks can drop them in some browsers). The scroll region is
  focusable and labelled.
- **Drawer uses `inert`** on the page behind it instead of a hand-written focus trap.
- **Header owns the `<h1>`**, and receives focus after each navigation.

## D-009: Demonstration data rules (Proposed)

All Day 2 numbers are static and labelled on screen. Overview totals are derived from the
demo lists by a tested function, never typed in separately. The interface avoids fake
liveness (no "5 minutes ago", no spinners, no notification dots) and avoids controls that
look functional but are not: the only buttons are the working menu open/close buttons.
Visual-change images are drawn wireframes with no diff percentages, and there are no
approve buttons. Data types in `src/data/types.ts` are placeholders that Day 3 replaces.

## D-008 update (Day 3)

The "revisit on Day 3" note is resolved: the dependency-free hash router was kept and
extended with parameterised locations (`#/projects/new`, `#/projects/<id>`, same for
journeys) in `resolveLocation`. Still about 60 lines and unit-tested. React Router remains
unnecessary for one level of detail pages.

## D-009 superseded (Day 3)

The demonstration data, its labels and the derived-totals function were deleted. The
dashboard shows persisted counts only; unbuilt areas say "No runs yet", "No comparisons are
available yet" and "No scans run yet". Mixing demo and real numbers was rejected as
misleading. Data types now live in `shared/types.ts`.

## D-010: Local service and its security boundary (Day 3)

A plain `node:http` service (no framework) bound to `127.0.0.1` only, default port 8787.
Protections: refuse any `Host` that is not loopback (DNS rebinding), refuse any `Origin`
that is not loopback, send no CORS headers (the browser reaches it through Vite's same-origin
`/api` proxy), require `application/json` on writes (415), cap bodies at 256 KB (413),
404 for bad ids, 405 for bad methods. Errors never include stack traces; an unexpected failure returns a generic message. The one deliberate exception is the corrupt-store error, which names the data file so the owner can repair it (acceptable on a loopback-only service). No
endpoint fetches a URL, reads arbitrary files, or runs anything. Node runs the `.ts` files
directly (type stripping), so `engines` is `^22.18.0 || ^24.0.0 || >=26.0.0` and the code
avoids enums and parameter properties (`erasableSyntaxOnly`). Alternative rejected: Express
or Fastify, because five routes do not justify a dependency to audit.
Limit: loopback binding protects against other machines, not against other programs or
users on the same computer. There is no authentication by design (CLAUDE.md).

## D-011: JSON file store (Day 3)

One file, `data/journeyledger.json` (override with `JOURNEYLEDGER_DATA_FILE`), owned by the
service; not `localStorage`, so data does not depend on the browser profile and Day 4's
runner can read it. Every operation is queued so overlapping creates cannot lose records
(verified by a test that fails when the queue is removed). Writes go to a temp file, are
flushed, then renamed over the target; rename is retried on Windows `EPERM/EBUSY/EACCES`.
A missing file is an empty store. A file that is not valid JSON, has the wrong shape, or
contains a journey whose project is missing is reported as a corrupt store and is **never
overwritten**; the owner repairs or moves it. `data/` and `*.tmp` are git-ignored; nothing
reseeds it. Alternatives rejected: SQLite or another database (needs approval, overkill
for this size), one file per record (harder to keep consistent). Limits: single user, last
save wins, whole file rewritten on each save.

## D-012: Data model and step semantics (Day 3)

- `Project { id, name, description?, baseUrl, createdAt, updatedAt }`; `TestJourney { id,
projectId, name, description?, viewport: desktop|mobile, steps[], createdAt, updatedAt }`;
  store has `schemaVersion: 1`. No migration framework until a second version exists.
- Steps are data, a discriminated union with a stable id: `navigate{path}`,
  `click{selector}`, `assert-text{selector, expectedText}`. No script, shell, or regex step.
- `assert-text` means "the element's text contains `expectedText`", exact and case-sensitive.
- Selectors are plain CSS. Engine prefixes (`xpath=`, `text=`, `internal:role=`), leading
  `//` or `..`, and `>>` chaining are rejected so Playwright-specific syntax cannot be
  smuggled in. This screens syntax; it does not prove the CSS is valid.
- Navigate paths start with a single `/`; `//`, backslashes, `://`, whitespace and `.`/`..`
  segments are rejected so a path cannot leave the project's base URL.
- Base URLs: http/https, host `localhost`, `127.0.0.1` or `[::1]`, no credentials, query or
  hash, stored without trailing slash.
- Limits: name 100, description 500, base URL 200, path 500, selector 300, expected text
  500, at most 50 steps; control characters rejected. Unknown properties are dropped.
- Editing preserves `id` and `createdAt` and changes `updatedAt`; step ids survive reorder.
  A journey's `projectId` is immutable (avoids orphan and cross-project surprises).
- The same validators run on write and on read of the file. Consequence: **tightening a
  rule later can make previously saved data unreadable**, so it needs a `schemaVersion` bump
  and a conversion step.
- No delete in Day 3: deleting a project would need a decision about its journeys, runs and
  evidence. Deferred, not forgotten.

## D-013: Runner structure (Day 4)

Three small modules in `server/runner/`, kept separate so each can be tested alone:

- `config.ts`: limits, approved origins and URL checks. Pure functions, no browser.
- `executeRun.ts`: runs ONE journey in a fresh Chromium and records the outcome on a run
  object. It owns the browser and always closes it.
- `runManager.ts`: owns the single active-run slot, saves the run record, calls the
  executor, saves progress and the final result, and recovers unfinished runs at startup.

Browser automation exists only in the Node service; the web app never imports Playwright.
`playwright` (Apache-2.0, 1.66.0) is a regular dependency because the service needs it at
run time. Chromium only, headless. Alternatives rejected: `@playwright/test` (a test
runner with its own config and reporter, more than we need; its `expect(...).toContainText`
also normalises whitespace, which would break the D-012 contract) and a queue or worker
pool (not asked for, and one run at a time is simpler to reason about and clean up).

Run life cycle: validate (journey and project exist, at most `maxSteps` steps, target
approved) → save a `running` record with copies ("snapshots") of the project and journey →
return 202 with the run → launch browser → setup visit of the base URL → steps → close →
save the terminal result. Validation failures at start are rejected with 4xx and create no
record. Failures after the start are recorded **on the run**:

| Situation                                 | Run status  | Step statuses                                     |
| ----------------------------------------- | ----------- | ------------------------------------------------- |
| Every step succeeded                      | passed      | all passed                                        |
| A step failed (assertion, element, HTTP…) | failed      | that step failed, later ones skipped              |
| Chromium would not start                  | error       | all skipped (`browser_launch_failed`)             |
| Base URL unreachable during setup         | error       | all skipped (`setup_failed`)                      |
| Run time limit reached                    | error       | running step failed, rest skipped (`run_timeout`) |
| Unexpected internal problem               | error       | (`internal_error`)                                |
| App stopped mid-run (found at next start) | interrupted | unfinished steps skipped                          |

Setup and launch problems are deliberately **not** blamed on step 1. A run-time-limit
timeout is `error`, not `failed`, because the journey did not get a fair chance to finish.

Stored results are loose-shape-checked on read (not re-validated with the journey rules),
so tightening a rule later cannot make history unreadable. `schemaVersion` is now 2; a
version 1 file is read as "no runs" and upgraded on the next save (no migration framework).
At most 200 runs are kept (oldest finished first dropped). Runtime data stays git-ignored.

## D-014: Timeouts, concurrency and cleanup (Day 4)

Defaults, all overridable by the operator through environment variables (README):
browser launch 15 s, one navigation 10 s, one click or assertion 5 s, whole run 60 s, at
most 20 steps per run. Nothing in a request can change them. Chromium launched well inside the 15 s
default on this machine and whole demo runs took 1 to 5 s, so the defaults did not need
adjusting. Journeys may still be
**saved** with up to 50 steps (Day 3 rule); the runner refuses to start one over its limit
with a clear message. The alternative of lowering the save limit would have made D-012's
read validation reject existing data.

Concurrency: `RunManager.start()` sets its `reserved` flag before its first `await`, so two
simultaneous requests cannot both pass the check; the loser gets 409. The slot is freed
only after the browser is closed and the final result is saved (or the save has failed twice
and been logged). No queue, no parallel runs, no cancel button.

The run time limit works by calling `browser.close()` when the timer fires, which makes every
pending Playwright call reject at once. The test proves the browser is really gone
(`isConnected() === false`) and that the run ended long before a 30 s navigation limit.
Cleanup always runs in a `finally`: clear the timer, close context then browser (each capped
at 10 s), mark late callbacks as ignored, then compute the final status. Cleanup problems are
added to the run's notes instead of being swallowed. A finished run in the store can never be
changed back (`updateRun` refuses anything but `running`), so a late callback cannot turn a
failed run into a passed or running one.

Startup recovery: `reconcile()` marks every stored `running` run `interrupted` with a clear
message. Verified by really killing the process tree during a run.

## D-015: Approved targets and the request guard (Day 4)

Approved origins are an operator-set list (`JOURNEYLEDGER_APPROVED_ORIGINS`, default: the
demo site `http://127.0.0.1:4180`), each a bare loopback http(s) origin with an explicit
port, parsed at startup (a typo stops the service). A run is allowed only when the
project's base URL origin, compared with the URL parser, equals an approved origin. The Day 3
rule "base URL must be loopback" still applies when saving; "approved" is the stricter rule
for running. Navigate paths are resolved with `new URL(path, base)` and the result must keep
the same origin (a second check behind Day 3's path rules).

The request guard, and why it is built this way: a first version used
`route.continue()` on allowed requests. A test showed Chromium then follows redirects
internally **without** routing the target, so the other local server was contacted. The
runner now fulfils every request itself: it fetches from Node with redirects off, walks the
redirect chain one hop at a time checking each `Location`, aborts anything off-origin
**before** the browser follows it, and only then hands the response to the browser. The
redirect test asserts the other server received zero requests.

Also: service workers blocked, downloads off, dialogs dismissed, a new tab or window is an
unsupported event that fails the step, a main-frame navigation to another origin fails the
step, blocked sub-requests are listed in the run's notes, non-GET requests that redirect
are refused, fresh context per run.

What this is not: a sandbox. WebSockets and other non-HTTP traffic are not covered, the whole
response is buffered (no streaming), and it cannot defend against browser vulnerabilities.
It protects against mistakes and accidental off-origin traffic from pages you run yourself.
Do not use it on hostile sites. Not built, deliberately: a proxy, firewall, container
isolation or crawler.

## D-012 addendum: assertion semantics at run time (Day 4)

"Assert text" passes when the element's raw `textContent` **contains** `expectedText`:
literal, case-sensitive, no regular expression, no whitespace normalisation (tested:
lower-case text and `Task.*` both fail against "Task complete"). The element is re-read
every 100 ms until the text appears or the 5 s limit passes, so a delayed message is waited
for. `textContent` includes text that is visually hidden; it was chosen over `innerText`
because its result does not depend on CSS. Selectors that match several elements fail
("matches more than one element") rather than silently using the first. Selectors are
Playwright locators, so a CSS selector may use Playwright's CSS extensions (for example
`:has-text()`); engine prefixes such as `xpath=` are still rejected at save time.

## D-016: Screenshot capture policy (Day 5)

What and when: one PNG of the **visible viewport** (not the full page) after each step that
succeeded, plus one best-effort PNG after a step that failed, taken before cleanup. Skipped
steps get nothing and a failed last step gets one image (the failure image replaces the
after-step image; it is never captured twice). One viewport per run: desktop and mobile
evidence come from two separate runs, with no automatic matrix and no parallel runs.

Same scene, not a recreated one: capture uses the existing page in the existing context. It
never reloads the page, repeats the failed action or waits for a failed assertion to become
true, because any of those would no longer be the original failure.

Profile (`SCREENSHOT_PROFILE` in `shared/types.ts`, checked against the installed Playwright
1.66 typings): `type: png`, `fullPage: false`, `scale: css` (one image pixel per CSS pixel, so
image size equals the viewport size and does not depend on a display's scale), `caret: hide`
(the Playwright default; a blinking caret would randomly appear in some images and not
others), `animations: allow` (Playwright's default; we do not fast-forward or cancel page
animations, nor hide elements or edit content). The profile and the values actually seen
(locale, time zone, colour scheme and device scale factor read from the page itself) are
saved with each run. Rejected: `animations: disabled` (it would change what the page does
while we collect evidence; revisit with Day 6 comparisons), masks, full-page capture, JPEG.

No extra waiting: a capture happens as soon as the step's own completion condition is met
(navigation `load`, click actionability, assertion found or failed). No sleeps and no
`networkidle`. The demo site is deterministic (local assets, a 600 ms status change), which is
why images of the same step are byte-identical between runs on this machine. That is observed
here, not promised: other machines, browser versions and font sets may differ.

Time and cleanup: each capture uses Playwright's own `timeout` (3 s, never more than the
run's remaining budget minus 150 ms), so the operation really stops; no `Promise.race` is used
to abandon a screenshot that keeps running. Capture is skipped, with the reason recorded, if
the run timer has fired, under 300 ms remain, or the page or browser is closed. The run
orchestrator still alone closes the context and browser in its `finally`; capture never
closes anything, and capture finishes before cleanup starts, so they cannot race.

Result and evidence are separate: a capture never throws into the step logic. A passed step
stays passed if its picture fails, and a failed step keeps its assertion or navigation error
if its failure picture also fails (tested with a store whose writes always fail). A hard run
timeout follows the unchanged D-014 rules and the cut-off step gets no picture. Completeness
is derived, not stored (`summariseEvidence`): `complete` when every executed step has an
image, `incomplete` otherwise, `none` for runs with no evidence record. The UI shows it
beside the result, e.g. "Passed · screenshots incomplete (2 of 3)".

## D-017: Artifact storage, retrieval and environment record (Day 5)

Files on disk, metadata in JSON: `<data folder>/artifacts/<run id>/<artifact id>.png`, next to
the data file (so tests and a custom `JOURNEYLEDGER_DATA_FILE` stay isolated and one `data/`
folder holds everything). Never Base64 in the JSON (it would bloat every read and write of
the single store file). `data/` is already git-ignored.

Ids: artifact ids are random UUIDs made by the server. Ids and run ids must match
`[A-Za-z0-9_-]{1,64}`, so `..`, slashes, dots, backslashes and drive letters cannot occur, and
the resolved path is also checked to still lie inside the artifact root. User-entered names
and URLs never reach a path. A write goes to a temporary name, is flushed, and is renamed into
place; the JSON record is added only after that, so a half-written file is never published as
a completed artifact. The record keeps the real pixel size read from the PNG header (not an
assumption from the viewport), byte size, page address, capture time and duration.

Retrieval: `GET /api/artifacts/:id` finds the record in the store, builds the path from its
stored run id and artifact id, and returns `image/png` with `nosniff`, a restrictive CSP and
`Cache-Control: no-store`. Not cached on purpose: an early version used a one-hour cache and
the real browser kept showing a deleted image; with `no-store` a deleted file shows "The image
file is missing". `?download=1` only switches `Content-Disposition` to `attachment`; the file
name is built from ids and position. Errors never include a path.

Schema: still version 2. `evidence` is an optional field on a run, so Day 4 runs load unchanged
and show "Screenshots were not captured for this run". A malformed `evidence` is reported as a
damaged file (and never overwritten), the same as other shape problems (D-013).

Environment per run (`CaptureEnvironment`): viewport, device scale factor, browser name and
version (`browser.version()`), Playwright version, OS (`os.type/release/arch`), locale, time
zone and colour scheme (read from the page by fixed code with no user input), settings. The
**JourneyLedger revision** is `git rev-parse --short HEAD` of this checkout, read once at
startup with a fixed command (no user input) and left out if unavailable. The **tested
application's revision is always `unknown`**: nothing reliable provides it, and JourneyLedger's
commit does not identify the site tested; the UI says so. Optional fields show "Not recorded"
rather than a guess.

Retention: the store keeps the newest 200 runs (D-013). When a run is dropped its image folder
is deleted too (only direct children of the artifact root with safe names, and only using ids
of a store that was just read successfully). There is no other size limit yet.

Viewer: reuses existing components; images are plain `<img>` with their real width and height
declared (aspect ratio kept, thumbnail capped in height), a link that opens the original in a
new tab, and a download link. No viewer library. A missing file shows a message, a failed or
skipped capture shows its reason, and the page always says screenshots are not a comparison.

## D-018: Comparison libraries (Day 6)

**Decision.** `pixelmatch` 8.0.0 (ISC) to count differing pixels and draw the difference
image, `pngjs` 7.0.0 (MIT) to decode and encode PNG, dev-only `@types/pngjs`. Versions are
pinned by the lockfile and recorded with every result (`effectiveSettings()`).

**Why.** Small, widely used, permissive licences, no native build step, Node-compatible,
`npm audit` clean; pixelmatch works on raw RGBA buffers, so JourneyLedger controls every
decision around it. Playwright's own `toHaveScreenshot` was not used: it is tied to the test
runner and snapshot files, while approval, versions and history here are application data.
Nothing was copied from another project.

**Rejected.** Writing a pixel comparer (more code to get wrong than a tiny, well-known
library); full-image diff services (cloud, paid, out of scope).

## D-019: Matching scope and the execution fingerprint (Day 6)

**Decision.** A baseline applies to project + journey + step + viewport + a fingerprint.
The fingerprint is a SHA-256 of the canonical JSON of: the format version (`fp1`), the
project's normalised address, the viewport, and the ordered steps with their type and inputs.
It is computed from the **saved run snapshot**. Excluded: run, artifact and step ids, names,
descriptions, timestamps, image contents, and the tested application's revision (unknown, and
the very thing a comparison is meant to detect).

**Why.** Conservative on purpose: any change to what the browser is told to do means an earlier
step may reach a different state, so a different picture is not a regression. Even an
unchanged step 1 of an edited journey is "Unreviewed". A false "needs review" costs one click;
a false "matched" hides a regression. A rename or description edit changes nothing the browser
does, so it does not invalidate baselines. A baseline is never borrowed from another viewport,
browser, capture profile or definition; when compatibility data is missing the result is
"Not comparable" with the reason.

**Capture conditions** compared at comparison time (from what the run recorded, not requested):
viewport size, device scale factor, format / scope / scale / caret / animations, browser and
major version, OS family and architecture, locale, time zone, colour scheme. Minor browser
build and OS release differences are allowed and noted. If anything is unrecorded the baseline
cannot be approved and comparison is refused.

## D-020: Versions, approval and conflicts (Day 6)

**Decision.** Approval is only the explicit action. The service re-checks eligibility (passed
run and step, the step's successful after-step screenshot belonging to that run and step,
valid PNG of the viewport size, recorded capture context) and copies the PNG into
`artifacts/baselines/` with a SHA-256, so a baseline outlives run clean-up and tampering is
detected. Versions are append-only records; the active version is a separate map
(`activeBaselines`: scope key to version id) so history is never edited. A replacement states
the version the person saw (`expectedActiveVersionId`); a mismatch is a 409 and nothing is
written. The copy is removed if the record could not be saved. There is no reviewer identity:
JourneyLedger has no accounts, so it records approval time and an optional note and does not
pretend to know who approved.

**Retention.** No deletion or retention workflow: baseline and difference images are never
removed; runs used as a comparison's current image are exempt from the 200-run cap. Storage
only grows; revisit on Day 9.

## D-021: Comparison policy and states (Day 6)

**Decision.** Initial policy: pixelmatch threshold 0.1 (per-pixel colour sensitivity),
anti-aliasing ignored, **0 differing pixels allowed** (a separate setting). Differing pixels,
total = width × height, percent = differing / total × 100. Matched means "within the
configured tolerance", never "identical". Images are never resized, cropped or padded;
a size difference is `incompatible`. Comparison reads existing files only (no browser, no new
capture, no image or approval changes), runs one request at a time in the service process, and
refuses images over 10 MB or 8 megapixels before decoding. A diff that could not be saved is an
`error`, never a success. Records are immutable and each comparison pins the exact baseline
version before processing; a repeat comparison is a new record.

**States.** unreviewed, matched, changed, incompatible, error, not-compared. Unreviewed and
missing are never a pass; the baseline's own source screenshot is not compared with itself; a
run is "matched" only if every eligible screenshot matched. The functional status is never
altered. A change means "a visual change was detected", not a defect.

**Not done (on purpose).** Sliders, auto-tolerance, ignore regions, masks, disabling
animations or retaking screenshots to hide noise (Day 5 capture is unchanged).

## D-022: Demo fixture theme (Day 6)

**Decision.** The demo site has a `default` look (HTML byte-for-byte the Day 5 page, asserted in
a test) and a `changed` look that only recolours the button and heading, so selectors and text
(and therefore the functional result) are unchanged. It is held in memory, starts from
`JOURNEYLEDGER_DEMO_THEME`, and is switched by `POST /__fixture/theme` (JSON only, loopback
Host, 1 KB body) via `npm run demo:theme`. It restores to `default` on restart.

**Why.** Shows a deliberate visual change without editing code, using the same real-browser
path as any other run.

## D-023: Accessibility engine and how it is integrated (Day 7)

**Decision.** Use `axe-core` 4.14.1 (MPL-2.0, used unmodified as a dependency; `npm view`
checked 2026-12-14, `npm audit` clean) and call it **directly**: the package's own script
(`axe.source`, loaded from `node_modules`, never from a CDN) is evaluated in the page the
journey already reached, then `axe.run(document, options)` is called there.

**Why not `@axe-core/playwright` (4.14.1, also available).** It is the normal choice, but its
`analyze()` opens an auxiliary blank page in the browser context. The runner's popup guard
(D-015) correctly treats any new page as an unsupported popup and fails the run. Disabling or
loosening that guard for the scanner was rejected: the guard is a safety property and an
exception for "our own" page is exactly what a hostile page could imitate. Direct integration
opens nothing, so the popup guard and the approved-origin guard are unchanged. It also avoids a
second dependency and any deprecated "legacy mode".

**Costs and limits.** The engine runs in the page's own JavaScript world (Playwright offers no
separate world for `evaluate`), so a hostile page could tamper with a global called `axe`; the
runner is for pages the operator runs locally (D-015). We do not get the wrapper's convenience
features (iframe orchestration across frames), which is fine because iframe contents are out of
scope for Day 7. Page CSP is not a problem: Playwright's `evaluate` goes through the debugging
protocol, not a `<script>` tag.

## D-024: One scan, at one checkpoint, with a hard stop (Day 7)

**Checkpoint.** One scan per enabled run, after **every step passed** and after the last step's
screenshot attempt, inside the existing context, before it is closed. The result is tied to the
final step id/position, the actual page URL, the viewport, start and finish times, scope and
engine version. A run whose steps did not all pass records the scan as `skipped` with the reason;
screenshot failure alone does not prevent a scan. The final screenshot is linked as nearby context
by id; its own capture time stays on its record, and the UI says it is not the same instant.

**Scope.** The main document only: `iframes: false` is passed to the engine, nothing is excluded,
no rule is disabled (we do not "clean" results).

**Deadline.** Budget = min(configured 10 s, what is left of the run limit − 1.5 s clean-up
reserve); under 1 s means `skipped`. It never extends `runMs`. At the end of the budget the PAGE
is closed (`page.close`), which rejects the pending `evaluate` and ends the browser's work, rather
than merely abandoning the promise; status `timeout`. The orchestrator then closes the context and
browser, saves the record and only then frees the run slot, as before.

**Independence.** The scan only writes `run.accessibility`. It cannot touch step results or
`run.status`: a journey can be `passed` while the scan is `skipped`, `timeout`, `error` or has
violations. A failed, skipped, timed-out or interrupted scan has **no `results` at all** (the
store refuses a file that says otherwise), so it can never read as "zero violations".

**Recovery.** The run stays `running` on disk until the scan is finished; if the process dies, the
existing startup recovery marks the run interrupted and now also an unfinished scan `interrupted`.

## D-025: Rule profile and the meaning of results (Day 7)

**Profile** (central, `ACCESSIBILITY_PROFILE`, copied into each scan): axe tags `wcag2a`,
`wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`. Support is checked against the installed engine
(each tag must select at least one rule; 62, 3, 1, 3 and 1 rules in 4.14.1) and any unsupported
tag would be recorded in `unsupportedTags`, not silently claimed. axe has no `wcag22a` tag in the
requested list; WCAG 2.2 level A rules, best-practice rules and experimental rules are not
selected. This is a documented automated subset, not a complete WCAG audit.

**Categories are never merged.** violations → Violations; **incomplete → Needs review** (the engine
could not decide: a human must); passes and inapplicable → rule summaries only. Needs-review is a
result; a timeout or interruption is a scan state. Impact keeps `null` ("Not specified"); an
unknown value is stored as `null`, never guessed. Targets keep their nesting (shadow-DOM paths are
arrays), and snippets are stored and rendered as text. Counts are given as rules, node entries
and distinct targets, with a note that one element can appear under several rules. Per-rule node
entries are capped at 100 (the engine's real count and the number omitted are kept); html 1000,
explanations 2000 characters.

**Wording.** "No automated violations detected in this scanned state." Never "100% accessible",
"certified", a score, or a claim about the whole site.

**Links.** A rule's help URL becomes a link only if it is https on `dequeuniversity.com`
(`safeGuidanceUrl`), no credentials or port; otherwise the UI says no safe link exists.

## D-026: Persistence, the run option and the demo fixture (Day 7)

**Additive model, no schema bump.** `TestRun.accessibility?` is an optional record created with
the run (status `pending`, profile, engine version, viewport) so the configuration is saved in the
snapshot before anything runs and never changes afterwards. Runs without it (all older runs)
are "not scanned" and still load; the store checks the record's shape lightly, like other run
fields. It is saved through the existing serialised store writes. Enabling a scan does not touch
the journey definition, the screenshot settings or the visual fingerprint (D-019), so it does not
invalidate a baseline.

**Option.** `POST /api/runs` accepts `accessibility` as a real boolean only (default false).
The UI has an unticked checkbox per run, and a "new run with scan" button on unscanned runs;
nothing edits an old run. Profile, scope and budget are server configuration.

**Demo fixture.** `/a11y` on the demo site has the same `data-testid`s and behaviour as `/` plus
two deliberate, synthetic problems (unlabelled input → `label`; nameless button → `button-name`),
switched by loopback-only `POST /__fixture/a11y`, `npm run demo:a11y -- fixed|broken` or
`JOURNEYLEDGER_DEMO_A11Y`. The main page `/` is untouched, so Day 5 and Day 6 pixels and baselines
are unaffected.

**Not done on purpose:** reports, suppression, assignment, automatic fixes, AI diagnosis, per-step
or multi-page scans, crawling, iframe scanning, rule selection UI.

## D-027: Reports are a frozen model rendered twice (Day 8)

**Decision.** One pure function (`buildReport`) turns a single consistent snapshot of the store
plus the image bytes that were read into a typed `ReportModel`. Both renderers only print that
model, and the wording and counts both print come from one shared module (`labels.ts`), so HTML
and Markdown cannot disagree. Nothing is "looked up" during rendering: the selected comparisons,
the exact baseline versions recorded inside them, the screenshot records and the scan are copied
in once. The model is saved as `model.json` and is what a later preview shows.

**Why.** The alternatives were rendering from live data each time (a later baseline approval or
journey edit would silently change an old report) or generating HTML and deriving Markdown from it
(two sources of numbers). The frozen model is a little more storage for a record that cannot drift.

**Default selection.** Latest finished comparison per screenshot at the moment generation begins,
any outcome; an explicit `comparisonIds` list overrides it. A comparison or scan that belongs to a
different run is a **validation/invalid-evidence error** (HTTP 400/422); a valid reference whose
image file is missing is an **evidence gap** (the report is still written and marked incomplete).
Those are different failures with different handling on purpose.

## D-028: The export is a ZIP; an `index.html` alone is not self-contained (Day 8)

**Decision.** The package is `index.html`, `report.md`, `manifest.json` and `assets/*.png`
(`fflate` 0.8.4, MIT, no runtime dependencies listed by `npm view`, pure JS, chosen over `jszip`,
whose licence is "MIT OR GPL-3.0-or-later" per `npm view`; `npm audit` stays at 0 vulnerabilities). Images are separate files with generated names
(`img-NNN-<first 8 hex of sha-256>.png`), stored once per distinct content and mapped back to every
reference in the manifest. The HTML has no script, no remote resource and a restrictive CSP meta
tag; images use relative paths. Inlining the PNGs as data URIs was rejected: it would triple the
HTML size and make `report.md` impossible to keep consistent.

**Storage and publication.** Built in `reports/.tmp-<id>-<rand>/`, verified (the ZIP is read back
and its entries compared), renamed into `reports/<id>/`, and only then is the record added to the
store through the existing serialised writer. A failed write removes the temporary folder; a
crash leaves a `.tmp-*` or unrecorded folder that the next start deletes. A record therefore never
points at a half-made export. Both the ZIP and the unpacked files are kept so the preview can be
served without unzipping; the cost is about twice the disk space of one report.

**Limits.** 200 images, 150 MB of images, 200 reports. Over a limit the request is refused (413 or
409); evidence is never silently dropped to fit.

**Preview.** The same stored `index.html` is shown in an iframe with `sandbox="allow-same-origin"`
(no script, form or popup permission). `allow-same-origin` is only there so the report's own images
can load from the service; the response also carries `default-src 'none'` so no script could run
even without the sandbox. A fully opaque sandbox (`sandbox=""`) was tried first and the images
and frame were blocked in the embedded browser used for verification, so it was not used.

## D-029: Provenance is labelled, never inferred (Day 8)

Three revisions are kept apart: JourneyLedger's revision **recorded when the run executed**
(`run.evidence.environment.journeyLedgerRevision`, absent on older runs), the tested application's
revision (always unknown today), and the report generator's revision at export time (explicitly
described as not proof of what ran the journey). The repository HEAD is never used as a stand-in.
`journeyLedgerDirtyAtRun` and `repositoryUrl` exist in the model as `null`, shown as "Not
recorded", because no earlier day recorded them; commit links are therefore never produced. All
times print in UTC with the zone spelled out. Adding the dirty flag to runs would be a future
change to the runner, not something a report can reconstruct.

## D-030: Safe rendering rules for stored text (Day 8)

HTML: every stored string passes `escapeHtml` where it is printed; control characters are
replaced; no stored value reaches an attribute other than `alt` text, `title`, `href` or `src`;
`href` is only a validated `https://` URL (`safeHttpsUrl`, no credentials) and `src` only a
generated `assets/img-NNN-xxxxxxxx.png` path (`isPackageAssetPath`). Markdown: text is escaped for
its context (backslash-escape of markup characters, `<`/`&` as entities, newlines to spaces in
inline and table text; code spans and fenced blocks use a fence one longer than the longest
backtick run inside). Snippets inside code blocks stay literal, which is how Markdown shows them.
Known gap: Markdown viewers differ, and some auto-link plain `http(s)` text; `javascript:` and
`data:` are never auto-linked.

## D-031: Day 9 fixes stay small; blocking work was measured, not moved (Day 9)

**Decision.** Reliability fixes are local changes: a longer retry window for saving a finished run
(6 attempts over about 8 s, slot released afterwards, startup recovery as the backstop), `overflow-wrap:
anywhere` globally for user-supplied text, scroll boxes for exported tables, focus management in the
baseline review. Image comparison, PNG decoding and ZIP creation stay synchronous: the worst
permitted input (8 megapixels) was measured at about 2.5 s, but the runner only produces about 1
megapixel images, so the realistic cost is a fraction of a second. Moving them to workers would add
a concurrency model for a risk that was not reproduced with real input. Revisit if image sizes grow.
A timer is never presented as proof that work stopped: the run time limit closes the browser, which
is what actually stops the page work.

## D-032: Release 0.1.0 is a draft prerelease; no CI, no publication (Day 10)

**Decision.** Version 0.1.0 (first tagged version, no conflicting history). It is published only as a
GitHub **draft prerelease** targeting the verified commit, so nothing becomes public until the owner
clicks Publish. The package stays `private: true`. No CI workflow is added today: it would be new
infrastructure, and a workflow that has never been run on a second operating system would be an
unverified claim. The licence stays MIT as in `LICENSE`, but D-006 remains "Proposed" until the owner
confirms it. Screenshots in the repository are curated synthetic captures with a provenance note;
runtime data and reports stay git-ignored.

## D-033: Day 11 fixes follow observed problems only; the dev server must not watch runtime data (Day 11)

**Decision.** Three small usability changes (runnable-address guidance in the project form, a reason for the
unavailable compare button, section jump buttons) because each was observed in an internal walkthrough. No
onboarding framework or tour. The internal walkthrough is not user evidence: it was done by the AI that built
the product, so usability stays unvalidated until a real session (see `docs/USER_TESTING.md`). Separately, Vite
now ignores `data/`: on Windows a watched folder cannot be renamed, which broke atomic publication of reports.
The real fix for the class of problem (export should not depend on the folder being unwatched) is in the backlog.

## D-034: One small CI workflow on Linux, with a real-process smoke test (Day 12)

**Decision.** One workflow (`.github/workflows/ci.yml`, check name **CI / Checks**) runs on push to `main`, on pull
requests and by hand: `npm ci`, Chromium via the installed Playwright, type check, lint, format check, the
existing Vitest suite (which already drives real Chromium), the build, and `npm run smoke`. Read-only token, no
secrets, plain `pull_request` (no privileged trigger), action references pinned to full commit SHAs, one
Ubuntu 24.04 image and Node 24 (inside `engines`). Diagnostics (`junit.xml`, smoke logs and its screenshot) are
uploaded only on failure, for 7 days. **Why a new smoke script:** the suite starts the application in-process;
nothing exercised the real entry points (`server/main.ts`, `server/demo/main.ts`, environment variables, approved
origin) as separate processes. **Not chosen:** a matrix of operating systems and Node versions (scope), a
browser-binary cache (little saving for the added cache surface), `playwright test` or a second test framework
(the existing tools suffice), retries (they would hide instability). Supersedes the "no CI" part of D-032.
Remote verification is recorded in `docs/VALIDATION.md`.

## D-035: The CLI is a thin client of the local API, with a strict exit-code contract (Day 13)

**Decision.** `cli/` (run with `npm run --silent cli -- ...`) only calls the existing HTTP API; it imports shared
pure types and helpers, never the server, store or runner, and starts no service. Exit codes: 0 confirmed pass
(or a successful query), 1 confirmed non-pass, 2 invalid use / refused start / failed read, 3 acceptance or
completion unconfirmed, 130 interrupted. **Why:** the service already owns browsers, the single run slot,
persistence and origin approval; duplicating any of that would create a second source of truth. **Uncertainty is
explicit:** the start request is sent once and never repeated; a lost answer is exit 3 with no guessed run id
(the history is not searched); only reads are retried (5 in a row, inside the wait deadline); Ctrl+C stops the
CLI's waiting only and says so, because the service has no cancellation and the CLI must not rewrite a record.
**Defaults:** wait = the service's `runMs` plus 30 s, read from `/api/runner`; no scan, comparison or report is
requested. **Validation:** every response is checked at run time and a wrong shape is never a result; the API
address must be a bare loopback origin, redirects are refused. **Not chosen:** a server-side "wait" endpoint, a
cancel endpoint, a run-history command, selecting by name, and a CLI library (Node's `util.parseArgs` is enough).
`summariseEvidence` in `shared/types.ts` now takes the minimal structure it reads, so the CLI can reuse it.

## D-036: Portable journey files are definition-only, validated strictly, and imported only by explicit apply (Day 14)

**Decision.** A journey can be exported to a one-journey JSON file (`format` + integer `formatVersion` 1, kept apart from
the store schema version, the CLI `schemaVersion` and the package version) and imported into an explicitly chosen
existing project. Details: `docs/JOURNEY_FILE.md`. **Definition only:** name, description, viewport and ordered steps;
never ids, timestamps, project address, runs, screenshots, baselines or scan data, so a copy never reconnects to history
and its first run produces new evidence. **Strict, not tolerant:** unknown fields, unknown actions and text that would
need trimming are rejected (the editor trims, so an exported file never needs it; a hand-edited one is refused rather than
silently changed). The file validator calls the same `validateJourneyInput` the editor uses, so the two cannot disagree.
**Where the work happens:** the service owns validation and persistence (`GET /api/journeys/:id/export`,
`POST /api/journey-imports/preview` and `/apply`); the CLI also checks locally for fast, offline errors but is never
trusted. The service receives document content, not a path. **Preview reads only; apply** calls the store's existing
serialized, atomic `createJourney` with a project check that runs inside the lock, so a failed save or a project
that changed leaves the data file byte-identical. **Destination origin:** paths are resolved with the URL parser against
the destination's current base URL and must stay on its origin; whether that origin is approved for running is reported
as a warning, because journeys for unapproved projects could already be saved, and an import must not widen the allowlist.
**Names:** the store has no unique-name rule, so an import keeps the name, never renames or merges, and the preview lists
same-named journeys. **Uncertainty:** `--apply` is sent once; a lost answer is exit 3 with no id guessed and no history
search. **Not chosen:** import by file path on the server, bulk import, overwrite/update by name or id, export of runs or
evidence, a signature or checksum (nothing here defends against a malicious file beyond validation; the file is data).

## D-037: One runnable CI example that only uses the public CLI and API (Day 15)

**Decision.** `npm run example:ci` (`examples/ci-import-run/run.mjs`, guide `docs/EXAMPLE_CI.md`) is a plain Node script that
starts the real entry points, creates a project over HTTP, then calls the real CLI (preview, apply, run). It imports no server
code and never edits the data file. **Result model** mirrors the CLI: 0 passed, 1 confirmed functional failure, 2 setup or
verification error, 3 unconfirmed, 130 interrupted; a non-zero code is never reclassified as an "expected failure". Anything
untrustworthy from a mutating stage (empty or malformed output, unsupported `schemaVersion`, exit code that contradicts the
envelope, timeout, signal) is _unconfirmed_, not an error and not a journey failure; the same fault in the read-only preview is
an error. IDs come only from confirmed receipts and are re-read from the service (journey belongs to the project; run agrees
with the CLI). **Ownership:** a service counts as ready only after its own child printed its start line, so a different program
on the port makes the child exit ("already in use") and the example fails instead of attaching; only handles it spawned are
stopped; only its own `jl-example-*` temp folder and a marker-proven output folder are deleted. **Evidence report** is
supplementary (documented; its failure is shown but does not change the result). **CI:** one extra step after the smoke test, its
exit status is the step's status, diagnostics are uploaded with `if: always()` for 7 days. **Not chosen:** a project CLI, retries,
an auto-selected "latest" record, a config file for adapting the example (a documented small edit of `run.mjs` instead).

## D-038: Run comparison reads the existing run record, and states only what the records support (Day 16)

**Decision.** `#/runs/compare?a=&b=` is a read-only page built on `GET /api/runs` and `GET /api/runs/:id` (no new endpoint: a saved run already carries its project and journey snapshots, step results with stable ids, screenshot records and scan record). The pure model is `shared/runComparison.ts`. **Eligibility** is checked on the loaded records (same project and journey, distinct, terminal), not only in the picker, so a hand-edited link gets an explanation instead of a different run. **Steps** are aligned by step id after rejecting duplicate or empty ids, and a shared id is compared by action so a changed assertion is visible; "only in one run" and "skipped" are different outcomes. **Context** uses a three-state agreement (same, different, unknown): a value missing from both runs is unknown. **Accessibility** counts are subtracted only for completed scans with the same engine, profile, scope, viewport, checkpoint step and executable definition; entry counts only when nothing was omitted. **Not chosen:** pixel differences between Run A and B (the existing percentages belong to baseline pairs), cross-journey or imported-copy comparison, performance verdicts, "fixed/new" wording, aborting requests (stale answers are discarded by key instead). **Test pool:** the suite now runs with `maxWorkers: 4`: with one worker per core, two different real-Chromium tests failed intermittently (a CLI interrupt test and a baseline end-to-end test, both on time limits) in 2 of 3 full runs of the 465-test suite; after the change 3 of 3 full runs passed (about 62 s).

## D-039: A comparison report is a separate kind of report on the same machinery (Day 17)

**Decision.** `POST /api/reports/comparison { runA, runB }` reads both runs from ONE store snapshot, applies the Day 16 `pairProblem` and `compareRuns` (so page and report interpret identically) and builds one frozen `ComparisonReportModel`. A neutral document (headings, tables, images) is built once and printed by the HTML and Markdown renderers, so they and the manifest agree. Same lifecycle as single-run reports: new report id, staging folder, ZIP verified by reading it back, rename into place, record published last. **Record:** `kind: 'comparison'` and `runIds` [A, B]; `summary` became optional (single-run only); `runId`, `runStatus`, `runStartedAt` repeat Run A only so older readers parse the record, and the UI uses `kind`. The schema version of single-run reports is unchanged. **Assets** are namespaced by role (`a-NNN`, `b-NNN`) and not de-duplicated across runs, so each image maps to exactly one run, step and artifact. **Integrity vs gap:** a reference to another run's artifact (or one artifact in both runs) is a 422 and nothing is published; a valid reference whose file is missing is an evidence gap. **Limits** apply to both runs together. **UI:** the pair is captured at press time and the outcome is labelled with it; a lost acknowledgement is "unconfirmed" and never retried. **Not chosen:** exporting baseline comparisons or pixel differences, client-supplied conclusions, cross-run image de-duplication, a separate asynchronous job (generation is synchronous like single-run reports, so there is no polling state).

## D-040: Candidate 0.2.0, one workflow script, no format bumps (Day 18)

**Decision.** The version history has one tagged version (0.1.0, a draft at `81ba93e`). Days 12 to 17 added features without breaking any interface, so the next candidate is **0.2.0** (minor, pre-1.0), published as a **separate** draft `v0.2.0`; the 0.1.0 draft and its target are left alone. The data file stays at 3, the portable file at 1, the CLI envelope at 1 and both report kinds at schema 1: new optional record fields did not change what older files mean. The one real incompatibility (a 0.1.x build cannot read a data file that holds a comparison report) is documented, not versioned away. **Verification:** one script (`scripts/workflow.mjs`, `npm run workflow:check`) drives the real CLI, API and dashboard once through the whole workflow and is a CI step, instead of a new orchestration layer; focused regression tests cover what it does not (store compatibility). **Not chosen:** a version number because it is Day 18, bumping format versions with the application version, a second pipeline.

## D-041: Cold, offline, folder-based backup; restore to a new folder only (Day 19)

**Decision.** The application has no lock or writer coordination (the store serialises writes inside one process; screenshots and reports are written by the same process), so the first recovery tool is a **cold** backup that requires a stopped service, and says so. It is an offline script (`server/backup/`), not an API command, so it works when the service is down. It copies only the application's own layout into an ordinary folder with a manifest (checksums, sizes, versions, a completion state written last), verifies the copies, and restores only into a new folder through a staging folder. No archive, compression, encryption, overwrite, merge, schedule or dashboard. Backup format (1), data schema (3) and application version (0.2.0) stay separate. **Why not the API or live backup:** it would need the service running and could copy a half-written state. **Limit:** not protection against losing the disk the backup is on.

## D-042 (superseded by D-043): 3D as decoration, depth everywhere, one WebGL scene (Day 20)

**Decision.** The request was a 3D scene on every page. A WebGL scene per page would cost speed and battery, add motion for people who cannot use it and add a third-party code path on every screen of a test tool, for no added information. So: **depth through CSS on every page** (shadows, highlights, hover lift on summary cards only, no transforms on cards holding forms) and **one three.js scene** on the Overview page, loaded lazily (a separate 534 kB chunk; the main bundle is unchanged), `aria-hidden`, one still frame under reduced motion, paused when hidden or off screen, absent on narrow screens and without WebGL. No text colour pair was changed. **Video:** a real screen recording of the real app (free, honest) rather than an AI-generated clip (72 credits, 4 available, and not a record of the product). The video file is not committed (7.5 MB).

## D-043: Welcome page as a route, CSS 3D instead of WebGL, tokens for the whole app (Day 21)

**Decision.** The root route stays the dashboard (existing links and tests depend on it); the redesign adds a separate full-width **`#/welcome`** page outside the app shell. The 3D product scene is **CSS 3D** with ordinary HTML cards: it needs no library, keeps real crisp text, is easy to make static, and removes the three.js dependency added on Day 20. A WebGL scene would not have added information. Theme values live as tokens in `src/index.css` (`--color-*`, `--radius-*`, `--shadow-*`); brand blue, pink and coral are decorative only because they fail text contrast, the existing darker blue stays the text accent. Decorative motion exists only on the welcome page and has a visible pause button. The demo video is a real recording of the real app (isolated synthetic data), VP9 WebM because the only encoder available without adding a dependency is the one Playwright already installs; MP4 is not provided. Links to the repository point at a private repository, so they work only for its owner.

## D-044: Dashboard hierarchy, separate state columns, Piper narration (Day 22)

**Decision.** The Overview answers three questions in order: where am I and what can I do (a local-workspace line, **New journey**, a link to the demo), how big is the workspace (four cards that each state their scope; the accessibility card is the latest completed scan's rule count only, never a score or a total), and what happened (a run list). Journey result, accessibility-scan state and screenshot completeness are separate columns/lines and are never merged into one status. "Needs attention" lists categories with their own units and does not add them. **Review screenshots** is a link to an existing run page; baselines are still approved only by the explicit button there. The long capabilities paragraph moved into an expandable block that also states the limits. The welcome page keeps CSS 3D (D-043): the scene is a picture of the workflow, and a canvas would add a dependency for no extra information. Narration uses Piper (free, runs locally, downloaded into the git-ignored `.cache/piper`) because the built-in Windows voice sounded robotic; the Windows voice stays as a fallback. Piper's `en_US-amy-medium` voice crashed on one line and was not used.

## D-045: One list pattern, neutral scan completion, Settings out of the nav (Day 23)

**Decision.** Overview and Runs share one `RunList`; the journey result, scan state and scan findings stay in separate cells. "Scan completed" is neutral (it says the scan ran, not that the page is clean). Visual Changes thumbnails come from artifact ids the server already stores (`shots`), never from recomputation. A project filter is a hash query on the journeys route only. Settings is hidden from the sidebar because nothing is configurable; the route stays so old links work.

**Why.** The same facts were laid out differently on each page, and a green "completed" badge could be misread as a pass. **Not changed:** approved origins, target validation, baseline approval, report generation.

## Proposed architecture (for Days 2 to 8)

```
Browser (React dashboard, 127.0.0.1:5173)
        |  JSON over HTTP, loopback only
Local Node service (Day 4+)   -- validates config, allowlists localhost targets
        |  Playwright (Chromium), fixed step vocabulary
Local JSON store              -- journeys/ (committed), .journeyledger/ (ignored)
        |
Reports (HTML + Markdown)     -- stamped with `git rev-parse HEAD` when available
```

Data model (finalised Day 3, see D-012): `Project { name, baseUrl }`,
`Journey { id, name, steps[] }`, `Run { id, commit?, results[] }`,
`Baseline { journeyId, viewport, approvedAt, file }`.

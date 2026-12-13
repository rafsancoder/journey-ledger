# JourneyLedger

A local-first visual QA and user-journey evidence tool for small development teams.

> **Status: Day 4 of 10 — saved journeys can be run in Chromium and the results are saved.**
> A local Playwright runner executes Navigate, Click and Assert text steps against approved
> local targets and records a result for every step. There is no screenshot capture, visual
> comparison, accessibility scanning or report generation yet. See
> [docs/PROGRESS.md](docs/PROGRESS.md) for what is implemented and verified.

## Goal (planned, not yet built)

Define simple browser journeys, run them with Playwright at desktop and mobile sizes,
compare screenshots against explicitly approved baselines, run axe-core accessibility
checks, and produce local HTML/Markdown evidence reports tied to a Git commit.

Product hypothesis, to be tested rather than assumed: a lightweight, local-first evidence
workflow can be useful for students and small teams. JourneyLedger is not a replacement
for Playwright, Argos or Chromatic; see [docs/DECISIONS.md](docs/DECISIONS.md) (D-001).

## What works today (Day 4)

| Area               | Status                                                                           |
| ------------------ | -------------------------------------------------------------------------------- |
| Projects           | **Works.** List, create, edit. No delete.                                        |
| Test journeys      | **Works.** List, create, edit; add, remove and reorder steps.                    |
| Running journeys   | **Works.** "Run journey" executes the saved steps in headless Chromium.          |
| Run results        | **Works.** Saved per step; survive refresh and restart; Test Runs page + detail. |
| Demo website       | **Works.** `npm run demo`; example journeys via `npm run demo:seed`.             |
| Overview dashboard | **Works.** Real project, journey and run counts.                                 |
| Screenshots        | **Not available** (planned Day 5).                                               |
| Visual baselines   | **Not available** (planned Day 6).                                               |
| Accessibility scan | **Not available** (planned Day 7).                                               |
| Reports            | **Not available** (planned Day 8).                                               |
| Settings           | **Not available.**                                                               |

A journey that was never run shows "Not run". A run ends as one of: **Passed**, **Failed**
(a step did not succeed), **Error** (the run could not be completed: browser would not
start, base URL unreachable, time limit reached), or **Interrupted** (the application
stopped during the run). Steps after a failure are shown as **Skipped**.

### Step types (the only three)

| Step        | Fields                                     | Meaning                                     |
| ----------- | ------------------------------------------ | ------------------------------------------- |
| Navigate    | `path`, e.g. `/checkout`                   | Go to the project's base URL plus this path |
| Click       | `selector`, e.g. `#buy`, `[data-test="x"]` | Click one element                           |
| Assert text | `selector` and `expectedText` (exact text) | The element's text must contain the text    |

Steps are plain data. JourneyLedger never accepts JavaScript, shell commands, regular
expressions or Playwright selector engines (`xpath=`, `text=`, ...) as steps.

How the runner treats them:

- **Navigate** resolves the path against the project's base URL, checks the result is still
  on the approved origin, loads it and waits for the page `load` event (10 s). An HTTP
  status of 400 or more, or a connection failure, fails the step.
- **Click** uses Playwright's actionability checks (visible, stable, enabled, not covered)
  and waits up to 5 s. It never forces a click. A selector matching several elements fails
  instead of clicking the first.
- **Assert text** re-reads the element until its text **contains** the expected text or 5 s
  pass. The comparison is literal and case-sensitive, with no regular expression and no
  whitespace normalisation (the element's raw `textContent` is used). So a message that
  appears shortly after a click is waited for.

## Requirements

- Node.js `^22.18.0 || ^24.0.0 || >=26.0.0` (the service runs `.ts` files directly using
  Node's type stripping; developed on 26.15.0)
- npm 10+ (developed on 11.21.3)
- Git

## Getting started

```powershell
npm install
npm run browser:install   # one-time: downloads Chromium for Playwright (about 1 GB on disk)
npm run dev               # starts the service, the demo website AND the web app
```

Then open <http://127.0.0.1:5173>. All three processes bind to loopback (`127.0.0.1`) only.
Press Ctrl+C once to stop them all. If you skip the browser install, a run ends as an
**Error** with the message "Chromium could not be started. Install it with
`npx playwright install chromium`." (nothing else breaks).

| Command                   | What it does                                                            |
| ------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`             | Service (127.0.0.1:8787) + demo site (127.0.0.1:4180) + web app (:5173) |
| `npm run server`          | Only the local service                                                  |
| `npm run demo`            | Only the demo website                                                   |
| `npm run demo:seed`       | Add the demo project and two example journeys (service must run)        |
| `npm run dev:web`         | Only the web app (it will show "cannot reach the service")              |
| `npm run browser:install` | Download Chromium for Playwright                                        |
| `npm run check`           | typecheck + lint + format check + tests (runs real Chromium)            |
| `npm run build`           | Typecheck, then production build                                        |

### Try it (about two minutes)

1. With `npm run dev` running, in a second terminal: `npm run demo:seed`. It adds a project
   "JourneyLedger demo site" and two journeys. Running it again adds nothing twice, and it
   never changes records you created yourself.
2. Open **Test Journeys**. Press **Run journey** on "Demo: start task (should pass)". You
   land on the result page, which updates by itself: three steps, all **Passed**. Step 3
   takes about a second because the demo page changes its message 600 ms after the click
   and the assertion waits for it.
3. Run "Demo: wrong expected text (should fail)". Step 3 **Failed** after 5 s, showing the
   expected text and what the page actually said; step 4 is **Skipped**.
4. Open **Test Runs**, refresh, or stop and restart `npm run dev`: both results are still
   there. Edit a journey afterwards and the old results keep the steps they ran.

To test your own app instead: create a project whose base URL is an **approved target**
(below), create a journey, and press Run journey.

### Approved targets and limits

The runner only visits origins that whoever starts the service has approved. It cannot be
widened from the browser or from a request. The default is the demo site,
`http://127.0.0.1:4180`. To approve your own local app (scheme, host **and port** must match
exactly), set an environment variable before starting the service:

```powershell
$env:JOURNEYLEDGER_APPROVED_ORIGINS = "http://127.0.0.1:4180,http://localhost:3000"
npm run dev
```

A project whose base URL is not approved can still be saved, but its Run button is disabled
and says why. Other settings (all optional, milliseconds unless noted):

| Variable                              | Default                   | Meaning                                    |
| ------------------------------------- | ------------------------- | ------------------------------------------ |
| `JOURNEYLEDGER_APPROVED_ORIGINS`      | demo                      | Comma-separated loopback origins with port |
| `JOURNEYLEDGER_LAUNCH_TIMEOUT_MS`     | 15000                     | Starting Chromium                          |
| `JOURNEYLEDGER_NAVIGATION_TIMEOUT_MS` | 10000                     | One page load                              |
| `JOURNEYLEDGER_ACTION_TIMEOUT_MS`     | 5000                      | One click, or one text assertion           |
| `JOURNEYLEDGER_RUN_TIMEOUT_MS`        | 60000                     | The whole run; then the browser is closed  |
| `JOURNEYLEDGER_MAX_STEPS`             | 20                        | Longest journey the runner will start      |
| `JOURNEYLEDGER_DEMO_PORT`             | 4180                      | Port of the demo website                   |
| `JOURNEYLEDGER_PORT`                  | 8787                      | Port of the service                        |
| `JOURNEYLEDGER_DATA_FILE`             | `data/journeyledger.json` | Where data is stored                       |

Only one run can be active at a time. Starting another while one is running is refused
("Another run is already in progress").

### Where data is stored

`data/journeyledger.json` in the project folder, written by the local service. It holds
projects, journeys **and run results**. It is **git-ignored** and never committed. To start
from scratch, stop the app and delete that file. There is no automatic seeding. The newest
200 runs are kept; older finished runs are dropped.

Files written by Day 3 (version 1, no runs) are still read; the first save upgrades them.
If the file is damaged (not valid JSON, or the wrong shape) the app reports the problem and
**does not overwrite it**: fix or move the file yourself.

## Architecture

```
shared/                  types.ts, validation.ts  (used by browser AND service)
server/                  store.ts (JSON store), app.ts (HTTP API), main.ts (entry)
server/runner/           config.ts (limits, approved origins), executeRun.ts (Playwright),
                         runManager.ts (one active run, persistence, recovery)
server/demo/             demoServer.ts (the demo website), seed.ts (example journeys)
scripts/dev.mjs          starts service + Vite together
src/
  main.tsx, App.tsx      entry point; maps a location to a page
  api/                   client.ts (fetch wrapper), useLoad.ts, usePolledLoad.ts
  app/                   routes.ts (nav + hash router), AppShell, Sidebar, Header
  components/            Field, Notice, LoadStates, SummaryCard, badges, Panel, Icon ...
  features/overview/     OverviewPage (real counts)
  features/projects/     list page, create/edit form
  features/journeys/     list page, create/edit form, StepEditor, stepDraft
  features/runs/         RunsPage, RunDetailPage (polls while running), RunJourneyButton
  pages/                 PlaceholderPage, NotFoundPage
  test/                  setup, helpers, apiHarness (real service behind fake fetch)
docs/                    ROADMAP, PROGRESS, DECISIONS, VALIDATION
data/                    runtime data (git-ignored)
```

How it fits together:

- The browser talks to the service at `/api/...`; Vite proxies that path to
  `127.0.0.1:8787`, so the browser only ever talks to its own origin.
- The same validators in `shared/` run in the form (for fast messages beside fields) and in
  the service (the authority). The browser is never trusted.
- `JsonStore` serialises every read-modify-write through a queue, writes to a temporary
  file, flushes it, then renames it over the real file, so a crash cannot leave half a file.
- Routing is a small hash router (`#/projects/<id>`, `#/runs/<id>`), no router dependency
  (D-008, D-012).
- Browser automation lives only in the Node service. The web app never touches Playwright.
- A run is saved as `running` first, updated after every step, and finished exactly once.
  On startup any run still marked `running` (the app was stopped mid-run) becomes
  `interrupted` (D-013, D-014).

### Service API (loopback only)

`GET /api/health`, `GET|POST /api/projects`, `GET|PUT /api/projects/:id`,
`GET|POST /api/journeys`, `GET|PUT /api/journeys/:id`, and for runs:

- `POST /api/runs` with `{"journeyId": "..."}` returns **202** and the new run (status
  `running`) straight away. It reads nothing else from the body.
  Errors: 400 invalid id, 404 unknown journey, 409 `run_busy`, 422 `unsupported_target` or
  `too_many_steps`.
- `GET /api/runs` (newest first, summaries), `GET /api/runs/:id` (full result with steps).
- `GET /api/runner` (active run id, approved origins, limits).

There is no delete, and no endpoint accepts a URL, file path, browser path, command or
script. Errors look like
`{"error":{"code":"validation","message":"...","fields":{"steps.1.selector":"..."}}}`.

### Accessibility decisions

Semantic landmarks and one `<h1>` per page; skip link; keyboard-operable navigation with a
visible focus ring; `aria-current="page"` on the active link; every form control has a
label, hint and error wired with `aria-describedby` / `aria-invalid`; focus moves to the
first invalid field after a failed save; step reordering is announced in a live region and
focus stays on the moved step; drawer with `aria-expanded`, Escape to close, page behind it
`inert`; status always shown as text as well as colour; `prefers-reduced-motion` respected.
This is good practice, **not a WCAG conformance claim**; no screen-reader or automated
audit has been done yet (see [docs/VALIDATION.md](docs/VALIDATION.md)).

## Security stance

Local only. All processes bind to 127.0.0.1. The service refuses requests whose `Host` or
`Origin` is not loopback (blocks DNS rebinding and other websites calling it), sends no CORS
headers, requires `application/json` for writes, and caps request size. No credentials are
collected and journeys cannot contain scripts.

What the runner protects, and what it does not (D-015):

- It only visits the **approved origins** configured by the operator, matched with a URL
  parser (scheme, host and port); embedded credentials and other protocols are refused.
- Every browser request goes through the service, which refuses any request to another
  origin and checks every redirect hop **before** the browser follows it. A tested
  redirect to another local port is blocked and that port receives no request.
- Service workers are blocked, popups and navigation away from the approved origin fail the
  step, downloads are off, and each run gets a fresh browser context (no shared cookies).
- This is a safety net for pages **you** run locally. It is **not a sandbox for hostile
  websites**: it does not cover WebSockets or other non-HTTP traffic, and it cannot protect
  against a browser vulnerability. Do not point the runner at untrusted pages.

Details in [CLAUDE.md](CLAUDE.md) and D-010 to D-015.

## Known limitations

- Chromium only, headless, one run at a time, no queue and no way to cancel a run yet.
- Viewport checks only: "Mobile" is a 390×844 window, not device emulation or a real phone.
- Three step types only; no typing, waiting, hovering or login. Selectors are CSS, checked
  for unsupported syntax but not for being valid CSS.
- No screenshots, visual comparison, accessibility scanning or reports yet (Days 5 to 8).
- The request guard buffers whole responses (fine for local dev pages; not for streaming).
- No delete for projects, journeys or runs; a journey cannot move to another project.
- A single file store: fine for one person, not for several users or computers. Editing the
  same record in two tabs: the last save wins.
- Light theme only. Verified in one Chromium-based browser pane on Windows, not Firefox,
  Safari, macOS or Linux, and with no screen-reader testing.

## Licence

MIT (proposed; see D-006 in [docs/DECISIONS.md](docs/DECISIONS.md)). See [LICENSE](LICENSE).

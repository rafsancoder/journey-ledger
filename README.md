# JourneyLedger

A local-first visual QA and user-journey evidence tool for small development teams.

> **Status: Day 3 of 10 — projects and test journeys can be created, edited and saved
> locally.** Nothing can be _run_ yet: there is no browser execution, screenshot capture or
> comparison, or accessibility scanning. See [docs/PROGRESS.md](docs/PROGRESS.md) for what
> is implemented and verified.

## Goal (planned, not yet built)

Define simple browser journeys, run them with Playwright at desktop and mobile sizes,
compare screenshots against explicitly approved baselines, run axe-core accessibility
checks, and produce local HTML/Markdown evidence reports tied to a Git commit.

Product hypothesis, to be tested rather than assumed: a lightweight, local-first evidence
workflow can be useful for students and small teams. JourneyLedger is not a replacement
for Playwright, Argos or Chromatic; see [docs/DECISIONS.md](docs/DECISIONS.md) (D-001).

## What works today (Day 3)

| Area               | Status                                                                       |
| ------------------ | ---------------------------------------------------------------------------- |
| Projects           | **Works.** List, create, edit. No delete.                                    |
| Test journeys      | **Works.** List, create, edit; add, remove and reorder steps.                |
| Local persistence  | **Works.** Saved to `data/journeyledger.json`; survives refresh and restart. |
| Overview dashboard | **Works.** Shows real counts. Runs, comparisons and scans say "none yet".    |
| Running journeys   | **Not available** (planned Day 4).                                           |
| Screenshots        | **Not available** (planned Day 5).                                           |
| Visual baselines   | **Not available** (planned Day 6).                                           |
| Accessibility scan | **Not available** (planned Day 7).                                           |
| Reports            | **Not available** (planned Day 8).                                           |
| Settings           | **Not available.**                                                           |

Journeys have no results. A saved journey is shown as "Not run", never as passed or failed.

### Step types (the only three)

| Step        | Fields                                     | Meaning                                     |
| ----------- | ------------------------------------------ | ------------------------------------------- |
| Navigate    | `path`, e.g. `/checkout`                   | Go to the project's base URL plus this path |
| Click       | `selector`, e.g. `#buy`, `[data-test="x"]` | Click one element                           |
| Assert text | `selector` and `expectedText` (exact text) | The element's text must contain the text    |

Steps are plain data. JourneyLedger never accepts JavaScript, shell commands, regular
expressions or Playwright selector engines (`xpath=`, `text=`, ...) as steps.

## Requirements

- Node.js `^22.18.0 || ^24.0.0 || >=26.0.0` (the service runs `.ts` files directly using
  Node's type stripping; developed on 26.15.0)
- npm 10+ (developed on 11.21.3)
- Git

## Getting started

```powershell
npm install
npm run dev      # starts the local service AND the web app together
```

Then open <http://127.0.0.1:5173>. Both processes bind to loopback (`127.0.0.1`) only.
Press Ctrl+C once to stop both.

| Command           | What it does                                               |
| ----------------- | ---------------------------------------------------------- |
| `npm run dev`     | Local service (127.0.0.1:8787) + web app (127.0.0.1:5173)  |
| `npm run server`  | Only the local service                                     |
| `npm run dev:web` | Only the web app (it will show "cannot reach the service") |
| `npm run check`   | typecheck + lint + format check + tests                    |
| `npm run build`   | Typecheck, then production build                           |

### Try it

1. Open **Projects**, choose **Create your first project**, enter a name and a base URL
   such as `http://localhost:3000`. Only `localhost`, `127.0.0.1` and `[::1]` are accepted.
   JourneyLedger does not contact the address.
2. Choose **Create a journey**. Pick the project, name it, choose Desktop or Mobile.
3. Fill in the first step (Navigate). Use **New step type** and **Add step** to add a Click
   and an Assert text step. **Move up / Move down / Remove** change the order.
4. **Create journey**. Refresh the page, or stop and restart `npm run dev`: it is still
   there. **Edit** it to rename it or reorder steps.

### Where data is stored

`data/journeyledger.json` in the project folder, written by the local service. It is
**git-ignored** and never committed. Set `JOURNEYLEDGER_DATA_FILE` to use another file and
`JOURNEYLEDGER_PORT` to change the service port. To start from scratch, stop the app and
delete that file. There is no automatic seeding.

If the file is damaged (not valid JSON, or the wrong shape) the app reports the problem and
**does not overwrite it**: fix or move the file yourself.

## Architecture

```
shared/                  types.ts, validation.ts  (used by browser AND service)
server/                  store.ts (JSON store), app.ts (HTTP API), main.ts (entry)
scripts/dev.mjs          starts service + Vite together
src/
  main.tsx, App.tsx      entry point; maps a location to a page
  api/                   client.ts (fetch wrapper), useLoad.ts
  app/                   routes.ts (nav + hash router), AppShell, Sidebar, Header
  components/            Field, Notice, LoadStates, SummaryCard, badges, Panel, Icon ...
  features/overview/     OverviewPage (real counts)
  features/projects/     list page, create/edit form
  features/journeys/     list page, create/edit form, StepEditor, stepDraft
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
- Routing is a small hash router (`#/projects/<id>`), no router dependency (D-008, D-012).

### Service API (loopback only)

`GET /api/health`, `GET|POST /api/projects`, `GET|PUT /api/projects/:id`,
`GET|POST /api/journeys`, `GET|PUT /api/journeys/:id`. There is no delete and no endpoint
that fetches a URL or runs anything. Errors look like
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

Local only. Both processes bind to 127.0.0.1. The service refuses requests whose `Host` or
`Origin` is not loopback (blocks DNS rebinding and other websites calling it), sends no CORS
headers, requires `application/json` for writes, and caps request size. Base URLs must be
`localhost`, `127.0.0.1` or `[::1]`. No credentials are collected, nothing is fetched from
the target URL, and journeys cannot contain scripts. Details in [CLAUDE.md](CLAUDE.md) and
D-010 to D-012.

## Known limitations

- Nothing runs: journeys cannot be executed, and have no results (Day 4 onwards).
- No delete for projects or journeys, and a journey cannot be moved to another project.
- A single file store: fine for one person, not for several users or computers.
- Editing the same record in two tabs: the last save wins (no conflict detection).
- Light theme only; no dark mode.
- Verified in one Chromium-based browser pane, not Firefox or Safari, and on Windows only.
- Selectors are checked for obviously unsupported syntax, not for being valid CSS.

## Licence

MIT (proposed; see D-006 in [docs/DECISIONS.md](docs/DECISIONS.md)). See [LICENSE](LICENSE).

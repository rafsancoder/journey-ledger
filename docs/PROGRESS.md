# Progress log

## Day 4: 2026-12-14

**Intended milestone.** The first working local Playwright runner: run a saved journey in
Chromium, see per-step results, and find them again after a restart.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 3 review.** `main` equal to `origin/main` at `9cf894a`, working tree clean, Day 3
data model, store, API and UI all present as documented. No Day 3 gaps blocked this work.

### What was done

- Added `playwright` 1.66.0 (Apache-2.0) and `npm run browser:install` (Chromium only).
- Runner (`server/runner/`): `config.ts` (limits, approved origins), `executeRun.ts`
  (launch, isolated context, request guard, setup visit, steps, guaranteed cleanup),
  `runManager.ts` (single active-run slot, persistence, startup recovery). D-013 to D-015.
- Run records: status model `running | passed | failed | error | interrupted`, per-step
  `pending | running | passed | failed | skipped`, snapshots of the project and journey,
  viewport, timings, run-level error, notes. Store `schemaVersion` 2, still reads Day 3 files.
- API: `POST /api/runs` (202, returns the run at once), `GET /api/runs`, `GET /api/runs/:id`,
  `GET /api/runner`. 409 when busy, 422 for unapproved target or too many steps.
- Request guard: only approved origins; every request is fetched by the service and every
  redirect hop is checked before the browser follows it. A test showed plain
  `route.continue()` would have let an off-origin redirect through; this was fixed (D-015).
- Demo website (`npm run demo`, 127.0.0.1:4180): button, status that changes 600 ms later,
  plus `/hang`, `/redirect-away`, `/server-error` for tests. `npm run demo:seed` adds an
  example project and a passing and a deliberately failing journey, only if missing.
- UI: Run journey button (journeys list and edit page, locks on click, explains when
  disabled), Test Runs list, run detail page that polls once a second while running,
  status badges, real run counts and recent runs on the Overview.
- `npm run dev` now also starts the demo site.

### Files changed

New: `server/runner/*`, `server/demo/*`, `server/runStore.test.ts`,
`src/api/usePolledLoad.ts`, `src/features/runs/*`.
Changed: `shared/types.ts`, `server/store.ts`, `server/app.ts`, `server/main.ts`,
`src/App.tsx`, `src/app/{routes,Sidebar}`, `src/api/client.ts`, `StatusBadge`,
`src/data/types.ts`, journeys and overview pages, tests, `package.json`, `scripts/dev.mjs`,
README and docs.

### Tests executed and actual results

`npm run check` exit 0: 12 files, **181 tests passed** (Day 3 had 151). `npm run build`
exit 0. `npm audit`: 0 vulnerabilities. 13 integration tests drive real Chromium against the
demo site. Manual walkthrough in the browser pane, including killing the app mid-run.
Details and what was not checked: `docs/VALIDATION.md`.

### Known issues and limitations

- Chromium only; no cancel button; one run at a time; no screenshots yet.
- The request guard is not a sandbox for hostile sites (WebSockets uncovered, responses
  buffered). Popup, download and multi-hop redirect handling exist but have no dedicated
  test (see VALIDATION).
- Chromium takes about 1 GB on disk; `npm test` now launches real browsers (about 24 s).
- Windows and one Chromium-based browser pane only.

### Commit SHA

`b38ed16603e2d30dee429b77f0108c003fc20495` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.

### Next planned milestone

Day 5: capture desktop and mobile screenshots during a run and store them with the run's
metadata, locally and git-ignored. The runner already has the page and the per-step
structure, so a screenshot becomes one more piece of evidence on a step result. Not started.

## Day 3: 2026-12-13

**Intended milestone.** Project and test-journey management with reliable local JSON
persistence, replacing the Day 2 demonstration data.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 2 review.** `main` equal to `origin/main` at `9762266`; `npm run check` passed (48
tests) before any change.

### What was done

- Data model and validation shared by browser and service (`shared/`): `Project`,
  `TestJourney`, three step types as a discriminated union with stable ids, a
  `schemaVersion`. Loopback-only base URLs, relative navigate paths, CSS-only selectors,
  literal "contains" text assertions, length limits (D-012).
- Local service (`server/`, plain `node:http`, 127.0.0.1:8787) with a JSON file store:
  serialised read-modify-write, temp-file + fsync + rename, retry on Windows file locks,
  missing file = empty app, malformed file = clear error and never overwritten (D-010,
  D-011).
- Projects: list, create, edit, empty/loading/saving/success/error states, field errors
  beside fields, input kept on failure, no delete.
- Journeys: list (project, viewport, step summary, "Not run"), create, edit, project select,
  viewport, ordered step editor (add, choose type, move up/down, remove) with plain controls
  and a live-region announcement; server re-validates everything.
- Overview now shows persisted counts; runs, comparisons and scans say "none yet". Demo
  data, the `DemoBadge` and the demo panels were deleted (supersedes D-009).
- Hash router extended with `#/projects/<id>` style routes (resolves the D-008 "revisit").
- `npm run dev` starts service and web app together. Docs updated.

### Files changed

New: `shared/*`, `server/*`, `scripts/dev.mjs`, `src/api/*`, `src/features/projects/*`,
`src/features/journeys/*`, `src/components/{Field,Notice,LoadStates,styles}`,
`src/test/{apiHarness,helpers}.ts`, `src/features/workflow.test.tsx`.
Rewritten: `src/App.tsx`, `src/App.test.tsx`, `src/app/routes.ts(+test)`, `AppShell`,
`OverviewPage`, `README.md`, docs. Deleted: `src/data/{demoData,summarise}(+test)`,
`RecentRunsTable`, `VisualChangesPanel`, `AccessibilityPanel`, `DemoBadge`.
Config: `package.json` (scripts, engines), `tsconfig.json`, `vite.config.ts`,
`eslint.config.js`, `.gitignore` (`data/`, `*.tmp`).

### Tests executed and actual results

`npm run check`: exit 0, 9 files, **151 tests passed**. `npm run build` exit 0. Manual
browser walkthrough including a real restart of the application. Details and what was
_not_ checked: `docs/VALIDATION.md`.

### Known issues and limitations

- Nothing can run yet; journeys have no results.
- No delete; a journey's project cannot change; last save wins across two tabs.
- Selectors are screened for unsupported syntax, not validated as CSS; Day 4 must handle
  selector errors at run time.
- Tightening a validation rule later can make old saved data unreadable (strict read
  validation); that needs a `schemaVersion` bump (D-012).
- Windows and one Chromium-based browser only. Node must be 22.18+ (type stripping).

### Commit SHA

`d5df87c7002805ea89b2538440eb0c62b5736b3f` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.

### Next planned milestone

Day 4: a Playwright runner that executes a saved journey's steps against the project's
local base URL. It reads the journeys saved today and must keep the loopback allowlist.
Not started.

## Day 2: 2026-12-12

**Intended milestone.** Responsive frontend foundation and dashboard shell, using clearly
labelled demonstration data.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 1 review.** Repository clean at `f73a34d`, `main` equal to `origin/main`, and
`npm run check` passed before any change. No Day 1 blockers. Tailwind was not yet
installed, as planned in D-003.

### Changes made

- Added Tailwind CSS 4.3.5 (dev dependencies) and design tokens in `src/index.css`.
- Replaced the placeholder `App` with an `AppShell` (sidebar, header, main), a hash router
  and eight routes. Overview is complete; the other seven are honest placeholders that
  cite the roadmap day. Unknown addresses show a not-found page.
- Mobile navigation drawer with Escape/close button, focus management and `inert` page.
- Overview: four summary cards (derived from demo data), recent-runs table, example visual
  changes panel (drawn wireframes), example accessibility panel. Everything labelled as
  demonstration data.
- Reusable components: `SummaryCard`, `StatusBadge`, `SeverityBadge`, `DemoBadge`,
  `EmptyState`, `Panel`, `Icon`.
- Demo data separated into `src/data/` with TypeScript types and two tested pure helpers.
- Documentation: README rewritten; D-008 and D-009 added; VALIDATION updated.

### Files changed

New: `src/index.css`, `src/app/{AppShell,Header,Sidebar,routes,routes.test,useHash}`,
`src/components/{DemoBadge,EmptyState,Icon,Panel,SeverityBadge,StatusBadge,SummaryCard,badges.test}`,
`src/data/{demoData,format,format.test,summarise,summarise.test,types}`,
`src/features/overview/{AccessibilityPanel,OverviewPage,RecentRunsTable,VisualChangesPanel}`,
`src/pages/{NotFoundPage,PlaceholderPage}`, `src/test/setup.ts`.
Modified: `package.json`, `package-lock.json`, `vite.config.ts` (Tailwind plugin, test
setup file), `src/App.tsx`, `src/App.test.tsx`, `src/main.tsx`, `README.md`,
`docs/{DECISIONS,PROGRESS,ROADMAP,VALIDATION}.md`.

### Tests executed and actual results

Typecheck, lint, format check, build: all exit 0. Vitest: 5 files, 48 tests passed.
Browser inspection at 1440, 768 and 375px: no page overflow, drawer and navigation work,
no console errors. Details, and what was not verified, are in `docs/VALIDATION.md`.

### Known issues and limitations

- All data is static demo data; no execution, capture, comparison or scanning exists.
- Light theme only. Dark mode deferred (D-008).
- One browser engine, emulated viewports, no screen reader, no automated a11y scan.
- Drawer backdrop click and hover states not manually verified.
- Phones scroll the runs table sideways within its box instead of reflowing it.
- Demo data types are placeholders; Day 3 will replace them with the real journey model.
- Hash router may need replacing if Day 3 needs nested routes (D-008).

### Commit SHA

`c7fb04c918cffd3701da83384bf35fab58aff31d` on `origin/main` (verified with `git ls-remote`). Recorded in a follow-up commit.

### Next planned milestone

Day 3: local project and journey definitions (schema and validation). Not started.

## Day 1: 2026-12-12

**Intended milestone.** Research, architecture, repository and project foundation.

**Status: complete, approved by owner, pushed.** Private repo https://github.com/rafsancoder/journey-ledger (branch `main`).

### Changes made

- Verified environment. Node.js was missing; installed Node 26.15.0 LTS via `winget`
  (with your approval). npm 11.21.3, Git 2.56.0, `gh` 2.106.1 (authenticated as
  `rafsancoder`, scopes `repo`, `workflow`).
- Created `C:\Users\ahnaf\Claude Code\journey-ledger` (kept separate from the folder of
  personal CVs), `git init -b main`, repo-local identity set to `rafsancoder` with the
  GitHub noreply email.
- Compared the MVP with Playwright, Argos and Chromatic; defined the smallest useful MVP
  and architecture (`ROADMAP.md`, `DECISIONS.md`).
- Scaffolded Vite + React 19 + strict TypeScript, ESLint, Prettier, Vitest, with a
  placeholder `App` and one smoke test.
- Wrote `CLAUDE.md`, `README.md`, `LICENSE` (MIT, proposed) and `docs/*`.

### Files changed (all new)

`.gitattributes`, `.gitignore`, `.prettierignore`, `.prettierrc.json`, `CLAUDE.md`,
`LICENSE`, `README.md`, `docs/{ROADMAP,PROGRESS,DECISIONS,VALIDATION}.md`,
`eslint.config.js`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`,
`vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`.

### Tests executed and actual results

See `docs/VALIDATION.md`. Typecheck, lint, format check, test (1/1) and build all exit 0;
dev server answered HTTP 200 on 127.0.0.1:5173.

### Known issues and limitations

- Only a smoke test exists; no product logic to test yet.
- TypeScript pinned to 6.0.x because typescript-eslint does not yet support 7 (D-003).
- Tailwind, Playwright and axe-core are intentionally not installed yet.
- Licence (D-006) and repo visibility (private) need your confirmation.
- Playwright default threshold and snapshot naming come from third-party summaries; to
  be confirmed in official docs on Day 6.
- Windows only so far; the PATH had to be refreshed in the shell after the Node install.

### Commit SHA

`95ed029d404083ce7e7e55cbe157e14057d3e676` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.

### Next planned milestone

Day 2: responsive frontend foundation and dashboard shell. Add Tailwind, layout,
navigation, accessible keyboard focus, placeholder pages. Not started.

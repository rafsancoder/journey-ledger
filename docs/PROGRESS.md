# Progress log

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

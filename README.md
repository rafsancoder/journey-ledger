# JourneyLedger

A local-first visual QA and user-journey evidence tool for small development teams.

> **Status: Day 2 of 10 — dashboard interface preview.** The interface exists and renders
> **static demonstration data only**. There is no browser execution, screenshot capture or
> comparison, or accessibility scanning yet. See [docs/PROGRESS.md](docs/PROGRESS.md) for
> what is implemented and verified.

## Goal (planned, not yet built)

Define simple browser journeys, run them with Playwright at desktop and mobile sizes,
compare screenshots against explicitly approved baselines, run axe-core accessibility
checks, and produce local HTML/Markdown evidence reports tied to a Git commit.

Product hypothesis, to be tested rather than assumed: a lightweight, local-first evidence
workflow can be useful for students and small teams. JourneyLedger is not a replacement
for Playwright, Argos or Chromatic; see [docs/DECISIONS.md](docs/DECISIONS.md) (D-001).

## What exists today (Day 2)

A responsive dashboard shell, light theme only:

- **Sidebar navigation** with eight sections. On screens narrower than 1024px it becomes a
  drawer opened from the menu button.
- **Overview** (the only built page): four summary cards, a recent-runs table, an example
  visual-changes panel and an example accessibility panel.
- **Seven placeholder pages** (Projects, Test Journeys, Test Runs, Visual Changes,
  Accessibility, Reports, Settings) that say plainly they are planned for a later milestone.
- An unknown address (for example `#/nope`) shows a "page does not exist" page.

Every figure comes from [`src/data/demoData.ts`](src/data/demoData.ts) and is labelled
"Demo data" / "Demonstration data" on screen. The visual-change images are drawn
wireframes, not screenshots.

## Requirements

- Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` (needed by Vitest 5; developed on 26.15.0)
- npm 10+ (developed on 11.21.3)
- Git

## Getting started

```powershell
npm install
npm run dev      # http://127.0.0.1:5173 (loopback only)
npm run check    # typecheck + lint + format check + tests
npm run build
```

## Architecture

```
src/
  main.tsx, App.tsx      entry point; maps a route to a page
  index.css              Tailwind import and design tokens (@theme)
  app/                   routes.ts (nav + hash router), useHash, AppShell, Sidebar, Header
  components/            reusable UI: SummaryCard, StatusBadge, SeverityBadge, DemoBadge,
                         EmptyState, Panel, Icon
  features/overview/     OverviewPage, RecentRunsTable, VisualChangesPanel,
                         AccessibilityPanel
  pages/                 PlaceholderPage, NotFoundPage
  data/                  types.ts, demoData.ts (static), summarise.ts, format.ts (pure)
  test/setup.ts          Vitest setup
docs/                    ROADMAP, PROGRESS, DECISIONS, VALIDATION
CLAUDE.md                Working agreement and security boundaries
```

How it fits together:

- `routes.ts` is the single list of sections. The sidebar and the router both read it, so a
  nav link cannot point at a page that does not exist (this is unit-tested).
- Routing is a small hash router (`#/projects`) built on `useSyncExternalStore`; no router
  dependency (D-008).
- `AppShell` owns the drawer state, moves focus to the page heading after navigation and
  keeps `document.title` in sync.
- Demo data is kept apart from presentation. The overview totals are **derived** from the
  demo lists by `summarise()`, so the cards cannot disagree with the tables.

### Design tokens

Colours are CSS variables in `@theme` inside `src/index.css`; Tailwind turns them into
utilities (`bg-surface`, `text-muted`, `bg-pass-soft`, ...). Groups: surfaces and text,
one accent, status (passed / failed / not-run), and severity (critical to minor).
Components never hard-code a colour except the decorative wireframe SVGs.

### Accessibility decisions

Semantic landmarks and one `<h1>` per page; skip link; keyboard-operable navigation with a
visible 2px focus ring; `aria-current="page"` on the active link; drawer with
`aria-expanded`/`aria-controls`, Escape to close, focus moved in and back, and the page
behind it `inert`; status and severity always shown as text as well as colour; decorative
icons hidden from assistive technology; table with a caption, column and row headers, and a
focusable, labelled scroll region on small screens; `prefers-reduced-motion` respected.
This is good practice, **not a WCAG conformance claim**; no screen-reader or automated
audit has been done yet (see [docs/VALIDATION.md](docs/VALIDATION.md)).

## Security stance

Local only. Tests will run solely against explicitly configured localhost URLs, local
services bind to loopback, no credentials are collected, and screenshots stay on your
machine. The dev server binds to 127.0.0.1. Details in [CLAUDE.md](CLAUDE.md).

## Known limitations

- Demonstration data only; nothing runs or scans anything.
- Light theme only; no dark mode.
- Verified in one Chromium-based browser pane, not Firefox or Safari.
- On phones the runs table scrolls sideways inside its own box rather than reflowing.

## Licence

MIT (proposed; see D-006 in [docs/DECISIONS.md](docs/DECISIONS.md)). See [LICENSE](LICENSE).

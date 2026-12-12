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

Data model sketch (finalised Day 3): `Project { name, baseUrl }`,
`Journey { id, name, steps[] }`, `Run { id, commit?, results[] }`,
`Baseline { journeyId, viewport, approvedAt, file }`.

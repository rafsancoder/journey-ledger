# JourneyLedger

A local-first visual QA and user-journey evidence tool for small development teams.

> **Status: Day 1 of 10 — project foundation only.** There are no product features yet.
> See [docs/PROGRESS.md](docs/PROGRESS.md) for what is actually implemented and verified.

## Goal (planned, not yet built)

Define simple browser journeys, run them with Playwright at desktop and mobile sizes,
compare screenshots against explicitly approved baselines, run axe-core accessibility
checks, and produce local HTML/Markdown evidence reports tied to a Git commit.

Product hypothesis, to be tested rather than assumed: a lightweight, local-first evidence
workflow can be useful for students and small teams. JourneyLedger is not a replacement
for Playwright, Argos or Chromatic; see [docs/DECISIONS.md](docs/DECISIONS.md) (D-001).

## Requirements

- Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` (needed by Vitest 5; developed on 26.15.0)
- npm 10+ (developed on 11.21.3)
- Git

## Getting started

```powershell
npm install
npm run dev      # http://127.0.0.1:5173
npm run check    # typecheck + lint + format check + tests
npm run build
```

## Layout

```
src/            React + TypeScript frontend (placeholder App only)
docs/           ROADMAP, PROGRESS, DECISIONS, VALIDATION
CLAUDE.md       Working agreement and security boundaries
```

## Security stance

Local only. Tests will run solely against explicitly configured localhost URLs, local
services bind to loopback, no credentials are collected, and screenshots stay on your
machine. Details in [CLAUDE.md](CLAUDE.md).

## Licence

MIT (proposed; see D-006 in [docs/DECISIONS.md](docs/DECISIONS.md)). See [LICENSE](LICENSE).

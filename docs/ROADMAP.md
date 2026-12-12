# Roadmap

Ten separate development days. Each day ends at a reviewed, committed checkpoint. A later
day starts only on the owner's explicit instruction. If something slips, record the
blocker in `PROGRESS.md` and adjust this plan openly.

| Day | Milestone                                                         | Status          |
| --- | ----------------------------------------------------------------- | --------------- |
| 1   | Research, architecture, repository and project foundation         | Complete        |
| 2   | Responsive frontend foundation and dashboard shell (add Tailwind) | Awaiting review |
| 3   | Local project and journey definitions (schema + validation)       | Not started     |
| 4   | Playwright execution of bounded supported steps; local service    | Not started     |
| 5   | Desktop/mobile screenshots and test metadata                      | Not started     |
| 6   | Explicit visual baseline approval and comparison                  | Not started     |
| 7   | Accessibility scanning with axe-core                              | Not started     |
| 8   | Local HTML/Markdown evidence reports; Git commit association      | Not started     |
| 9   | Integration testing, security hardening, UX improvements          | Not started     |
| 10  | Final documentation, screenshots, demo and release                | Not started     |

## Acceptance criteria: Day 1

- Environment verified and gaps reported.
- Scope compared with Playwright, Argos and Chromatic; smallest useful MVP defined.
- Architecture proposed and recorded in `DECISIONS.md`.
- Required documentation files exist.
- React + TypeScript app initialised; lint, format, typecheck and test commands work.
- A local dev run and a production build succeed.
- Checkpoint presented for review. **No product features.**

## Smallest useful MVP (target by Day 10)

One project config, a handful of journeys, each made of a fixed set of step types
(`goto`, `click`, `fill`, `expectText`, `screenshot`). Run at desktop and mobile
viewports. Approve baselines explicitly; show pixel diffs. Run axe-core per page.
Write a self-contained HTML + Markdown report stamped with the Git commit.
Everything runs locally against localhost targets.

## Explicitly out of scope for the MVP

Cloud hosting, accounts/auth, databases, CI integration, cross-browser matrices,
arbitrary scripting, testing remote sites, team collaboration features.

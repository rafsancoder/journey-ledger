# Roadmap

Ten separate development days. Each day ends at a reviewed, committed checkpoint. A later
day starts only on the owner's explicit instruction. If something slips, record the
blocker in `PROGRESS.md` and adjust this plan openly.

| Day | Milestone                                                         | Status   |
| --- | ----------------------------------------------------------------- | -------- |
| 1   | Research, architecture, repository and project foundation         | Complete |
| 2   | Responsive frontend foundation and dashboard shell (add Tailwind) | Complete |
| 3   | Local project and journey definitions (schema + validation)       | Complete |
| 4   | Playwright execution of bounded supported steps; local service    | Complete |
| 5   | Desktop/mobile screenshots and test metadata                      | Complete |
| 6   | Explicit visual baseline approval and comparison                  | Complete |
| 7   | Accessibility scanning with axe-core                              | Complete |
| 8   | Local HTML/Markdown evidence reports; Git commit association      | Complete |
| 9   | Integration testing, security hardening, UX improvements          | Complete |
| 10  | Final documentation, screenshots, demo and release                | Complete |
| 11  | Usability walkthrough and feedback kit (extra day)                | Complete |
| 12  | Continuous integration (extra day)                                | Complete |
| 13  | Local command-line interface (extra day)                          | Complete |
| 14  | Portable journey export and import (extra day)                    | Complete |
| 15  | Runnable journey import-and-run example for CI (extra day)        | Complete |
| 16  | Read-only comparison of two saved runs                            | Complete |
| 17  | Export a comparison as an offline report                          | Complete |
| 18  | Integration verification and release candidate 0.2.0              | Complete |
| 19  | Local backup, restore and verified recovery drill                 | Complete |
| 20  | 3D look, Overview 3D scene and walkthrough video                  | Complete |
| 21  | Redesign: welcome page, CSS 3D scene, theme tokens, demo video    | Complete |
| 22  | Dashboard and welcome page refinement, captioned narrated video   | Complete |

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

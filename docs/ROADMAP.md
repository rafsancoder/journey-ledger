# Roadmap

Ten separate development days. Each day ends at a reviewed, committed checkpoint. A later
day starts only on the owner's explicit instruction. If something slips, record the
blocker in `PROGRESS.md` and adjust this plan openly.

| Day | Milestone                                                              | Status          |
| --- | ---------------------------------------------------------------------- | --------------- |
| 1   | Research, architecture, repository and project foundation              | Complete        |
| 2   | Responsive frontend foundation and dashboard shell (add Tailwind)      | Complete        |
| 3   | Local project and journey definitions (schema + validation)            | Complete        |
| 4   | Playwright execution of bounded supported steps; local service         | Complete        |
| 5   | Desktop/mobile screenshots and test metadata                           | Complete        |
| 6   | Explicit visual baseline approval and comparison                       | Complete        |
| 7   | Accessibility scanning with axe-core                                   | Complete        |
| 8   | Local HTML/Markdown evidence reports; Git commit association           | Complete        |
| 9   | Integration testing, security hardening, UX improvements               | Complete        |
| 10  | Final documentation, screenshots, demo and release                     | Complete        |
| 11  | Usability walkthrough and feedback kit (extra day)                     | Complete        |
| 12  | Continuous integration (extra day)                                     | Complete        |
| 13  | Local command-line interface (extra day)                               | Complete        |
| 14  | Portable journey export and import (extra day)                         | Complete        |
| 15  | Runnable journey import-and-run example for CI (extra day)             | Complete        |
| 16  | Read-only comparison of two saved runs                                 | Complete        |
| 17  | Export a comparison as an offline report                               | Complete        |
| 18  | Integration verification and release candidate 0.2.0                   | Complete        |
| 19  | Local backup, restore and verified recovery drill                      | Complete        |
| 20  | 3D look, Overview 3D scene and walkthrough video                       | Complete        |
| 21  | Redesign: welcome page, CSS 3D scene, theme tokens, demo video         | Complete        |
| 22  | Dashboard and welcome page refinement, captioned narrated video        | Complete        |
| 23  | Interface refinement across the application, release 0.3.0             | Complete        |
| 24  | Public site 1: link preview, title, favicon, 404 page                  | Complete        |
| 25  | Public site 2: real product screenshots gallery                        | Complete        |
| 26  | Public site 3: "what it checks" section and the visitor next step      | Complete        |
| 27  | Public site 4: phone, keyboard, contrast and speed review              | Complete        |
| 28  | Public site 5: final review, upload, go public (owner decides)         | Ready for owner |
| 29  | Company site 1: structure, navigation, visual system, product page     | Complete        |
| 30  | Company site 2: how it works, security and privacy page                | Complete        |
| 31  | Company site 3: FAQ, about and contact pages (owner supplies the text) | Complete        |
| 32  | Company site 4: polish (motion, imagery, consistency), phone and a11y  | Planned         |
| 33  | Company site 5: final review, upload, owner decides, then marketing    | Planned         |

## Public site plan (Days 24 to 28)

The public copy of the welcome page (`npm run build:site`, see [PUBLIC_SITE.md](PUBLIC_SITE.md)) is
uploaded by the owner to a static host and stays **private** until Day 28. One day at a time; each
day ends at a committed, checked state, and the next day starts only on the owner's word.

| Day | Work                                                                                                                                                                             | Done when                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 24  | Page title and description, favicon, social preview image (1200x630, from the real demo), a plain 404 page, and an optional site address so link previews are absolute           | The build self-check requires them; a pasted link shows a proper card      |
| 25  | A gallery of real screenshots (Overview, Visual Changes with thumbnails, Accessibility, Reports) from the synthetic captures, with captions and alt text, loaded lazily          | Every image is a real capture with provenance; page weight stays small     |
| 26  | A short "what it checks" section explaining the separate results (journey result, visual change, accessibility scan, evidence); a visitor next step whose text the owner chooses | No claim the app cannot back; no contact detail the owner has not approved |
| 27  | Phone and tablet check, keyboard and focus, contrast measure, reduced motion, page weight and load time                                                                          | Findings fixed or recorded in VALIDATION.md                                |
| 28  | Final read-through, rebuild, owner uploads, live check, owner chooses Make public                                                                                                | The live address checked as a visitor; result recorded                     |

Out of scope: analytics or tracking, forms, a custom domain, any hosting of the app itself.

## Company site plan (Days 29 to 33)

A multi-page, company-style public site for JourneyLedger the product, still built by
`npm run build:site` and uploaded by the owner; it stays **private** until the owner makes it
public. One day at a time; the next starts on the owner's word. Marketing comes only after Day 33.

| Day | Work                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29  | Page structure (Home, Product, How it works, Security, FAQ, About, Contact), shared header and footer, a stronger visual system (type scale, colour, spacing, cards), and a full Product page from the real feature set |
| 30  | "How it works" with the real screenshots and demo, and a Security and privacy page written from the real design (loopback only, approved origins, no uploads, no credentials, local data)                               |
| 31  | FAQ from real limits and answers, About and Contact. **The owner supplies the About text and any contact detail**; nothing is invented (no team, customers, prices or reviews)                                          |
| 32  | Polish: motion with reduced-motion support, imagery consistency, 404 and link previews per page, phone, keyboard, contrast and weight check                                                                             |
| 33  | Final read-through, rebuild, owner uploads and checks live, owner decides to make it public                                                                                                                             |

Out of scope: analytics or tracking, forms that collect data, a custom domain, hosting the app,
fake testimonials, prices or customer logos.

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

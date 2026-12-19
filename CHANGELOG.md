# Changelog

Format: newest first. Dates are real calendar dates (UTC).

## Unreleased

### Added

- `npm run build:site` builds `dist-site/`, a public copy of the welcome page and demo video only (no app, no repository links), and checks its own output for leaks. See [docs/PUBLIC_SITE.md](docs/PUBLIC_SITE.md). Nothing is deployed by the repository.
- Public site: a "Download (ZIP)" button on the home page and the Get started page (GitHub's archive of the current code), and the setup step says what to do without Git. The ZIP still needs Node.js and the install commands; the site cannot run the tool.
- Search engines: the site build writes `robots.txt` and, with `--url`, `sitemap.xml` (all pages), and every page carries an `index, follow` tag. The home title and description also write the name as "journey-ledger". Nothing here guarantees a search ranking.
- Easier install: `npm run setup` (install packages and Chromium) and `npm run quickstart` (start everything and add the demo project with its four journeys). `npm run dev` and `quickstart` now say which port is busy, and the web port can be set with `JOURNEYLEDGER_WEB_PORT`. New "Get started" page on the public site, README quick start. Run from a fresh clone of the public repository.
- The repository is now public (MIT). The public site says so: setup commands, "View the code" and setup-guide links, a "Source code" footer link, an updated FAQ answer, an About fact and a Security limit (no independent review). The site build allows exactly the one repository address.
- Day 33: final read-through of all seven public pages (two wording fixes), final checklist in docs/PUBLIC_SITE.md. Ready for the owner to upload and publish.
- Day 32: each public page has its own folder address (`/product/`, `/faq/`, ...) written by `npm run build:site` as its own HTML file with its own title, description and link-preview tags; a shared page link opens that page. Pages ease in (none with reduced motion). Page list moved to `src/features/site/pages.json`, read by the app and the build.
- Day 31: public site pages FAQ (eleven plain answers from the README), About (product-only facts and principles) and Contact (one public email address chosen by the owner, no form). The site build allows exactly that address and refuses any other mail address.
- Day 30: public site pages "How it works" (six stages with real screenshots, how a run can end, the four parts) and "Security" (what the design protects and, as plainly, what it does not), both written from the README and decisions D-010 to D-015.
- Day 29: the public site is now multi-page (hash routes): shared header, mobile menu and footer, and a Product page written from the real feature list with a limit stated next to every capability, the three step types, the CLI and portable journeys, and a "What it does not do" list. "Watch the demo" opens the home page at the video.
- Day 28: final read-through of the public page text; the public closing heading no longer says "Run JourneyLedger" when there is nothing to run there. Site ready for the owner to upload and publish.
- Day 27: public-site audit (phone to wide, keyboard, contrast, reduced motion, weight). Fixed a 13 px sideways scroll at 320 px in the "How it works" cards.
- Day 26: a "What it checks" section on the welcome page (journey result, visual change, accessibility scan, evidence, each with what it does not say) and a public next step: Watch the demo, with no contact detail.
- Day 25: a "Screens" section on the welcome page with four real captures of the app on the synthetic demo (Overview, Visual Changes, Accessibility, Reports): captions, alt text, lazy loading, a full-size link. Originals and provenance in [docs/images/day25](docs/images/day25/README.md).
- Day 24: page title and description, favicon, a 1200x630 social preview image, a 404 page, and `build:site --url` for absolute link-preview addresses. The five-day public-site plan is in [docs/ROADMAP.md](docs/ROADMAP.md).

## 0.3.0 - 2026-12-17 (third release candidate, local use only)

### Changed (Day 23)

- **One interface across the app:** shared page toolbar, short ids with copy, UTC timestamps, contextual help, tabs; "Journeys" and "Runs" used everywhere; a "Local workspace" footer; Settings left the sidebar (the route still works).
- **Projects** are a grid with a copy-URL button, the real journey count and **View journeys**. **Journeys** have search and a project filter, a step summary, the last result and a tidy run control; an unapproved target shows "Target not approved" with details on demand (still blocked).
- **Runs** reuse the Overview list and gain search and a result filter. **Visual Changes** shows real screenshot thumbnails in three tabs with real counts. **Accessibility** shows "Scan completed" neutrally with findings in labelled cells. **Reports** are document records with Preview and Download.
- **Demo video** re-recorded on the new screens (43.4 s, 1920×1080, 2.98 MB); the recorder now starts each chapter at the top of the page.
- `/api/visual` runs now include an additive `shots` array (artifact ids that already exist).

### Changed (Day 22)

- **Overview dashboard:** the page heading lines up with the content, a **New journey** button and a **Watch the demo** link replace the long "What works today" banner (its text moved into an expandable "What can it do?"), summary cards are compact and state their scope once ("Latest accessibility scan: 2 rules with violations"), recent runs are a scannable list with the journey result and the accessibility-scan state in separate columns, short run ids, UTC timestamps and Details links, and a "Needs attention" panel lists failed runs, missing screenshots and scan problems each in its own unit. The empty Visual changes card now explains baselines and offers **Review screenshots** (it approves nothing).
- **Welcome page:** two-column hero so the headline, actions and product scene fit one laptop screen; the scene pauses when off screen or in a hidden tab; the "Local backup" card was removed from the feature grid.
- **Demo video:** re-recorded with a dashboard chapter and a neural (Piper) voice, with WebVTT captions: 43.5 s, 3.0 MB.
- Theme tokens for type, spacing and motion added to `src/index.css`.

### Added (Day 21)

- **Welcome page** at `#/welcome` with a CSS 3D product scene, a real demo video player and the project's links; **redesigned theme** (warm white, blue/pink/coral accents, rounded panels, pill buttons) shared by the whole dashboard. `npm run demo:video` records and encodes the demo (43.5 s, 1920×1080 WebM with voice-over, 2.9 MB; `npm run demo:voiceover` re-adds the narration). See README and [docs/DEMO_VIDEO.md](docs/DEMO_VIDEO.md).
- Replaces the short-lived Day 20 three.js banner: the `three` dependency was removed again.

- 3D look: layered depth on every card and primary button, and a three.js scene on the Overview page (lazy-loaded, decorative, reduced-motion aware, skipped on phones). `npm run walkthrough:record` records a real screen video of the dashboard. New dependency: `three` (and `@types/three` for development).

### Added (Day 19)

- `npm run backup -- create | verify | restore`: an offline, cold backup of the data folder (store, screenshots, baselines, comparisons, reports) into a checksummed folder, and restore into a new folder only. `npm run recovery:drill` proves a full recovery on synthetic data and is a CI step. Guide: [docs/RECOVERY.md](docs/RECOVERY.md). No data schema or other format version changed.

## 0.2.0 - 2026-12-16 (second release candidate, local use only)

Everything since the 0.1.0 draft's target `81ba93e` (Days 11 to 18). The 0.1.0 draft is unchanged.

### Added (Day 18)

- `npm run workflow:check`: one real pass through import preview and apply, two CLI runs of the same saved journey, the dashboard comparison, the comparison export and the offline report; part of CI. See README, "Whole-workflow check".
- A compatibility table (README, "Compatibility and versions") and regression tests that old single-run report records still load and a malformed comparison record is refused.

### Fixed

- Generating a report failed on Windows with `EPERM` when the data folder was inside the repository and the app ran through `npm run dev` (the dev server watched the folder).

### Changed

- The project form lists the addresses the service can run and warns when a saved project cannot be run.
- The run page explains why "Compare run with baselines" is unavailable and has "Jump to" buttons for its sections.

### Added

- **Export comparison**: an explicit action on the compare page that packages the ordered pair of two runs as an offline report (HTML, Markdown, manifest, images named by run role), through `POST /api/reports/comparison`. See README, "Export a comparison".
- **Compare runs**: a read-only dashboard view for two finished runs of the same journey (`#/runs/compare?a=&b=`): step outcomes aligned by step id, side-by-side saved screenshots and accessibility summaries, with unknown context and incompatible scans stated instead of compared. See README, "Compare two runs".
- `npm run example:ci`: a runnable example that imports a committed journey file and runs it through the public CLI and API, saves a summary and diagnostics, and runs in CI. Guide: [docs/EXAMPLE_CI.md](docs/EXAMPLE_CI.md).
- Portable journey files: `journeys export`, `journeys import` (preview) and `journeys import --apply` in the CLI, with service endpoints that validate and atomically create one new journey; format in [docs/JOURNEY_FILE.md](docs/JOURNEY_FILE.md) with a synthetic example.
- A local command-line interface (`npm run --silent cli -- projects list | journeys list | run | status`, with `--json`, bounded waiting and documented exit codes); see README, "Command-line interface". The CI smoke test also exercises it.
- [GitHub Actions workflow](.github/workflows/ci.yml) running type check, lint, formatting, tests, build and a Chromium smoke test (`npm run smoke`); see README, "Continuous integration".
- [docs/USER_TESTING.md](docs/USER_TESTING.md): a pilot feedback session guide with a blank observation template.

## 0.1.0 - 2026-12-15 (first release candidate, local use only)

First tagged version. Everything below was built over ten separate daily milestones (see
[docs/PROGRESS.md](docs/PROGRESS.md)); nothing in this list is a placeholder.

### Added

- **Projects and journeys**: create and edit projects (a name and an approved local base URL)
  and journeys (ordered steps: Navigate, Click, Assert text) at a desktop or mobile-sized window.
- **Runner**: executes a saved journey in headless Chromium through Playwright, against
  loopback origins that the person starting the service approved. One run at a time, with
  time limits; a failed step skips the rest.
- **Run results**: per-step results saved with the project and journey as they were when the run
  started; survive refresh and restart; a run left unfinished by a crash becomes Interrupted.
- **Screenshot evidence**: one PNG per executed step, plus a failure screenshot.
- **Visual baselines and comparison**: baselines are created only by an explicit review and
  approval, are versioned, and are scoped by journey definition, step and viewport. Pixel
  comparison (pixelmatch) produces baseline, current and difference images.
- **Accessibility scan**: optional axe-core scan of the final page (main document, WCAG A and AA
  rule tags), reported separately from the journey result.
- **Evidence reports**: a ZIP with `index.html`, `report.md`, `manifest.json` and the images,
  built only from recorded data and viewable offline.
- **Demo**: a deterministic synthetic website, `npm run demo:seed`, `demo:theme` and `demo:a11y`
  switches, a step-by-step [demo guide](docs/DEMO.md) and [screenshots](docs/images/README.md).

### Verified

See [docs/VALIDATION.md](docs/VALIDATION.md) (Day 10): typecheck, lint, format, 323 tests, the
production build, `npm audit`, a clean `npm ci` checkout and a scripted run of the demo
workflow in real Chromium, on Windows 11 with Node 26.15.0.

### Known limitations

Chromium only; three step types; one run at a time; screenshots show the visible viewport only;
one accessibility scan per run, automated and partial; no deletion of projects, journeys or runs;
single user and single process; tested on one operating system. The full list is in the
[README](README.md#known-limitations).

### Data compatibility

Data file version 3. Versions 1 and 2 are still read, and the first save upgrades the file. There
is no earlier release, so no migration is needed. Keep a copy of your `data` folder before
updating.

### Licence

MIT, as in [LICENSE](LICENSE). The decision is still recorded as "proposed" in D-006 and needs the
owner's confirmation.

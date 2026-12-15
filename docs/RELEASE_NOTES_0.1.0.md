# JourneyLedger 0.1.0 (release candidate)

A local-first tool that runs short browser journeys against a local website and keeps the
**functional result**, **screenshots**, **visual comparison against baselines you approved** and
**an automated accessibility scan** as separate, honest outcomes, then exports an offline
evidence report. Single user, one computer, loopback only.

> Prerelease. Built and verified on Windows 11 with Node 26.15.0 only. Not a hosted service.

## What it can do

- Create a project and ordered journeys (Navigate, Click, Assert text) at a desktop or mobile-sized window.
- Run a journey in headless Chromium and see each step's result and screenshot.
- Review and explicitly approve a screenshot as a baseline; compare later runs to it and see
  baseline, current and difference images. A functional pass can coexist with visual changes.
- Tick "Include accessibility scan" to get one axe-core scan of the final page.
- Export a run as a ZIP report (HTML + Markdown + images) that opens with no network and no app.
- Restart without losing history.

## Run it

```powershell
git clone https://github.com/rafsancoder/journey-ledger.git
cd journey-ledger
npm ci
npm run browser:install
npm run dev
```

Open <http://127.0.0.1:5173>. In a second terminal, `npm run demo:seed` adds the demo project.
The [demo guide](docs/DEMO.md) takes 3 to 5 minutes.

## What was verified

Typecheck, lint, formatting, 323 automated tests, the production build and `npm audit`
(0 vulnerabilities); a clean checkout installed with `npm ci` from the lockfile and its own
checks; the demo workflow driven through the real interface in Chromium 160 (run, approve
baselines, unchanged comparison, controlled change, scan, report, offline report, restart).
Exact commands and results: [docs/VALIDATION.md](docs/VALIDATION.md).

## Limitations that matter

- Tested only on Windows 11, Node 26.15.0, Chromium 160 (headless). macOS, Linux, Firefox, Safari,
  real phones and screen readers are not tested.
- Pixel comparison is sensitive to rendering differences between computers; a match does not
  prove a page is correct. The accessibility scan is automated, covers the main document of the
  final page only and is not a WCAG audit.
- Three step types, one run at a time, visible-viewport screenshots, no cancel, no deletion of
  projects, journeys or runs, no Git commit linking in reports.
- If saving a finished run fails for about 8 seconds, the run shows "Running" until restart.
- No CI is configured in this repository.

## Data compatibility

Data file version 3 (reads 1 and 2; the first save upgrades). Copy your `data` folder before
updating.

## Licence

MIT (see `LICENSE`); the licence decision is still marked "proposed" and awaits the owner's confirmation.

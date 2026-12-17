# Day 25 screenshots (public site gallery)

Real captures of JourneyLedger 0.3.0 at **1440 × 900** (viewport only, not full page), taken on
**2026-12-17** with Playwright driving headless Chromium 160 on Windows 11. Nothing was edited,
annotated or composed after capture. They show the **synthetic demo site only**: no real
application, account or personal data.

How they were made: an isolated stack (temporary data folder, free loopback ports, one approved
origin), `seedDemo` (the same four journeys as `npm run demo:seed`), then through the API: a run with
the demo's default look, an approved baseline from it, a failing run, an accessibility-page run with
the scan, the demo look changed, a run with the scan, a comparison with the baseline, and a report. The
capture script is not part of the repository.

| File                         | Shows                                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `overview-desktop.png`       | Overview: summary cards, recent runs with journey result and scan in separate columns     |
| `visual-changes-desktop.png` | Visual Changes: saved screenshots per run with their review state (one changed)           |
| `accessibility-desktop.png`  | Accessibility: "Scan completed" with rules with violations and node entries counted apart |
| `reports-desktop.png`        | Reports: one ready report with Preview, Download and Open the run                         |

The public site uses JPEG copies of the same four captures (quality 82, taken in the same run) in
`public/media/gallery/`, to keep the page light. Run ids and times differ between runs of the capture.

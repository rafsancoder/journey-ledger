# Screenshots in the documentation

These five images are real captures of JourneyLedger 0.1.0 running on a development computer,
taken on **2026-12-15** with Playwright driving headless Chromium 160.0.8195.19 (Windows 11,
1280 px wide window). They show the **synthetic demo site only** (no real application, account
or personal data). Nothing was edited, annotated or composed after capture.

How they were produced: an isolated, empty data file; `npm run demo:seed`; then the steps of
[../DEMO.md](../DEMO.md) performed through the real web interface (one run with the demo's
default look, an approved baseline, an unchanged run and comparison, `npm run demo:theme --
changed`, a changed run and comparison, a report). The capture script itself drove the same
buttons a person would press; it is not part of the repository.

| File                                            | Shows                                                                                                                                                                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-run-results.png`                            | A finished run: Passed, step results, the first screenshot (taken after step 1)                                                                                                                                                                               |
| `02-functional-pass-visual-change.png`          | The same journey after the demo's look changed: functional checks passed **and** two visual changes (6,574 of 1,024,000 pixels), step 2 still unreviewed                                                                                                      |
| `03-comparison-baseline-current-difference.png` | Baseline v1, the current screenshot and the generated difference image                                                                                                                                                                                        |
| `04-accessibility-findings.png`                 | The scan of that run: what was scanned, the profile, and the counts (3 rules with violations, 13 passed, 50 not applicable)                                                                                                                                   |
| `05-exported-report-offline.png`                | `index.html` from the extracted report ZIP opened from disk with the network blocked and JourneyLedger stopped                                                                                                                                                |
| `06-compare-runs.png`                           | **Compare runs** (Day 16): two real saved runs of one journey (Run A passed, Run B failed after a controlled change to step 3's expected text), the step outcomes, both runs' own screenshots and the accessibility summaries (page captured at 1280 px wide) |
| `07-comparison-report-offline.png`              | **Export comparison** (Day 17): `index.html` from an extracted comparison package opened from disk with the browser offline and the application stopped (Run A passed, Run B failed after a controlled change to step 3's expected text; synthetic demo data) |

The pixel counts and dates are from that one demonstration run; a different computer may give
slightly different numbers (see the README limitations).

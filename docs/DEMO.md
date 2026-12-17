# Demo guide (3 to 5 minutes)

A repeatable walk through the whole workflow using the bundled **synthetic demo website**. It
uses its own data file, so your real projects, runs, baselines and reports are never touched.
Everything here was run through the real interface; the expected observations are what was seen.

Tested on Windows 11, Node 26.15.0, npm 11.21.3, Chromium 160.0.8195.19 (Playwright 1.66.0).
Commands are PowerShell. Pixel counts may differ slightly on another computer.

## Set up (once, about 1 minute)

```powershell
npm ci
npm run browser:install
```

Terminal 1, from the repository folder (the second line makes the demo use its own data file):

```powershell
$env:JOURNEYLEDGER_DATA_FILE = "data/demo/journeyledger.json"
npm run dev
```

Terminal 2, from the repository folder:

```powershell
npm run demo:seed
```

`demo:seed` adds the project "JourneyLedger demo site" and four journeys. Open
<http://127.0.0.1:5173>.

## The walk-through

The journey used throughout is **"Demo: accessibility page (steps pass, scan finds problems)"**:
Navigate to `/a11y`, Click the start button, Assert the status text "Task complete".

| #   | Do this                                                                                                                             | Expect                                                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Journeys**: find that journey (3 steps, "Not run").                                                                               | The sample project and journey exist.                                                                                                                                                                                                                                             |
| 2   | Tick **Include accessibility scan**, press **Run journey**.                                                                         | The run page updates itself, then shows **Passed: All 3 steps succeeded**. Each step has a screenshot. ![run](images/01-run-results.png)                                                                                                                                          |
| 3   | Scroll to **Accessibility scan**.                                                                                                   | **Scan completed**, with **2 rules with violations** (the demo page is deliberately flawed). The journey still **Passed**: a scan never changes a step result.                                                                                                                    |
| 4   | Scroll to **Visual comparison**.                                                                                                    | "Functional checks passed · visual review incomplete (**3 of 3 unreviewed**)". Nothing has been checked visually, and it does not say "passed".                                                                                                                                   |
| 5   | **Review to approve as baseline** for step 1, read the review, press **Approve as baseline**. Repeat for step 3.                    | "Baseline approved." Active baseline v1. (Step 2 stays unreviewed on purpose.)                                                                                                                                                                                                    |
| 6   | **Journeys**, run it again (scan optional), then **Compare run with baselines**.                                                    | "2 matched · 1 unreviewed": the screenshots are identical to the approved baselines under the comparison settings.                                                                                                                                                                |
| 7   | In a third terminal: `npm run demo:theme -- changed`. Run the journey again **with the scan**, then **Compare run with baselines**. | The functional result is still **Passed**, but "visual changes detected (2 screenshots)": **6574 of 1024000 pixels differ (0.64%)**. A functional pass and a visual change coexist. ![change](images/02-functional-pass-visual-change.png)                                        |
| 8   | Press **View comparison** on step 1.                                                                                                | Baseline v1, the current image and a difference image (red = counted difference). The page says a change is not necessarily a bug. ![comparison](images/03-comparison-baseline-current-difference.png)                                                                            |
| 9   | On the run page press **See findings** (or open **Accessibility**).                                                                 | Scan completed, **3 rules with violations** (the two deliberate problems plus a colour-contrast rule that the changed look introduced), listed with the affected elements. The page says an automated scan is not a WCAG audit. ![findings](images/04-accessibility-findings.png) |
| 10  | On the run page press **Generate report**, then **Download report package (.zip)**.                                                 | A report page ("Ready", 7 images). Generating did not run anything again.                                                                                                                                                                                                         |
| 11  | Extract the whole ZIP into a folder. Stop JourneyLedger (Ctrl+C in terminal 1). Open `index.html`.                                  | The report opens from disk with its images, no network and no running app: results summary with four separate results, steps, screenshots, the baseline version used, the scan, provenance and limitations. ![report](images/05-exported-report-offline.png)                      |

Also visible in the report: the revision of the _tested app_ is "Unknown" and the report's
revisions are labelled separately; those facts are not recorded, so they are not invented.

What is **not** in the demo: typing into fields, logins, mobile and desktop in one run, cross-browser
checks, per-page scans, PDF or sharing.

## Put the demo back to its starting state

The demo site's look and its `/a11y` page live in the demo site's memory only:

```powershell
npm run demo:theme -- default
npm run demo:a11y -- broken
```

(Restarting `npm run dev` also resets both.) To start the _data_ over, stop the app and delete
only the demo data folder:

```powershell
Remove-Item -Recurse -Force data/demo
```

Your own data is in `data/journeyledger.json` and `data/artifacts`, `data/reports`, which this
never touches. Close the terminal (or run `Remove-Item Env:JOURNEYLEDGER_DATA_FILE`) before
returning to your own data.

## If something differs

See the troubleshooting table in the [README](../README.md#troubleshooting). A "Chromium could not be
started" error means `npm run browser:install` has not been run; a "visual change" on the
_first_ comparison means the demo look is still `changed` (run `npm run demo:theme -- default`).

# JourneyLedger

A local-first visual QA and user-journey evidence tool for small development teams.

> **Status: version 0.3.0, a third release candidate for local use and portfolio
> demonstration** (see the release notes in [docs/RELEASE_NOTES_0.3.0.md](docs/RELEASE_NOTES_0.3.0.md)). It is a single-user tool that runs on your own computer against local
> websites. It is not a hosted service, has not been used by anyone else, and has had no
> security review beyond the checks in [docs/VALIDATION.md](docs/VALIDATION.md). Changes are
> listed in [CHANGELOG.md](CHANGELOG.md).

## What it is for

When a web page changes, "did the test pass?" is not the only question. A checkout journey can
still **pass** every functional check while a button turned the wrong colour or a form lost its
label. JourneyLedger records one ordered **journey** (open a page, click, check some text),
runs it in headless Chromium, and keeps four things **separate** instead of one green tick:

1. **Functional result**: did every step do what it was told (Passed, Failed, Error, Interrupted)?
2. **Screenshot evidence**: was a picture saved for each step, or is some missing?
3. **Visual comparison**: does a screenshot differ from a baseline **you approved yourself**?
4. **Accessibility scan**: what did one automated axe-core scan of the final page find?

Then it exports a self-contained evidence report (HTML + Markdown + images in a ZIP) that opens
without the app. It suits a student or small team that wants a lightweight, local record of
what a journey looked like on a given day, and it is **not** a replacement for Playwright Test,
Argos or Chromatic (see [docs/DECISIONS.md](docs/DECISIONS.md), D-001).

**Example.** The bundled demo page passes its three steps. After its look is changed, the same
journey still passes, yet two screenshots differ from the approved baseline (6,574 of 1,024,000
pixels in the recorded demo) and the accessibility scan reports a new colour-contrast problem.
The run page, the comparison page and the report each show that, without calling the run
"passed" overall.

![A passing run with a visual change](docs/images/02-functional-pass-visual-change.png)

More screenshots, taken from the running app, are listed in
[docs/images/README.md](docs/images/README.md). A 3 to 5 minute walk-through with exact commands
is in [docs/DEMO.md](docs/DEMO.md). To get feedback from another person, use [docs/USER_TESTING.md](docs/USER_TESTING.md).

## Goal and non-goals

Define simple browser journeys, run them with Playwright, compare screenshots against
explicitly approved baselines, run axe-core accessibility checks and produce local HTML/Markdown
evidence reports. Not built: accounts, hosting, a database, CI integration, cross-browser runs,
test scheduling, and links from a report to the tested application's Git commit (see Known limitations).

## What works today (version 0.3.0)

| Area               | Status                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| Projects           | **Works.** List, create, edit. No delete.                                      |
| Test journeys      | **Works.** List, create, edit; add, remove and reorder steps.                  |
| Running journeys   | **Works.** "Run journey" executes the saved steps in headless Chromium.        |
| Run results        | **Works.** Saved per step; survive refresh and restart; Runs page + detail.    |
| Demo website       | **Works.** `npm run demo`; example journeys via `npm run demo:seed`.           |
| Overview dashboard | **Works.** Real project, journey and run counts.                               |
| Screenshots        | **Works.** One PNG per executed step; view, open and download on the run page. |
| Visual baselines   | **Works.** Explicit approval, versions, replace; nothing is approved for you.  |
| Visual comparison  | **Works.** Pixel comparison of saved PNGs; baseline, current and difference.   |
| Accessibility scan | **Works.** Optional axe-core scan of the final page state; findings page.      |
| Reports            | **Works.** One run, or the ordered pair of two runs; preview; download a ZIP.  |
| Compare runs       | **Works.** Read-only page for two finished runs of one journey (Day 16).       |
| Journey files      | **Works.** Portable export, import preview and apply (CLI and API, Day 14).    |
| CLI                | **Works.** `projects`, `journeys`, `run`, `status` with exit codes (Day 13).   |
| Settings           | **Not available.**                                                             |

A journey that was never run shows "Not run". A run ends as one of: **Passed**, **Failed**
(a step did not succeed), **Error** (the run could not be completed: browser would not
start, base URL unreachable, time limit reached), or **Interrupted** (the application
stopped during the run). Steps after a failure are shown as **Skipped**.

### Step types (the only three)

| Step        | Fields                                     | Meaning                                     |
| ----------- | ------------------------------------------ | ------------------------------------------- |
| Navigate    | `path`, e.g. `/checkout`                   | Go to the project's base URL plus this path |
| Click       | `selector`, e.g. `#buy`, `[data-test="x"]` | Click one element                           |
| Assert text | `selector` and `expectedText` (exact text) | The element's text must contain the text    |

Steps are plain data. JourneyLedger never accepts JavaScript, shell commands, regular
expressions or Playwright selector engines (`xpath=`, `text=`, ...) as steps.

How the runner treats them:

- **Navigate** resolves the path against the project's base URL, checks the result is still
  on the approved origin, loads it and waits for the page `load` event (10 s). An HTTP
  status of 400 or more, or a connection failure, fails the step.
- **Click** uses Playwright's actionability checks (visible, stable, enabled, not covered)
  and waits up to 5 s. It never forces a click. A selector matching several elements fails
  instead of clicking the first.
- **Assert text** re-reads the element until its text **contains** the expected text or 5 s
  pass. The comparison is literal and case-sensitive, with no regular expression and no
  whitespace normalisation (the element's raw `textContent` is used). So a message that
  appears shortly after a click is waited for.

## Requirements

- Node.js `^22.18.0 || ^24.0.0 || >=26.0.0` (the service runs `.ts` files directly using
  Node's type stripping; developed on 26.15.0)
- npm 10+ (developed on 11.21.3)
- Git

## Getting started

**Quick start** (clone, install once, start with the demo included):

```powershell
git clone https://github.com/rafsancoder/journey-ledger.git
cd journey-ledger
npm run setup        # npm ci + downloads Chromium (about 1 GB on disk), once
npm run quickstart   # starts everything, adds the demo project and four example journeys, prints the address to open
```

The same steps one by one, without the demo examples:

```powershell
npm ci                    # installs exactly what package-lock.json says (use npm install only to change dependencies)
npm run browser:install   # one-time: downloads Chromium for Playwright (about 1 GB on disk)
npm run dev               # starts the service, the demo website AND the web app
```

If a port is already in use, `npm run dev` and `npm run quickstart` say which one and what to do (an earlier
start still open is the usual cause). The web app's port can be changed with `JOURNEYLEDGER_WEB_PORT`.

Then open <http://127.0.0.1:5173>. All three processes bind to loopback (`127.0.0.1`) only.
Press Ctrl+C once to stop them all. If you skip the browser install, a run ends as an
**Error** with the message "Chromium could not be started. Install it with
`npx playwright install chromium`." (nothing else breaks).

| Command                   | What it does                                                            |
| ------------------------- | ----------------------------------------------------------------------- |
| `npm run setup`           | `npm ci` and the one-time Chromium download                             |
| `npm run quickstart`      | `npm run dev` plus the demo project and its four journeys               |
| `npm run dev`             | Service (127.0.0.1:8787) + demo site (127.0.0.1:4180) + web app (:5173) |
| `npm run server`          | Only the local service                                                  |
| `npm run demo`            | Only the demo website                                                   |
| `npm run demo:seed`       | Add the demo project and four example journeys (service must run)       |
| `npm run demo:theme -- X` | Switch the running demo site's look: `changed` or `default`             |
| `npm run demo:a11y -- X`  | Switch the demo's `/a11y` page: `broken` or `fixed`                     |
| `npm run dev:web`         | Only the web app (it will show "cannot reach the service")              |
| `npm run browser:install` | Download Chromium for Playwright                                        |
| `npm run check`           | typecheck + lint + format check + tests (runs real Chromium)            |
| `npm run build`           | Typecheck, then production build                                        |

### Try it (about two minutes)

1. With `npm run dev` running, in a second terminal: `npm run demo:seed`. It adds a project
   "JourneyLedger demo site" and four journeys (desktop pass, mobile pass, mobile fail, accessibility page).
   Running it again adds nothing twice, and it never changes records you created yourself.
2. Open **Journeys**. Press **Run journey** on "Demo: start task (should pass)". You
   land on the result page, which updates by itself: three steps, all **Passed**. Step 3
   takes about a second because the demo page changes its message 600 ms after the click
   and the assertion waits for it.
3. Run "Demo: wrong expected text (should fail)". Step 3 **Failed** after 5 s, showing the
   expected text and what the page actually said; step 4 is **Skipped**.
4. Run "Demo: start task on mobile (should pass)". Same steps, a 390×844 window: its images
   are narrow phone-shaped pictures. Desktop and mobile are two separate runs.
5. Scroll each run page: every step shows its screenshot. Press **Open original** for the
   full-size PNG or **Download PNG** to save it. The failing run's step 3 shows a **Failure
   screenshot** and step 4 (skipped) has none.
6. Open **Runs**, refresh, or stop and restart `npm run dev`: all results and images are
   still there. Edit a journey afterwards and the old results keep the steps they ran.

To test your own app instead: create a project whose base URL is an **approved target**
(below), create a journey, and press Run journey.

### Screenshot evidence

**When a screenshot is taken.** After every step that **succeeds**, and once, as a
best-effort picture, after a step that **fails**. Skipped steps get none, and a failing last
step gets one image, not two. Each run has one viewport (desktop 1280×800 or mobile
390×844); to compare, run two journeys. The picture is taken of the page exactly as it is,
in the same browser window: the runner never reloads the page, repeats the failed click or
waits for a failed assertion to become true, because that would no longer show the failure.

**Capture profile** (recorded with every run and shown under "Capture settings and
environment"): PNG; the visible viewport only, not the whole scrollable page; one image
pixel per CSS pixel; text caret hidden; animations left running (nothing is fast-forwarded,
no element is hidden or changed); at most 3 s per screenshot, and never more than the run's
remaining time. No fixed sleeps and no waiting for the network to go quiet: a screenshot is
taken as soon as the step's own completion condition is met.

**Result and evidence are separate.** The run's status (Passed, Failed, ...) comes only
from the steps. A screenshot that cannot be saved never changes it: a passed step stays
passed and a failed step keeps its original error. Instead the run page and the run list say,
for example, **"Passed · screenshots incomplete (2 of 3)"**, and the step shows why ("no space
left on device", "the run time limit was reached", ...).

**Why a failed run may have no failure screenshot.** The picture is skipped, never forced,
when the run time limit has expired or is nearly gone (under 0.3 s left), the page or browser
has crashed or closed, or the screenshot itself failed or timed out. A step cut off by the
run time limit gets no picture. Shutdown is never delayed to take one.

**Where it is stored.** Images are PNG files in `data/artifacts/<run id>/<artifact id>.png`
(next to the data file; git-ignored). The JSON store holds only metadata, never image data:
artifact id, run and step ids, kind (`after-step` or `failure`), status, time, real pixel
size read from the file, page address, duration and, if missing, the reason. Per run it also
records the viewport, device scale factor, browser name and version, Playwright version,
operating system, locale, time zone, colour scheme, the capture settings and the
JourneyLedger revision. The **tested application's revision is always "unknown"**: nothing
reliable provides it, and JourneyLedger's own commit says nothing about the site tested.
Older runs from Day 4 have no screenshots and are shown as "Screenshots were not captured
for this run." (not as damaged). Images of runs that are no longer kept are deleted with them.

**A screenshot alone is not a visual check.** It is only compared with something after you
approve a baseline and ask for a comparison (next section). Screenshots are not guaranteed to
be pixel-identical on another computer, browser version or font set.

### Visual baselines and comparison (Day 6)

**What a baseline is.** A screenshot you looked at and explicitly approved as "this is what
the page should look like" for one step of one journey at one viewport. Nothing becomes a
baseline automatically: not a passing run, not a first run, not a comparison. The button is
**Review to approve as baseline** on a run page; it opens a review panel (the image, project,
journey, step, viewport, capture conditions, and whether it is the first baseline or replaces
version N) and only **Approve as baseline** saves it. There are no accounts, so JourneyLedger
records **when** it was approved and an optional note, but **not who** approved it.

**What can be approved** (checked again by the service, whatever the page showed): the run
finished and **passed**; the step passed; the image is that step's successful **after-step**
screenshot and belongs to that run and step; the PNG exists, is valid and has the run's
viewport size; and the capture conditions were fully recorded. Failure screenshots and files
that are missing or damaged are refused with a reason.

**Matching scope.** A baseline applies to the same project, journey, step, viewport **and
execution definition**. The definition is the ordered executable steps with their inputs
(path, selector, expected text), the viewport and the project's address, taken from the
**saved run**, not from the journey as you have edited it since. Renaming a journey or
editing descriptions does not change it. **Changing a step's selector, text or path, adding,
removing or reordering steps, or changing the project's address does**: the old baselines
then no longer apply and every screenshot of the new definition is "Unreviewed" until you
approve it. Reason: an edited journey may reach a different state, so an old picture would be
the wrong reference. Another viewport is never used as a fallback.

**Capture conditions must agree** before two images are compared: viewport size, device scale
factor, capture settings, browser and its **major** version, operating system family and
architecture, locale, time zone and colour scheme. If any of that was not recorded, or they
differ, the result is **Not comparable**, with the reason, instead of a guess. (A different
minor browser build or OS release is allowed and noted.) The tested application's own
revision is not part of matching: a change in the application is what the comparison exists
to detect.

**Versions.** Approving a replacement creates **version 2** (3, ...); older versions and their
images are kept, and each version records its source run, step and screenshot, approval time,
capture conditions and note. If someone else approved in the meantime, you get a conflict
message and nothing is overwritten. A baseline keeps **its own copy** of the image, so it
survives the clean-up of old runs.

**Comparing.** **Compare run with baselines** (or **Compare with baseline** per step) only
reads two PNG files that already exist: it starts no browser, takes no new screenshot, changes
no image and approves nothing. Every comparison is saved as a new record with the exact
baseline version used, the settings, the counts and a difference image, and is **never
rewritten**: reopen it any time from **Visual Changes** and it shows the same result and the
same baseline version, even after newer baselines exist. Images are never resized, cropped or
stretched; different sizes are reported as **Not comparable**. The baseline's own source
screenshot is not compared with itself.

**Result states.** Functional status stays as it was; the visual state is separate:
**Unreviewed** (no baseline for this scope), **Matched** ("matched within the configured
tolerance"), **Visual change detected**, **Not comparable** (sizes or capture conditions
differ), **Comparison error** (a file is missing, damaged or could not be saved) and **Not
compared**. A run is only called matched when **every** eligible screenshot matched; the run
page shows coverage, e.g. "Functional checks passed · visual changes detected" or "Coverage: 3
screenshots eligible · 2 matched · 1 unreviewed".

**Settings** (recorded with each result together with the library versions): pixelmatch 8.0.0
and pngjs 7.0.0, per-pixel **sensitivity 0.1**, anti-aliasing differences **ignored**, and **0
differing pixels allowed**. Sensitivity is how different one pixel must be to count; the
allowed count is how many counted pixels still pass. They are separate and these values are
starting points, not universal ones. The percentage is differing pixels divided by width ×
height. There are no sliders, ignore regions or masks.

**A visual change is not necessarily a bug**: it may be an intended redesign (approve it as a
new baseline) or noise. A match is not proof the page is correct either. Common sources of
noise are fonts and text rendering that differ between machines, browser updates, display
scaling, animations or content still changing when the screenshot was taken (for example a
picture taken right after a click, before the page settles), time-dependent text and
anti-aliasing. JourneyLedger does not disable animations or retake pictures to hide this.

**Try it (about three minutes).** With `npm run dev` and `npm run demo:seed` done:

1. Run "Demo: start task (should pass)" and open the run page. Under **Visual comparison**
   every screenshot is **Unreviewed**. Press **Review to approve as baseline** on steps 1 and
   3, check the picture, **Approve as baseline** (v1).
2. Run the journey again and press **Compare run with baselines**: steps 1 and 3 are
   **Matched** (step 2, a picture taken mid-change, is Unreviewed unless you approve it too).
3. In a second terminal: `npm run demo:theme -- changed` (the button and heading colours
   change; every selector and text stays the same). Run the journey again, compare: the run
   still says "Functional checks passed", and steps 1 and 3 say **Visual change detected**.
   Press **View comparison** for baseline, current and difference images.
4. If the change is intended: on the comparison page press **Review to approve as new
   baseline version** (v2). Run again and compare: **Matched** against v2.
5. Reopen the first comparison from **Visual Changes**: it still reports "changed" against v1.
6. `npm run demo:theme -- default` restores the normal page (it is also the default whenever
   the demo site starts; `JOURNEYLEDGER_DEMO_THEME=changed npm run demo` starts it changed).

### Accessibility scanning (Day 7)

**What it is.** One automated [axe-core](https://github.com/dequelabs/axe-core) scan of the
**main document** of the page the journey ended on. It is evidence about that one state: not a
WCAG audit, not a certification, not a score, and not a statement about the rest of the site.

**Turning it on.** It is **off by default**. On Journeys, tick **Include accessibility
scan** beside **Run journey** (the choice applies to that run only). On a run that was not
scanned, press **New run with accessibility scan**: a new run is made and the old one is never
changed. The choice is saved with the run when it starts and cannot change afterwards. Over the
API: `POST /api/runs` with `{"journeyId": "...", "accessibility": true}` (a real boolean; any
other value is refused with 400). Nothing else about the scan (profile, scope, time budget) can
be chosen by a request.

**When and where it runs.** Once, **after every step has succeeded** and after the last step's
screenshot attempt, **inside the same browser, before it is closed**. It analyses the live page
the journey reached. It never scans a PNG, never reopens a URL later and never crawls. If a step
fails, or the run cannot finish, the scan is recorded as **Skipped** with the reason. If the
screenshot failed but the page is fine, the scan still runs. The run stays active until the scan
and the clean-up have finished. The final screenshot is shown as _nearby_ visual context only:
its capture time is separate from the scan time.

**Rule profile** (`ACCESSIBILITY_PROFILE` in `shared/accessibility.ts`, recorded in every
scan): the axe-core rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`
(all five are present in the installed axe-core 4.14.1). Best-practice and experimental rules
are **not** included. No rule is disabled and no element is excluded. Iframe contents are
**not** scanned (the engine is told not to enter them).

**What you see.** Under **Accessibility** there is a list of scanned runs and, per run, a
findings page with four separate categories:

- **Violations**: rules the engine found failing, with the affected elements.
- **Needs review**: the engine's _incomplete_ results. It could not decide; a person must
  look. They are neither passes nor failures, and "needs review" is not the same thing as a
  timeout or an interrupted scan.
- **Passed** and **Not applicable**: rule names only.

For each rule: title, rule id, impact (or "Not specified"), tags, a documentation link
(only `https://dequeuniversity.com`, otherwise no link), and each element's selector, HTML
snippet (shown as text) and the engine's explanation. Counts are given as **rules** and as
**node entries**; the same element can be listed under several rules, so entries are not unique
elements (distinct targets are also shown). A scan with no violations says "No automated
violations detected in this scanned state" and nothing more.

**Reproducing a finding.** Open the run's page URL (shown on the findings page) at the recorded
viewport in your own browser, reach the same state by the same steps, and run axe-core or the
browser's accessibility tools on the target selector shown. Findings are historical evidence:
after you fix the page, make a **new run**; the old scan keeps its original findings.

**Time and failures.** The scan gets up to 10 s (`JOURNEYLEDGER_ACCESSIBILITY_TIMEOUT_MS`),
cut down to what is left of the run's own limit minus a clean-up reserve; it can never extend
the run limit. With too little time left it is **Skipped**. If it runs out of time the page is
**closed** so the browser really stops working, and it is recorded as **Timed out**. A scanner
exception is **Scan failed**. If the application stops during a scan, the next start records it
as **Interrupted**. None of these ever shows as "zero violations", and none changes a step
result: a journey can pass while its scan fails, and a scan with violations leaves a passed
journey passed.

**Try the failing and corrected demo** (about two minutes). The demo site has a second page,
`/a11y`, with the same button and status text plus two deliberate problems (a text input with
no label and a button with no accessible name). With `npm run dev` and `npm run demo:seed`:

1. On Journeys find "Demo: accessibility page", tick **Include accessibility scan**,
   press **Run journey**. The steps pass; open **Accessibility** and the run: two rules with
   violations (`label` on `input`, `button-name` on `.icon`).
2. `npm run demo:a11y -- fixed` corrects the page (`-- broken` restores the problems; the demo
   site also starts "broken" by default, or set `JOURNEYLEDGER_DEMO_A11Y=fixed`).
3. Run the same journey again with the scan ticked: those two violations are gone (and the
   page makes no claim beyond that).
4. Reopen the first scan from **Accessibility**: its two findings are unchanged.

**Limits.** Automated checks find only part of what matters; keyboard use, screen-reader use,
reading order, content quality and many contrast cases need a person. Only the main document at
the final state is checked; dialogs that were not open, other pages and iframes are not. The
engine runs in the page's own JavaScript world, so a hostile page could interfere with it (this
tool is for pages you run locally). See D-023 to D-026 in [docs/DECISIONS.md](docs/DECISIONS.md).

### Compare two runs (Day 16)

**Where:** **Runs**, then **Compare runs** (or **Compare with another run** on a finished run's page, which preselects it as Run A). The address keeps your choice: `#/runs/compare?a=<run id>&b=<run id>`, so a refresh or a copied link shows the same pair. The page only reads saved records: opening it, swapping the runs or choosing a step never starts a run, approves a baseline, captures a screenshot or creates a record.

**Which runs:** two different runs of the **same saved journey** in the same project, both finished (passed, failed, error or interrupted; a run still in progress is refused). A journey imported from a file is a new journey, so it is not compared with its source. "Run A" and "Run B" are only the two you pick: neither is a baseline. The word _baseline_ is reserved for an image you explicitly approved.

**What it compares (from each run's own saved snapshot, never the journey as it is now):**

- _Each run:_ result, time, viewport, step counts, recorded duration (an observation of one run, not a speed verdict).
- _Definition:_ the same saved address, viewport and step actions as the visual-baseline matching uses (`shared/visual.ts`); name or description changes are listed as not affecting execution.
- _Context:_ browser, Playwright, operating system, locale, time zone, colour scheme, screenshot settings. A field recorded in only one run, or in neither, is **unknown**, not "same". The tested application's version is never recorded and is always shown as not recorded.
- _Steps:_ matched by their stable **step id**, never by position or name. A matching id is not taken as unchanged: the recorded action is compared too, so each step is _same_, _definition changed_, _moved_, or _only in A / only in B_. Outcomes are _passed_, _failed_, _skipped_, _not reached_, _not present in this run_ and _outcome unavailable_, kept apart. "Passed in A; failed in B" says the outcomes differ, not why. If ids are missing or duplicated the lists are shown separately.
- _Screenshots:_ for the selected step only, each run's own saved image (with capture time and size, and "Failure screenshot" where it is one). Missing or unloadable images are stated, never replaced. This is **not** the baseline comparison: no pixel difference is calculated here, and each run's comparison with its own approved baseline stays on its details page.
- _Accessibility:_ each run's recorded scan state and counts. A run without a scan is "not scanned", and a skipped, timed-out or failed scan has no counts: neither is zero findings. Violations and "needs review" are separate. Counts are subtracted only when both scans completed with the same engine version, rule profile, scope, viewport and journey step and the same executable definition; otherwise the two summaries are shown separately with the reason. Entry counts are not compared if a scan did not keep every finding. The page never says "fixed" or "new": a lower number does not show that a problem was fixed.

**Limits (this version):** two runs, side by side only; no calculated image difference; no comparison across journeys or with imported copies; the cause of a difference is not determined; an active run cannot be selected.

![Compare runs](docs/images/06-compare-runs.png)

### Export a comparison (Day 17)

**Where:** on **Compare runs** (`#/runs/compare`), the **Export comparison** button under the comparison. It is enabled only for an eligible pair (two different finished runs of the same saved journey). The pair is captured when you press the button and sent as the two explicit ids; the message and the report belong to that pair even if you change the selection while it is packaging. The export is a new report (existing ones are never changed) listed under **Reports**, opened with **Open the report** and downloaded as a `.zip`. If the service does not confirm the result (connection lost) the page says it is _unconfirmed_, names the pair and does not retry; check **Reports** before exporting again.

**Which runs:** exactly the pairs the compare page accepts. The service re-checks the pair from its own saved records (distinct, same project and journey, finished) and ignores anything else in the request.

**What the ZIP contains:** `index.html` (static, no script, works offline), `report.md` (same content), `manifest.json` (the ordered pair, definition fingerprints, and for every screenshot its run, step, artifact id, capture phase and packaged path), and `assets/` with the saved PNGs, named `a-NNN-*` for Run A and `b-NNN-*` for Run B so identical step ids or file names never collide. All three outputs come from one frozen comparison model that is the same code as the dashboard's. Extract the whole ZIP and keep the files together; no internet or JourneyLedger is needed (documentation links, if any, are labelled external).

**Before you share it, review:** project, journey and run identifiers; run times, results and failure messages; step selectors, paths and expected text; the target address; browser, OS, locale and time zone; accessibility counts; and the saved screenshots of both runs (they show whatever the page showed). Nothing is redacted. Internal storage paths are not included.

**Evidence gaps and unknowns:** a recorded image whose file is missing or unusable is listed prominently as a gap (the report is still produced, marked "evidence incomplete"), never replaced by another image. A screenshot reference that belongs to the other run is an integrity error and nothing is exported. Context values missing from the saved runs stay _unknown_; the tested application's version is always _not recorded_. A skipped, failed or missing scan has no counts (not zero), and counts are subtracted only for compatible completed scans.

**Not in the export (dashboard-only):** the run pages, full accessibility findings, each run's approved-baseline comparisons and any pixel difference. No percentage is calculated or copied.

**Limits:** 200 images and 150 MB for both runs together (over that, nothing is exported); one report is built at a time; at most 200 reports; a failed build publishes no download.

![Comparison report opened offline](docs/images/07-comparison-report-offline.png)

### Evidence reports (Day 8)

A report is **one run's recorded evidence, frozen at the moment you generate it**, written as a
package you can download, extract and open without JourneyLedger. Generating it only _reads_ what
is already saved: it never runs the journey again, captures a screenshot, compares images, scans
a page or approves a baseline.

**Which runs.** Any finished run: **passed, failed, error or interrupted** (a failed run often has
the most useful evidence). A run that is still in progress, or whose clean-up has not finished,
is refused (409 `run_active`).

**Generate, preview, download.**

1. Open **Runs**, open a finished run, press **Generate report** (or open **Reports** later).
2. The report page shows a state (**Ready**, **Ready, evidence incomplete** or **Package
   missing**), a sandboxed preview of the HTML (no scripts) and a Markdown text view.
3. Press **Download report package (.zip)**.
4. **Extract the whole ZIP into a folder**, then open `index.html` in a browser or `report.md` in
   a Markdown viewer.

```
index.html       static HTML: no script, no network, no font or CDN; needs assets/ for images
report.md        the same report as Markdown, with relative image links into assets/
manifest.json    the frozen selection, asset mapping, evidence coverage, warnings and schema version
assets/          the exact PNG files referenced (img-001-xxxxxxxx.png ...), each stored once
```

Keep the four together: the images are separate files, so `index.html` alone does not contain
them. Documentation links (axe rule help pages) are ordinary web links and need internet; the
report itself does not. The ZIP contains only this run's evidence, never the database.

**What a report contains.** Overview (IDs, names **as saved with the run**, target URL, viewport,
start, finish, duration); a results summary with **four separate results** (functional execution,
screenshots, visual comparison, accessibility scan; there is deliberately no single "all passed"
badge); every step with its saved input, status, duration and reason; screenshots in step order
with capture time, size and what is missing; visual comparisons (baseline version, current image,
difference image, pixel counts, sensitivity and tolerance settings, incompatible and error
states); the accessibility scan (checkpoint, scope, profile, engine version, violations and
needs-review findings with targets and snippets as text, guidance links); environment and
provenance; and an **evidence limitations** section.

**How comparisons are chosen and frozen.** If you pass `comparisonIds` (API), exactly those are
used and each must belong to the run (another run's comparison is a 400 validation error).
Otherwise, for each screenshot the **latest finished comparison at the moment generation begins**
is used, whatever its outcome (matched, changed, incompatible, error). The baseline shown is the
exact version recorded **inside that comparison**, never "whatever is active now". Everything is
resolved once from one consistent snapshot of the data file, so a baseline approved, a journey
edited or a scan run afterwards cannot change an existing report. Generating again makes a **new
report with a new ID**; earlier reports are never touched.

**Missing evidence is named, not hidden.** These are different states and are worded differently:
no screenshot captured (step did not run), capture failed or skipped (with the recorded reason),
screenshot recorded but its file unavailable at export time, no comparison performed, no approved
baseline existed, accessibility not requested, scan skipped/timed out/failed/interrupted (not a
result), and a completed scan with no violations. A missing or unusable image is shown as a gap,
**never replaced by a newer image**, the recorded result is kept, and the report is marked
**evidence incomplete**. A recorded image whose size or checksum no longer matches is treated as
unusable.

**Revision labels.** Three things are kept apart: the JourneyLedger revision **recorded when the run
executed** (older runs: "Not recorded"), the **tested application's revision** ("Unknown": nothing
reliable provides it), and the **report generator's revision at export time** (which is not proof
of what ran the journey). The repository's current HEAD is never used as a stand-in. The
working-tree-dirty flag was never recorded, so it is shown as "Not recorded". No commit links are
made because the repository address is not recorded. All times are UTC and say so.

**Safety.** Stored text is data: HTML output escapes it; Markdown output escapes it for where it
appears (inline, table cell, code span, fenced block with a fence longer than any backtick run
inside it), and captured HTML cannot become active markup. Only plain `https://` documentation
links are linked (others are printed as text). Report files are found by a server-made ID and a
fixed file name; the API accepts no path, no ZIP entry name and no output location.

**Why it is not proof of quality.** A report is a record. It does **not certify accessibility**
(the scan is an automated subset of rules), and a visual difference is not necessarily a defect,
nor is a match proof that a page is right.

**Where reports are stored.** `data/reports/<report id>/` (git-ignored, never committed):
`package.zip`, `model.json` (the frozen data the preview reads), the unpacked files and
`assets/`. A report is built in a hidden `.tmp-*` folder and renamed into place before its record
is saved, so a failed or interrupted export is never listed; leftovers are removed on the next
start. If `package.zip` is later deleted, the record stays and is shown as "Package missing".
Limits: 200 images and 150 MB of images per report, 200 reports; over a limit the export is
**refused**, nothing is cut off. Reports can contain sensitive page content: review before sharing.

### When something goes wrong (checked on Day 9)

| Situation                                  | What JourneyLedger does                                                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A step fails (missing element, wrong text) | The run is **Failed** with the reason; later steps are **Skipped**; the next run starts normally.                                                                               |
| A step, screenshot or scan hangs           | The run's time limit closes the browser; the run ends **Error**; the slot is free again.                                                                                        |
| The service stops or crashes during a run  | On the next start the run becomes **Interrupted** (never "Running" for ever); the browser dies with it.                                                                         |
| Two run requests arrive together           | One starts (202); the other is refused with "Another run is already in progress" (409).                                                                                         |
| The final result cannot be saved           | It is retried for about 8 seconds. If the disk still refuses, the stored record stays "running" and becomes **Interrupted** at the next start. The slot is released either way. |
| A screenshot cannot be saved               | The step keeps its real result; evidence is marked incomplete.                                                                                                                  |
| A scan is skipped, times out or fails      | It is shown as that, never as "0 violations".                                                                                                                                   |
| A screenshot file is gone                  | "Image missing" for that image; no other image is shown in its place.                                                                                                           |
| `data/journeyledger.json` is damaged       | Every request answers `store_corrupt` naming the file; the file is **never overwritten** or emptied.                                                                            |
| Writing a report fails                     | Nothing is listed or downloadable; the half-written folder is removed (also at the next start).                                                                                 |

JourneyLedger is a **single-process, single-user** tool. Two copies of the service on the same
data folder are not supported and are not guarded against.

### Approved targets and limits

The runner only visits origins that whoever starts the service has approved. It cannot be
widened from the browser or from a request. The default is the demo site,
`http://127.0.0.1:4180`. To approve your own local app (scheme, host **and port** must match
exactly), set an environment variable before starting the service:

```powershell
$env:JOURNEYLEDGER_APPROVED_ORIGINS = "http://127.0.0.1:4180,http://localhost:3000"
npm run dev
```

A project whose base URL is not approved can still be saved, but its Run button is disabled
and says why. Other settings (all optional, milliseconds unless noted):

| Variable                                 | Default                   | Meaning                                    |
| ---------------------------------------- | ------------------------- | ------------------------------------------ |
| `JOURNEYLEDGER_APPROVED_ORIGINS`         | demo                      | Comma-separated loopback origins with port |
| `JOURNEYLEDGER_LAUNCH_TIMEOUT_MS`        | 15000                     | Starting Chromium                          |
| `JOURNEYLEDGER_NAVIGATION_TIMEOUT_MS`    | 10000                     | One page load                              |
| `JOURNEYLEDGER_ACTION_TIMEOUT_MS`        | 5000                      | One click, or one text assertion           |
| `JOURNEYLEDGER_RUN_TIMEOUT_MS`           | 60000                     | The whole run; then the browser is closed  |
| `JOURNEYLEDGER_MAX_STEPS`                | 20                        | Longest journey the runner will start      |
| `JOURNEYLEDGER_ACCESSIBILITY_TIMEOUT_MS` | 10000                     | One accessibility scan (within the run)    |
| `JOURNEYLEDGER_DEMO_A11Y`                | broken                    | Start state of the demo's `/a11y` page     |
| `JOURNEYLEDGER_DEMO_PORT`                | 4180                      | Port of the demo website                   |
| `JOURNEYLEDGER_PORT`                     | 8787                      | Port of the service                        |
| `JOURNEYLEDGER_DATA_FILE`                | `data/journeyledger.json` | Where data is stored                       |

Only one run can be active at a time. Starting another while one is running is refused
("Another run is already in progress").

### Welcome page, 3D scene and demo video (Day 21)

Open <http://127.0.0.1:5173/#/welcome> (also linked at the bottom of the sidebar). It explains what JourneyLedger does, shows the workflow as a 3D scene, plays a 43-second demo video with a spoken walkthrough and captions, and links to the app and the setup guide. It is part of the same app, so every other address (`#/`, `#/runs`, `#/runs/compare?...`) is unchanged. The page cannot run anything itself: **Open app** goes to the dashboard on your own computer.

- **Look.** A warm white page with blue, pink and coral used for atmosphere and illustration (text uses a darker blue that keeps its contrast), 20 to 28 px rounded panels, one soft shadow, pill buttons. The theme is a set of tokens in `src/index.css`; the dashboard uses the same tokens and stays calm (no animation).
- **3D scene.** Plain CSS 3D (perspective and layered cards), not WebGL: a thick browser window, the Navigate, Click, Assert text steps, a screenshot card, Run A and Run B, and a report card joined by one path. It is an illustration, not a live run. It tilts slightly with the mouse on desktops, can be paused with the visible **Pause motion** button, and is a still picture when your system asks for reduced motion.
- **Video.** `public/media/journeyledger-demo.webm`, recorded from the real app on synthetic data, with a voice-over by a free offline neural voice (Piper; synthetic, and the text is on the page too). **Watch demo** reveals it; nothing is downloaded before you press play. Details, chapter times and how to remake it: [docs/DEMO_VIDEO.md](docs/DEMO_VIDEO.md).

![Welcome page at a 1280×720 laptop window](docs/images/day22/after-welcome-laptop-fold.png)
![Welcome page, 390 px wide](docs/images/day22/after-welcome-mobile-fold.png)
![Overview dashboard (synthetic demo data)](docs/images/day22/after-overview-desktop.png)

### Backup and recovery (Day 19)

A cold, local backup and restore tool: `npm run backup -- create|verify|restore` (stop the service first; restore only into a new folder). Guide, scope and limits: [docs/RECOVERY.md](docs/RECOVERY.md). `npm run recovery:drill` proves it on synthetic data.

### Where data is stored

`data/journeyledger.json` in the project folder, written by the local service. It holds
projects, journeys **and run results**; screenshots are PNG files in the `artifacts` folder
beside it. Evidence reports are in a `reports` folder beside it. All of them are **git-ignored**
and never committed. To start from scratch, stop the app
and delete the `data` folder. There is no automatic seeding. The newest 200 runs are kept;
older finished runs (and their images) are dropped, **except** runs that a saved comparison
used as its "current" image. Baseline images (`artifacts/baselines/`) and difference images
(`artifacts/comparisons/`) are never removed automatically. Baselines, the active-version
pointers and comparison records live in the same JSON file (version 3; versions 1 and 2 are
still read). No image is ever deleted by JourneyLedger apart from the run clean-up above.

Files written by Day 3 (version 1, no runs) are still read; the first save upgrades them.
If the file is damaged (not valid JSON, or the wrong shape) the app reports the problem and
**does not overwrite it**: fix or move the file yourself.

## How it runs

```mermaid
flowchart LR
  Browser["Your browser<br/>React app, 127.0.0.1:5173"] -- "/api (proxied)" --> Service
  subgraph Local["Your computer, loopback only"]
    Service["Local service<br/>Node, 127.0.0.1:8787"] --> Store[("data/journeyledger.json<br/>+ artifacts/ + reports/")]
    Service --> Runner["Runner: Playwright<br/>headless Chromium"]
    Runner -- "approved origins only" --> Target["Your local site,<br/>or the demo site :4180"]
  end
```

- **Web app** (Vite, port 5173): the only page you open. It forwards `/api` to the service.
- **Service** (port 8787): saves projects, journeys, runs, baselines, comparisons and reports,
  and starts at most one run at a time. It answers only requests addressed to loopback.
- **Runner**: launches headless Chromium for one run, visits only approved origins, saves one PNG
  per executed step, optionally scans the final page with axe-core, then closes the browser.
- **Demo site** (port 4180): a deterministic synthetic page used by the demo and the tests.

It is designed for **one person on one computer**. Nothing is sent over the internet by
JourneyLedger itself; `npm ci` and `npm run browser:install` download packages and Chromium once.

**Stop and restart.** Ctrl+C in the terminal that runs `npm run dev` stops all three processes.
Start it again with `npm run dev`: projects, journeys, results, baselines, scans and reports are
still there. A run that was in progress when the service stopped is shown as **Interrupted**.

**Updating and keeping your data.** Your data is the `data` folder (git-ignored), so
`git pull` and `npm ci` do not touch it. Before updating, copy the whole `data` folder as a backup.
The file format has a version number; this release writes version 3 and reads versions 1 and 2,
and the first save upgrades an older file, so keep the backup if you may go back to an older
checkout. This is the first tagged version, so there is no earlier release to migrate from.

**Tested on:** Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0 with Chromium
160.0.8195.19, headless. macOS, Linux, other browsers and other Node versions in the supported
range are **not tested** (the test suite and a clean install were only run on that setup).

### Troubleshooting

| Symptom                                                                                                                                     | Cause and fix                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A run ends as **Error**: "Chromium could not be started. Install it with `npx playwright install chromium`."                                | The browser was never downloaded. Run `npm run browser:install`, then run the journey again.                                                                                                                                                                      |
| `Port 8787 is already in use. Stop the other process or set JOURNEYLEDGER_PORT.` (or 4180, or 5173 for the web app, which has a fixed port) | Another program, often an earlier `npm run dev`, holds the port. Stop that one, or set `$env:JOURNEYLEDGER_PORT` (service) or `$env:JOURNEYLEDGER_DEMO_PORT` (demo) before starting. If you change the demo port, also approve its origin (see Approved targets). |
| The page says it cannot reach the service                                                                                                   | Only the web app is running (`npm run dev:web`) or the service stopped. Start everything with `npm run dev`.                                                                                                                                                      |
| A run ends as **Error** because the base URL could not be reached                                                                           | Your target is not running or not on that port. Start it first. For the demo, `npm run dev` starts it.                                                                                                                                                            |
| The **Run journey** button is disabled and says the origin is not approved                                                                  | The project's base URL is not in `JOURNEYLEDGER_APPROVED_ORIGINS`. Only loopback origins (`localhost`, `127.0.0.1`, `[::1]`) with an exact port can be approved.                                                                                                  |
| "Another run is already in progress"                                                                                                        | Only one run at a time. Wait for it to finish.                                                                                                                                                                                                                    |
| The very first comparison shows visual changes                                                                                              | The demo site's look is still `changed` from an earlier session. Run `npm run demo:theme -- default`, or restart `npm run dev`.                                                                                                                                   |
| My earlier projects and runs are gone                                                                                                       | Check the terminal for `Data file:` and make sure `JOURNEYLEDGER_DATA_FILE` is the same as before; a different value means a different (empty) data file.                                                                                                         |
| Every request answers `store_corrupt`                                                                                                       | The data file is not valid JSON. It is never overwritten: restore your backup or fix the file.                                                                                                                                                                    |

## Whole-workflow check (`npm run workflow:check`)

One command exercises everything the recent milestones added, end to end, on synthetic data in a temporary folder and on free loopback ports (it never touches `data/`):

1. start the demo site, the service and the dashboard; 2. create a destination project; 3. **preview** the committed journey file (nothing is saved), then **apply** it once; 4. run the imported journey with the CLI (**Run A**); 5. change the demo's look (`changed` theme; the saved journey is untouched); 6. run the same journey again (**Run B**); 7. open the exact pair in the dashboard comparison view in Chromium and check both screenshots are each run's own; 8. press **Export comparison**, download and extract the ZIP and verify it against the manifest, the checksum and the stored images; 9. stop the processes it started; 10. open the extracted `index.html` with the browser offline.

It exits 0 only if every stage was verified, and otherwise names the first failing stage (summary in `workflow-out/summary.json`, plus two screenshots). Options: `--out <folder>`. It needs the same setup as the tests (`npm ci`, `npm run browser:install`). The CLI starts no run with an accessibility scan, so the demonstration shows "not scanned" (which the report states; it is not zero findings).

## Command-line interface

A small client for the **running local service**: find saved journeys, start one, wait for its result, and
read an existing run. It talks to the same HTTP API as the web interface. It never starts a service, never
launches its own browser, never reads the data file, and never approves a baseline or requests a
comparison, scan or report.

**Set-up.** Start the service first (`npm run dev`, which also starts the demo site), then add the demo
journeys if you want them (`npm run demo:seed`). The CLI needs Node `^22.18.0 || ^24.0.0 || >=26.0.0`, like the
service. It needs no extra install.

**Quiet invocation.** Use `npm run --silent cli -- <command>` (the `--silent` stops npm printing its own
banner before the output, which matters for `--json`). `node cli/main.ts <command>` is equivalent.

| Command                                                                                 | What it does                                                    |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `npm run --silent cli -- projects list`                                                 | Project ids, names and base URLs                                |
| `npm run --silent cli -- journeys list --project <project-id>`                          | Journey ids, names, viewport and step count                     |
| `npm run --silent cli -- journeys export --project <id> --journey <id> --output <file>` | Write one journey's definition to a new file (see below)        |
| `npm run --silent cli -- journeys import --project <id> --file <file> [--apply]`        | Preview importing a file, or with `--apply` create one journey  |
| `npm run --silent cli -- run --project <id> --journey <id>`                             | Start **one** journey, print the run id, wait, print the result |
| `npm run --silent cli -- status --run <run-id>`                                         | Read an existing run's recorded state (running or finished)     |
| any of them with `--json`                                                               | One JSON object on stdout (progress and warnings go to stderr)  |
| `--help`, `<command> --help`, `--version`                                               | Help and the package version                                    |

Other options: `--api <url>` (or the environment variable `JOURNEYLEDGER_API_URL`; default
`http://127.0.0.1:8787`; only `localhost`, `127.0.0.1` and `[::1]` are accepted, no credentials or path;
redirects are not followed) and, for `run`, `--wait-seconds <n>` (whole seconds, 1 to 86400). Unknown options,
missing arguments, names instead of ids and bad values are refused with exit code 2. A journey is always chosen
by id: nothing is selected by name and nothing runs "all journeys". The journey must belong to the project given.

### Example (synthetic demo data, observed on 2026-12-15)

```text
$ npm run --silent cli -- projects list
ID                                    NAME                     BASE URL
5656632f-468d-48ad-8fe4-190fb036f5cd  JourneyLedger demo site  http://127.0.0.1:44180

$ npm run --silent cli -- run --project 5656632f-468d-48ad-8fe4-190fb036f5cd --journey a0549dfa-c74f-4142-80b5-0e75e68c01b9
Starting Demo: start task (should pass) (a0549dfa-…) in JourneyLedger demo site; waiting at most 90 s.     (stderr)
Run accepted: 8f3583f6-9a51-4144-b282-cba2ca85361c. Check it any time with: npm run --silent cli -- status --run 8f35…  (stderr)
Run 8f3583f6-9a51-4144-b282-cba2ca85361c: PASSED
Project: JourneyLedger demo site (5656632f-468d-48ad-8fe4-190fb036f5cd)
Journey: Demo: start task (should pass) (a0549dfa-c74f-4142-80b5-0e75e68c01b9), desktop
Steps: 3 passed, 0 failed, 0 skipped (of 3)
Screenshots: 3 of 3 captured
Visual comparison: no approved baseline exists yet for these screenshots, so nothing was compared (3 unreviewed)
Accessibility scan: not requested for this run
Duration: 1.4 s
```

(The ids differ on every computer and every run; the demo ran on port 44180 here only because a spare port was
used. The `--json` output is shown in `docs/VALIDATION.md`.)

### Moving a journey to another project (export and import)

A journey's **definition** (name, description, viewport and steps) can be written to a JSON file and imported into
another project. The file format is described in [docs/JOURNEY_FILE.md](docs/JOURNEY_FILE.md); a synthetic example
is [docs/examples/start-task.journey.json](docs/examples/start-task.journey.json). Exporting, previewing and
importing never run anything: running the new journey is a separate command.

```text
# 1. Export: writes a NEW file; an existing file is never replaced
npm run --silent cli -- journeys export --project <source-project-id> --journey <journey-id> --output start-task.journey.json

# 2. Preview: validates the file against the destination project; nothing is saved
npm run --silent cli -- journeys import --project <destination-project-id> --file start-task.journey.json

# 3. Apply: creates ONE new journey and prints its id
npm run --silent cli -- journeys import --project <destination-project-id> --file start-task.journey.json --apply

# 4. Run it separately, with the id from step 3
npm run --silent cli -- run --project <destination-project-id> --journey <new-journey-id>
```

Observed on 2026-12-15 with synthetic demo data (ids shortened):

```text
$ npm run --silent cli -- journeys import --project e6a713b9-… --file start-task.journey.json
PREVIEW ONLY: nothing was saved and nothing was run.
Journey: "Start task and see the result" (desktop, 3 steps)
Destination project: Demo destination project (e6a713b9-…), http://127.0.0.1:44181
Steps:
  1. navigate  /  ->  http://127.0.0.1:44181/
  2. click  [data-testid="start-button"]
  3. assert-text  [data-testid="status"]  contains  "Task complete"

$ npm run --silent cli -- journeys import --project e6a713b9-… --file start-task.journey.json --apply
CREATED journey f244abda-… in project Demo destination project (e6a713b9-…).
```

- **What is kept and what is new.** Kept: the name, description, viewport, and every step's type, order, path,
  selector and expected text, exactly as written (a file whose text would need trimming is refused, not changed).
  New: the journey id, every step id, and the creation time; the journey belongs to the destination project you
  chose. Not carried over: runs, screenshots, comparisons, baselines, approvals, scan results, reports, and the source
  project's address. Evidence for the copy starts empty: its first run makes new screenshots, and a baseline
  needs your explicit approval again.
- **Names.** Journey names are not unique in JourneyLedger, and the import never renames, merges or replaces
  anything. A second import creates a second, independent copy. The preview lists existing journeys in the
  destination with exactly the same name so you can decide before applying.
- **Preview versus apply.** Without `--apply` the CLI asks the service to validate and describe the import and
  prints `PREVIEW ONLY`; nothing is saved or reserved. With `--apply` the service validates the file **again**,
  checks the destination as it is at that moment, and saves one complete journey in a single atomic write, or
  nothing. A preview is advice about that moment only.
- **Destination.** You must name an existing project. Navigate paths are resolved against its base URL by the
  URL parser and must stay on its origin. The file cannot add an approved run target: if the destination's address
  is not approved for runs, the preview says so, the journey can still be saved, and the service will refuse to
  run it until whoever starts it approves that address.
- **Limits.** Format version 1 only; at most 192 KiB (196,608 bytes) and 50 steps; the usual limits on names,
  paths, selectors and text. A structurally valid journey still may not match the destination page (selectors
  are not checked against the page), and the destination application and browser environment can change the
  result: only a new run tells you.
- **If `--apply` ends in exit code 3** (the answer was lost or unclear), the journey may or may not exist. The CLI
  does not repeat the request, does not guess which journey is the new one, and prints no journey id. Look at the
  destination with `journeys list --project <id>` (or its page in the web interface) **before** importing again.
  If you interrupt with Ctrl+C while the request is in flight, the same applies.
- **Privacy.** The file holds the text you typed into the journey (see docs/JOURNEY_FILE.md); review it before
  sharing it, and do not commit personal exports. Only the synthetic example in `docs/examples` is committed.

### Runnable example for CI (`npm run example:ci`)

One command starts an isolated service and the synthetic demo, creates a project, previews and applies the committed
journey file, runs the imported journey by its confirmed id, saves a summary and diagnostics under `example-out/`, and
cleans up. Its exit code uses the CLI's numbers (0 passed, 1 journey failed, 2 setup error, 3 unconfirmed, 130 interrupted)
and CI runs it after the smoke test. Guide: [docs/EXAMPLE_CI.md](docs/EXAMPLE_CI.md).

### Exit codes

| Code  | `run`                                                                                                      | All other commands (lists, `status`, `journeys export`, `journeys import`)                           |
| ----- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `0`   | The service **confirmed** the run finished and **passed** (the functional result)                          | The query worked; export written; import previewed (nothing saved); import applied **and confirmed** |
| `1`   | The service confirmed a finished run that did not pass: failed, error or interrupted                       | not used                                                                                             |
| `2`   | Invalid arguments or address; a refused start (busy, not approved, missing); a failed read before starting | Invalid arguments, file or format; a refused import; a failed read; a local file error               |
| `3`   | Acceptance or completion **not confirmed** (see below)                                                     | `journeys import --apply` was sent but its result is not confirmed                                   |
| `130` | You pressed Ctrl+C                                                                                         | You pressed Ctrl+C                                                                                   |

`run` exits 0 only for the **functional** result. A passing run can still have a visual difference or
accessibility findings if those were requested elsewhere; the summary always prints the screenshot,
visual-comparison and accessibility lines separately ("no approved baseline", "not requested" and
"not performed" are distinct from "matched" or "no violations"). `status` exits 0 whenever the query worked,
**including for a failed run**: read the reported state.

### Waiting, uncertainty and Ctrl+C

- The CLI reads the service's own run limit and by default waits **that limit plus 30 seconds** (90 s with the
  defaults), counted from just before the start request. Each request is bounded (10 s, and never longer than
  the waiting time left), polling is every second, and a safe read that fails is retried up to 5 times in a row.
- The start request is sent **once**. If its answer is lost or unreadable the exit code is `3`, no run id is
  guessed and the history is not searched for "the latest run". The run may exist: open the **Runs** page of the
  web interface, and only start again if there is none.
- Once the service has accepted the run, its id is printed immediately. If the waiting time ends, the service
  stops answering, or the run disappears, the exit code is `3` and the id is kept in the output.
- **Ctrl+C** stops the CLI's requests and timers and exits `130`. It does **not** cancel the run and does not
  change its saved record: the service keeps ownership and finishes it within its own limits. Look at it later
  with `status --run <id>`. If you interrupt while the start request is in flight, it is unknown whether the
  run was accepted.

### JSON output

`--json` writes one object to stdout, always with `schemaVersion` (currently `1`), `command`, `outcome`
(`ok`, `passed`, `not-passed`, `rejected`, `not-started`, `unconfirmed`, `interrupted`, `usage-error`,
`query-failed`), `exitCode`, `apiUrl`, `error` (or `null`), `nextAction` (or `null`) and, for run commands, a
`run` object. `outcome` is what the **CLI** established; `run.state` is what the **service** recorded
(`running`, `passed`, `failed`, `error`, `interrupted`, or `unknown`), and `run.confirmedTerminal` says whether
the service confirmed that it finished. Unavailable information is `null` or `{"available": false, ...}`,
never left out. Errors use the same envelope.

**Not supported.** Starting every journey, choosing by name, requesting scans, comparisons or reports, importing several journeys or overwriting one, exporting runs or evidence,
cancelling a run, listing run history, creating or editing projects and journeys, a global install, and
reconnecting to a run after an unconfirmed start other than with `status` and a known id. The Ctrl+C test
against a real child process runs only on Linux (in CI); on Windows it was covered in-process.

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) (workflow **CI**, job **Checks**) runs on
every push to `main`, on every pull request, and by hand (**Actions → CI → Run workflow**). It uses
read-only repository access and no secrets. A newer run for the same branch or pull request replaces
an older one; other branches are never cancelled. It runs on `ubuntu-24.04` with Node.js 24
(inside the `engines` range), and installs Chromium with the Playwright version the lock file
selected.

| Step in the job                     | What it runs                                            | Same thing locally                                               |
| ----------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------- |
| Install dependencies                | `npm ci` (exact lock file; fails if it is out of date)  | `npm ci`                                                         |
| Install Chromium                    | `npx playwright install --with-deps chromium`           | `npm run browser:install` (`--with-deps` is for Linux libraries) |
| Type check, lint, formatting        | `npm run typecheck`, `npm run lint`, `format:check`     | the same commands, or `npm run check` (those three plus tests)   |
| Unit, integration and browser tests | `npm test` (one run, JUnit file written)                | `npm test`                                                       |
| Production build                    | `npm run build`                                         | `npm run build`                                                  |
| Chromium smoke test                 | `npm run smoke -- --out smoke-out`                      | `npm run smoke` (needs Chromium; writes logs to a temp folder)   |
| Import-and-run example              | `npm run example:ci -- --out example-out/ci-import-run` | `npm run example:ci`                                             |
| Whole-workflow check                | `npm run workflow:check -- --out workflow-out`          | `npm run workflow:check`                                         |

The test suite already drives real Chromium against the synthetic demo site (runs, screenshots,
baselines and comparisons, accessibility scans, the offline report). Those tests use temporary folders
and free ports. The **smoke test** (`scripts/smoke.mjs`) adds what they do not cover: it starts the
real `server/main.ts` and `server/demo/main.ts` entry points as separate processes with a temporary
data file, then through the HTTP API creates a project and a three-step journey, starts a real run,
waits for its result, checks that all three steps passed, that three real PNG screenshots were
recorded and that one can be fetched, and that a run for an origin that was not approved is refused. It then runs the command-line client against the
same processes (`journeys list`, `run`, `status`).
It needs no internet, and stops the processes it started. A failed check exits with a non-zero code.

**When a run fails.** Open the run under the repository's **Actions** tab, then the **Checks** job:
the failed step is marked with a red cross and its log is expanded. Only on failure the job uploads one
artifact, `ci-diagnostics` (kept 7 days), containing `test-results/junit.xml` and `smoke-out/` (logs,
the run record and the first screenshot of the synthetic demo). Nothing else is uploaded.

**Differences from your computer.** CI starts from an empty checkout with an empty data folder, never
touches `data/`, and runs on Linux, so it also checks that the suite does not depend on Windows.
Visual comparisons in the tests capture and compare inside the same CI run; screenshots from your
computer are never compared with CI captures.

**Not covered.** macOS and Windows (CI runs Linux only), other Node versions, Firefox and WebKit, a
browser-installation cache, and anything that needs a person (usability; see
[docs/USER_TESTING.md](docs/USER_TESTING.md)). There is no deployment or release step.

## Architecture

```
shared/                  types.ts, validation.ts  (used by browser AND service)
server/                  store.ts (JSON store), app.ts (HTTP API), main.ts (entry)
server/artifacts.ts      ArtifactStore: screenshot files, safe ids, atomic writes, PNG size
server/runner/           config.ts (limits, approved origins), executeRun.ts (Playwright,
                         screenshot capture), runManager.ts (one active run, persistence,
                         recovery, run environment record)
server/visual/           compare.ts (pngjs + pixelmatch, bounds), visualManager.ts (approval
                         eligibility, versions, comparison flow, per-run visual state)
shared/visual.ts         baseline/comparison types, execution fingerprint, capture-context
                         compatibility, state summary (browser and service)
server/accessibility/    engine.ts (axe-core injected into the open page, profile, scan record),
                         normalise.ts (engine result -> stored findings, size caps)
shared/accessibility.ts  scan types, rule profile, safe documentation links (browser and service)
server/reports/          buildModel.ts (ONE report model), renderHtml.ts, renderMarkdown.ts, escape.ts,
                         labels.ts (shared wording), reportManager.ts (selection, ZIP, storage)
shared/report.ts         report model, record and manifest types (browser and service)
server/demo/             demoServer.ts (the demo website + themes + /a11y fixture), seed.ts,
                         themeCli.ts, a11yCli.ts
scripts/dev.mjs          starts service + Vite together
src/
  main.tsx, App.tsx      entry point; maps a location to a page
  api/                   client.ts (fetch wrapper), useLoad.ts, usePolledLoad.ts
  app/                   routes.ts (nav + hash router), AppShell, Sidebar, Header
  components/            Field, Notice, LoadStates, SummaryCard, badges, Panel, Icon ...
  features/overview/     OverviewPage (real counts)
  features/projects/     list page, create/edit form
  features/journeys/     list page, create/edit form, StepEditor, stepDraft
  features/runs/         RunsPage, RunDetailPage (polls while running), RunJourneyButton,
                         Evidence (screenshot viewer, capture settings)
  features/visual/       VisualChangesPage, ComparisonDetailPage, VisualSection (per run),
                         ApprovalReview, labels (state wording)
  features/accessibility/ AccessibilityPage (list), FindingsPage (per run), AccessibilitySection
                         (on the run page), labels
  features/reports/      ReportsPage, ReportDetailPage (preview, download), ReportSection and
                         GenerateReportButton (on the run page), labels
  pages/                 PlaceholderPage, NotFoundPage
  test/                  setup, helpers, apiHarness (real service behind fake fetch)
docs/                    ROADMAP, PROGRESS, DECISIONS, VALIDATION
data/                    runtime data (git-ignored)
```

How it fits together:

- The browser talks to the service at `/api/...`; Vite proxies that path to
  `127.0.0.1:8787`, so the browser only ever talks to its own origin.
- The same validators in `shared/` run in the form (for fast messages beside fields) and in
  the service (the authority). The browser is never trusted.
- `JsonStore` serialises every read-modify-write through a queue, writes to a temporary
  file, flushes it, then renames it over the real file, so a crash cannot leave half a file.
- Routing is a small hash router (`#/projects/<id>`, `#/runs/<id>`), no router dependency
  (D-008, D-012).
- Browser automation lives only in the Node service. The web app never touches Playwright.
- A run is saved as `running` first, updated after every step, and finished exactly once.
  On startup any run still marked `running` (the app was stopped mid-run) becomes
  `interrupted` (D-013, D-014).

### Service API (loopback only)

`GET /api/health`, `GET|POST /api/projects`, `GET|PUT /api/projects/:id`,
`GET|POST /api/journeys`, `GET|PUT /api/journeys/:id`, and for runs:

- `POST /api/runs` with `{"journeyId": "...", "accessibility": true}` (the second field is
  optional, a real boolean, default false) returns **202** and the new run (status `running`)
  straight away. It reads nothing else from the body. A scan-enabled run carries an
  `accessibility` record (status, profile, engine version, findings) that the run keeps for good.
  Errors: 400 invalid id, 404 unknown journey, 409 `run_busy`, 422 `unsupported_target` or
  `too_many_steps`.
- `GET /api/runs` (newest first, summaries), `GET /api/runs/:id` (full result with steps).
- `GET /api/runner` (active run id, approved origins, limits).
- `GET /api/artifacts/:id` returns a screenshot PNG (`?download=1` sends it as an attachment).
  The id is looked up in the store, and the file path is built by the service from the
  stored run id and artifact id. Unknown ids, captures without an image and unsafe ids give
  404; a file that was deleted gives 404 `image_missing`. No response contains a file path.

Visual review (Day 6):

- `POST /api/baselines` with `{runId, stepId, artifactId, expectedActiveVersionId, note?}`
  approves a screenshot (201 with the new version). 400 invalid, 404 unknown run or step, 409
  `baseline_conflict`, 422 `not_eligible`, `image_missing`, `image_invalid` or
  `context_unknown`.
- `POST /api/comparisons` with `{runId, stepId?}` compares existing images and returns
  `results` per step (a saved record, or a skipped step with its state and reason). 409
  `compare_busy` if another comparison is being processed.
- `GET /api/comparisons/:id` (the record plus the exact baseline version it used),
  `GET /api/visual` (overview), `GET /api/visual/runs/:id` (per-step state for a run).
- `GET /api/artifacts/:id` also serves baseline and difference images by id.

Evidence reports (Day 8):

- POST /api/reports with {runId, comparisonIds?} builds a report from recorded evidence and
  returns **201** with its record. 400 invalid input or a comparison of another run, 404 unknown
  run, 409
  un_active or
  eport_limit, 413
  eport_too_large, 422 invalid_evidence, 500

eport_write_failed (nothing published).

- GET /api/reports (newest first, with packageAvailable), GET /api/reports/:id (record,
  frozen model), GET /api/reports/:id/files/<name> where <name> is package.zip,
  index.html,
  eport.md, manifest.json or ssets/img-NNN-xxxxxxxx.png. Anything else is a
  404; a file removed from disk is a 404 package_missing. No response contains a file path.

There is no delete, and no endpoint accepts a URL, file path, browser path, command or
script. Errors look like
`{"error":{"code":"validation","message":"...","fields":{"steps.1.selector":"..."}}}`.

### Accessibility decisions

Semantic landmarks and one `<h1>` per page; skip link; keyboard-operable navigation with a
visible focus ring; `aria-current="page"` on the active link; every form control has a
label, hint and error wired with `aria-describedby` / `aria-invalid`; focus moves to the
first invalid field after a failed save; step reordering is announced in a live region and
focus stays on the moved step; drawer with `aria-expanded`, Escape to close, page behind it
`inert`; status always shown as text as well as colour; `prefers-reduced-motion` respected.
The accessibility screens add labelled filter and checkbox controls, text beside every status
colour, and findings rendered as text. This is good practice, **not a WCAG conformance
claim**; the new screens have not been scanned with the scanner itself and no screen-reader
test has been done (see [docs/VALIDATION.md](docs/VALIDATION.md)).

## Security stance

Local only. All processes bind to 127.0.0.1. The service refuses requests whose `Host` or
`Origin` is not loopback (blocks DNS rebinding and other websites calling it), sends no CORS
headers, requires `application/json` for writes, and caps request size. No credentials are
collected and journeys cannot contain scripts.

What the runner protects, and what it does not (D-015):

- It only visits the **approved origins** configured by the operator, matched with a URL
  parser (scheme, host and port); embedded credentials and other protocols are refused.
- Every browser request goes through the service, which refuses any request to another
  origin and checks every redirect hop **before** the browser follows it. A tested
  redirect to another local port is blocked and that port receives no request.
- Service workers are blocked, popups and navigation away from the approved origin fail the
  step, downloads are off, and each run gets a fresh browser context (no shared cookies).
- Screenshots stay on your computer in a service-owned folder. Their file names come only
  from server-made ids (letters, digits, `-`, `_`), so a name or URL can never become a
  path, and nothing is uploaded or published. Pages can show sensitive data; **review
  `data/artifacts` before sharing it**. It is excluded from Git.
- This is a safety net for pages **you** run locally. It is **not a sandbox for hostile
  websites**: it does not cover WebSockets or other non-HTTP traffic, and it cannot protect
  against a browser vulnerability. Do not point the runner at untrusted pages.

Details in [CLAUDE.md](CLAUDE.md) and D-010 to D-015.

## Compatibility and versions

Several things are versioned separately; the application version (`package.json`) is not any of them and changing it changes none of them.

| What                        | Version now                      | Rule                                                                                                                                                                                                                                    |
| --------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application                 | 0.3.0                            | Pre-1.0: minor versions add features and stay compatible with 0.1.x data.                                                                                                                                                               |
| Data file (`schemaVersion`) | 3                                | Reads 1 to 3; the first save upgrades. **A data file that holds a comparison report cannot be opened by 0.1.x** (it reports that file as corrupt and neither uses nor overwrites it): copy `data/` before updating, and do not go back. |
| Portable journey file       | `journeyledger.journey` format 1 | Unchanged since Day 14.                                                                                                                                                                                                                 |
| CLI JSON envelope           | `schemaVersion` 1                | Unchanged since Day 13. Exit codes are documented under "Exit codes".                                                                                                                                                                   |
| Single-run report           | schema 1                         | Unchanged. Existing reports, lists and downloads work as before.                                                                                                                                                                        |
| Comparison report           | schema 1                         | New in 0.2.0; recorded with `kind: 'comparison'` and both run ids.                                                                                                                                                                      |

**Tested environment:** Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19 (local); Ubuntu 24.04, Node 24 (GitHub Actions). Other systems, browsers and Node versions are not tested.

## Known limitations

- Chromium only, headless, one run at a time, no queue and no way to cancel a run yet.
- Viewport checks only: "Mobile" is a 390×844 window, not device emulation or a real phone.
- Three step types only; no typing, waiting, hovering or login. Selectors are CSS, checked
  for unsupported syntax but not for being valid CSS.
- Screenshots show only the visible viewport (not below the fold), are not compared with
  anything, may differ slightly between computers, and are not captured when the time
  budget is nearly spent. No full-page, per-element or video capture, no mask for sensitive
  areas, no automatic desktop-and-mobile matrix, and the artifact folder is not size-limited
  beyond keeping the newest 200 runs.
- Accessibility scan: one scan, main document only, at the final state of a successful
  journey. No per-step scans, no crawl, no iframe contents, no rule selection, suppression,
  assignment or automatic fixes. Automated results are partial.
- Reports: one run, or one ordered pair of runs (no more than two); no PDF, sharing, email, branding or hosting; no diff between two
  reports; reports are not deleted by the app; commit links are never made (the repository is not
  recorded); the dirty-tree flag and the tested app's revision are not recorded. The Markdown
  report relies on your viewer for table and image support, and some viewers turn plain URLs in
  text into links. The exported HTML was checked in one Chromium; the Markdown in one renderer.
- The request guard buffers whole responses (fine for local dev pages; not for streaming).
- A very long name or selector wraps inside its box (checked at 360, 768 and desktop widths); the
  exported report HTML was not re-checked at a narrow width.
- If the final save of a finished run keeps failing, the page shows "Running" until the service is
  restarted (it then becomes Interrupted): the result in memory is lost with the process.
- No delete for projects, journeys or runs; a journey cannot move to another project.
- A single file store: fine for one person, not for several users or computers. Editing the
  same record in two tabs: the last save wins.
- Local development was done on one Windows machine; the GitHub Actions workflow checks Linux only
  (see "Continuous integration").
- Light theme only. Verified in one Chromium-based browser pane on Windows, not Firefox,
  Safari, macOS or Linux, and with no screen-reader testing.

## Licence

MIT (still marked proposed until the owner confirms it; see D-006 in [docs/DECISIONS.md](docs/DECISIONS.md)). See [LICENSE](LICENSE).

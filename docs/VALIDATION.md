# Validation

What has actually been verified, and how. Update only with things that were run or read.

## Day 23: interface refinement across the application (2026-12-17, Windows 11, Node 26.15.0, Chromium 160, Playwright 1.66)

- **Automated:** `npm run check` (typecheck, lint, format, 519 tests passed, 1 skipped) and `npm run build` exit 0; `workflow:check` PASSED (comparison report ZIP checksum verified, opened offline: 6/6 images, 0 scripts, 0 network requests).
- **Isolated synthetic stack** (temporary data, free loopback ports, one approved origin): journey run twice, one baseline approved, one comparison, one run with the scan. Visual Changes showed the exact saved screenshots per run (all `<img>` decoded; tab counts 3 runs, 1 comparison, 1 baseline); Accessibility showed "Scan completed" in a neutral badge with 0 rules and 0 node entries; the second project, pointing at an unapproved origin, showed "Target not approved" with Run disabled. No page errors, no failed requests, no horizontal overflow at 1440×900 or 390×844 on Overview, Projects, Journeys, Runs, Visual Changes, Accessibility and Reports.
- **Real-data stack (read only):** project filter changes the hash to `#/journeys?project=<id>`; an unknown project id shows all journeys; "View journeys" from Projects, then Back and Forward, restore the right hashes; `#/settings` shows the honest placeholder and is not in the navigation; mobile menu lists 7 links; welcome page: direct, section link (hash stays `#/welcome`), refresh, and the player (play, pause, seek, end, replay) all work.
- **Video:** 43.4 s, 1920×1080, 2,982,073 bytes; frames of the Journeys and Edit chapters inspected after fixing a scroll bug that left the run chapter on an empty area.
- **Touch targets:** a scripted scan at 390 px found a few links and summaries under 24 px high (sidebar storage toggle, blocked-target links, short run ids in reports, "All runs"); they were enlarged. Contrast was not re-measured on this day.
- **Not verified:** Firefox and Safari, real devices, screen readers, contrast of new components by script. The `shots` field is covered by a page test that checks image sources against the saved artifact ids.

(2026-12-17, Windows 11, Node 26.15.0, Chromium 160, Playwright 1.66)

- **Layout:** welcome page, Overview, Runs and Journeys at 1440, 1280×720, 820 and 390 px: no horizontal overflow, no console errors, no HTTP errors. Headline sizes: 66.2 px (1440), 58.9 px (1280), 57.4 px (820), 38.4 px (390). Mobile hero overflow (grid wider than the screen) was found in a screenshot, not by the overflow check, and fixed.
- **Routing:** direct `#/welcome`, a section link keeps `#/welcome`, refresh stays on the page, **Open app** goes to `#/`, **Watch the demo** returns to `#/welcome`, browser back and forward work, `#/runs` and `#/journeys/new` deep links work, **New journey** goes to `#/journeys/new`.
- **Review screenshots:** goes to a run page (`#/runs/<id>`) where the explicit "approve as baseline" controls are; nothing was approved by the link.
- **Keyboard:** the first ten Tab stops on the welcome page (skip link, logo, four nav links, both Open app links, Watch demo, setup link) each show a focus ring.
- **Motion:** reduced motion: scene still, no pause button, no running animation. Normal: scene moves, **Pause motion** stops it, and the root is paused while the scene is scrolled off screen (checked: `data-paused` true when scrolled away, false on return).
- **Production preview (`vite preview`, localhost, one run, no throttling):** welcome page DOMContentLoaded 40 ms, load 40 ms, LCP 144 ms; 189 KB transferred (JS 113 KB, CSS 9 KB, poster 67 KB); the 3.0 MB video was **not** requested before pressing Watch demo. These are single local measurements, not field performance or a Lighthouse score.
- **Player (preview build):** Watch demo starts the video with controls, focus on it, no autoplay attribute, audio decoded, hash unchanged; pause works; seek to 25 s; plays to the end (ended at 43.5 s); replay restarts at 0; captions track present with 8 cues.
- **Video:** 43.4 s, 1920×1080, 3,034,496 bytes, Piper "ryan" voice; frames from the intro and dashboard chapters inspected; the other chapters were inspected in the Day 21 version and use unchanged recording code. A person has not listened to it.
- **Contrast (sampled by script from computed colours, real backgrounds, text over gradient images excluded):** welcome page desktop 109 text nodes and mobile 105: lowest 5.73:1; Overview 96 nodes: lowest 5.59:1; none below 4.5:1 (3:1 for large text). One illustration label (white on the brand blue) was found at 3.13:1 and changed to dark text.
- **Workflow:** `npm run workflow:check` PASSED on the redesigned interface; `npm run check`: 514 tests passed, 1 skipped.
- **Not verified:** Firefox, Safari, real phones, screen readers, WebM in older Safari, listening quality.

## Day 21: redesign, welcome page and demo video (2026-12-17, Windows 11, Node 26.15.0, Chromium 160.0.8195.19)

- **Real-browser checks (Playwright/Chromium against the dev dashboard):** welcome page at 1440, 820 and 390 px: no horizontal overflow, no console errors, no failed requests; headline 76 px, 57.4 px and 38.4 px. Mobile menu opens by touch, **Demo** scrolls without changing the hash (`#/welcome`) and closes the menu. Reduced motion: scene still, no pause button, no running animation. Normal motion: scene moves; **Pause motion** stops it. **Watch demo**: a video element appears with controls, no autoplay attribute, focus on it, plays, seeks to 20 s (ended at 42.16 s, `ended` true); duration 42.16 s. With the video file blocked: the "could not be played" message with a download link appears. Dashboard pages (Overview, Runs, Projects) render with no page errors.
- **Video:** `public/media/journeyledger-demo.webm`, 43.5 s, 1920×1080, 2,866,551 bytes, Opus voice-over (Piper "ryan-high" neural voice, replacing the first robotic Windows-voice version on request). The audio track was decoded in Chromium and measured: speech (RMS about 0.09 to 0.12) in all seven chapters, peaks levelled to 0.8; each spoken line fits inside its chapter (the script enforces this). Browser playback with sound was checked only through the earlier silent-version run (play, seek 20 s, end), not re-listened to by a person. Poster 66,718 bytes. See [DEMO_VIDEO.md](DEMO_VIDEO.md).
- **Contrast (computed from the token values):** ink on canvas 17.03, muted on canvas 7.42, muted on white 7.81, accent blue text on canvas 6.37 and on its soft background 5.87, white on the dark button 17.93, ink on the logo gradient 5.73 to 6.36, passed badge 6.33. Brand blue, pink and coral are not used for text.
- **Asset cost (production build):** main JS 407.6 kB (114.1 kB gzip, was 382.7 kB before the welcome page), CSS 42.3 kB (8.7 kB gzip). The three.js chunk from Day 20 (534 kB) no longer exists. The video loads only when play is pressed. No Lighthouse run was made.
- **CI, commit `eac62a4`:** run [50095429474](https://github.com/rafsancoder/journey-ledger/actions/runs/50095429474), event push, checked out `eac62a4`, **success** (509 tests passed, build, smoke, example, whole-workflow check, recovery drill). That commit also contained eight stray scratch frames of the synthetic video from a broken helper script; the next commit removes them (history was not rewritten).
- **Not verified:** Firefox, Safari, real phones and touch hardware beyond emulation, screen readers, WebM support in older Safari.

## Day 19: local backup, restore and recovery drill (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, Chromium 160.0.8195.19; CI: ubuntu-24.04, Node 24)

- **Drill, clean clone of `2909206` (local, synthetic data, own temp folders, free ports):** `npm run recovery:drill` PASSED, 7 of 7 stages.
  - Dataset built through the real API and CLI: project `09e306f3-2d86-4e80-bf08-fd70904e3820`, imported journey, Run A `caec6219-ae36-4401-a29f-9ac12da8d7e9` (accessibility scan, passed), a baseline approved from Run A's first screenshot, demo look changed, Run B `75774463-3f1d-4723-844b-ba6a7856c24d` (scan, passed), a comparison of Run B with the baseline, two single-run reports and one comparison report. 1 project, 1 journey, 2 runs, 1 baseline, 1 comparison, 3 reports, 6 report-referenced images; 38 files, 735,944 bytes.
  - The service and the demo it started were stopped by handle; both exited (SIGTERM) and their ports were confirmed closed before copying.
  - Backup created and verified; restore preview wrote nothing (file hashes of the whole work folder unchanged); restore into a new folder succeeded; a second restore into the same folder was refused.
  - Before any startup, all 38 restored files equalled the original byte for byte. A separate service on the restored folder (own port; its approved origin pointed at nothing, so no run could happen) served identical projects, journeys, both runs, reports list, comparison detail, 6 images and 12 report files (zip, HTML, Markdown, manifest of each of 3 reports), and listed exactly 2 runs. Files changed by that startup: none. The original data was unchanged afterwards and the backup still verified.
- **Unit tests (`server/backup/backup.test.ts`):** valid backup and restore (records equal, files identical); preview creates nothing; changed file, removed file, extra file, missing manifest, unsupported format version, unsupported schema, non-complete state and wrong format rejected; absolute, escaping, drive, backslash and foreign manifest paths rejected; duplicate and case-conflicting entries rejected; a symbolic link rejected (skipped where links need a privilege); an existing destination, even empty, refused and left alone; copy failure leaves no folder; overlap refused; temp store file refused. Corruption was only ever applied to a COPY or a throwaway backup.
- **CI, first Day 19 commit `2909206`:** run [49851121793](https://github.com/rafsancoder/journey-ledger/actions/runs/49851121793), event push: **FAILED**, 504 tests passed and 1 failed (the accessibility test timeout described in PROGRESS.md); later steps (workflow check, recovery drill) were skipped, so that commit's drill in CI is unverified.
- **CI, final Day 19 source commit `99edcb7`:** run [49852345616](https://github.com/rafsancoder/journey-ledger/actions/runs/49852345616), event push, checked out `99edcb7`, **success**: 505 tests passed (0 skipped on Linux), build, smoke, whole-workflow check, and the recovery drill (7 of 7 stages on Ubuntu 24.04, Node 24; services exited with code 0; 38 files identical; no startup changes). The run of the docs commit that records this was not checked.
- **Not verified:** live (running service) backups, other operating systems, restoring with a different build, restoring an older store version, a backup moved to another disk, power-loss durability, very large data.

## Day 18: integrated workflow and candidate 0.2.0 (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Chromium 160.0.8195.19; CI: ubuntu-24.04, Node 24)

- **Candidate:** commit `8dd459716413158973c84d58b36e0955ae627420`, version 0.2.0.
- **Clean checkout (local):** fresh `git clone` at that commit (0 changed files), `npm ci` (0 vulnerabilities), `npm run browser:install`, type check, lint, format check, build, `npm test` 483 passed and 1 skipped (33 files), then `npm run workflow:check`: PASSED, 11 of 11 stages.
- **Demonstration identities (synthetic):** project `a4295b62-0cec-4ee6-b3be-9b5c8c4f69eb`, journey `0dbb1cb9-101c-4fee-a2b0-067751b03057`, Run A `a57643df-238b-47fa-95cf-84c7e0ecc204` (CLI exit 0, passed), controlled change (demo look `changed`; journey steps verified identical afterwards), Run B `8a2d9983-8c85-475f-b51b-5af04162f2dd` (CLI exit 0, passed). Both saved runs belong to the same project and journey; the step-1 images differ (different hashes) and each screenshot shown is the selected step's own capture of its run. Neither run had a scan (the CLI cannot request one); the page and the report say so. The export was reached through the dashboard button; its ZIP (85,856 bytes, 6 images) matched the recorded checksum, the manifest and the stored images. Offline (service, demo and dashboard stopped, ports confirmed closed, non-file requests aborted): 6 of 6 images, 0 scripts, 0 network requests, 0 console errors.
- **CI (inspected):** run [49841915358](https://github.com/rafsancoder/journey-ledger/actions/runs/49841915358), event push, head and checked-out commit `8dd4597` (no merge revision), **success**: type check, lint, format, 484 tests (33 files, 0 skipped), build, smoke, example, whole-workflow check (11 of 11 stages, 6 images, ZIP 115,523 bytes) and artifact uploads; the failure-only upload was skipped.
- **Compatibility checked by existing or new tests:** old single-run report records load (new store test); malformed comparison record refused without touching the file (new); portable journey file format 1 import and export (existing `cli/journeyFiles.test.ts`, `server/journeyImport*.test.ts`, and the workflow itself); CLI envelope 1 and exit codes (existing `cli/cli.test.ts`; the workflow reads outcome and exit code and rejects anything but a confirmed pass); single-run export and download (existing and Day 17 tests); comparison eligibility (Day 16 tests). Not tested: opening a comparison-containing data file in a 0.1.0 build (assessed by reading its validation code only).
- **Release draft:** `v0.2.0` (draft, prerelease) targets the candidate commit; no tag exists; `v0.1.0` draft still targets `81ba93e`.
- **Not verified:** other OSes, browsers and Node versions, screen readers, external users (Day 11 session pending).

## Day 17: export comparison (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, Chromium 160.0.8195.19; CI: ubuntu-24.04, Node 24)

- **Local tests:** 12 server tests (`server/reports/comparisonReport.test.ts`, real runs, real scans, real files) and 5 UI tests added to `compare.test.tsx`. They cover: exact ordered pair in record, HTML, Markdown and manifest (and the swapped order), identical step ids kept apart by role with byte-for-byte stored images, a missing image as a gap (never another image), a wrong-run and a doubly-owned artifact as a 422, invalid, identical, missing, active and cross-journey pairs (nothing published), a write failure (no ready download, no leftover staging folder), a finished report unchanged after journey edits and another export, single-run export and download still working, hostile text as data (edited copies of real runs), UI: disabled for ineligible pairs, pair captured at press time while the selection changes, a lost acknowledgement as unconfirmed with exactly one request, a refusal with the pair named, and only a report created (runs and baselines unchanged).
- **Real demonstration:** see PROGRESS.md (6 of 6 images offline, 0 scripts, 0 non-file requests, 0 console errors). Screenshot `docs/images/07-comparison-report-offline.png`.
- **CI (inspected):** run [49837575272](https://github.com/rafsancoder/journey-ledger/actions/runs/49837575272), push, source commit `c5e2d90`, **success** (33 files, 482 tests passed on Linux; no workflow change was needed because `npm test` picks up the new tests). The later docs commit has its own run.
- **Local:** `npm run check`: 481 passed, 1 skipped (POSIX-only test); build passed.
- **Not verified:** other browsers, double-click from a file manager, Markdown in other viewers, screen readers.

## Day 16: compare runs (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, Chromium 160.0.8195.19; CI: ubuntu-24.04, Node 24)

- **Local:** `npm run check` and `npm run build` passed: 32 test files, 464 passed, 1 skipped (the POSIX-only Ctrl+C test). New: 20 model tests (`shared/runComparison.test.ts`), 3 routing tests, 17 UI tests (`compare.test.tsx`) that use a real service, real Chromium runs of the demo (two passing scanned runs, one passing unscanned run, one genuine failure after a controlled change of step 3's expected text, one run of another journey), the real artifact URLs and the saved data file (byte-identical before and after viewing, swapping and choosing steps; no runs added).
- **Covered:** two eligible runs, changed and reordered definitions, only-in-one-run versus skipped versus not reached, unloadable image stays unavailable, not-scanned and skipped scans are not zero, compatible versus incompatible scans (engine, profile, viewport, checkpoint, definition, truncated entries), invalid, identical, missing and cross-journey selections, swap and refresh keep the ids, a slow answer for an earlier pair is discarded. **Not covered by a UI test:** an active run (covered by the pure model; a real run cannot be held in "running" deterministically); screen-reader behaviour.
- **Mutation check:** removing the stale-answer protection made the quick-selection test fail; restored.
- **Flakiness found and fixed (not hidden):** with one test worker per core, a full run failed in 2 of 3 attempts on different real-Chromium tests (a CLI interrupt test and the baseline end-to-end test, both time-limit based). With `maxWorkers: 4`, 3 of 3 full runs passed (about 62 s).
- **Real demonstration:** one synthetic journey run twice on the demo with the journey and step ids kept. Run A `a5699834-2917-406e-838d-8364762172b9` passed; Run B `ecc15789-dbf0-4e8a-adbc-300c2fa447c0` failed at step 3 after the expected text was changed from "Task complete" to "Task NOT complete". The page showed both results, the changed step, each run's own screenshot (the failure screenshot for B) and B's scan as skipped. Screenshot: `docs/images/06-compare-runs.png` (captured with real Playwright Chromium; a 390 px wide layout was also viewed). Isolated temporary data and spare ports; the user's real data was not used; the processes started for it were stopped by process id.
- **CI (inspected):** run [49670944368](https://github.com/rafsancoder/journey-ledger/actions/runs/49670944368), event push, source commit `9ecdba6d21f37533b4bfb466303c7fef8cbf6f11`, concluded **success** (32 files, 465 tests passed, 0 skipped on Linux; type check, lint, format, build, smoke and the Day 15 example all passed). The later docs commit has its own run.

## Day 15: runnable CI example (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Chromium 160.0.8195.19; CI: ubuntu-24.04, Node 24)

- **Local:** `npm run check`: 30 test files, 424 passed, 1 skipped (the POSIX-only Ctrl+C test); `npm run build` passed. 16 new tests in `examples/ci-import-run/run.test.mjs`: REAL (normal run with consistent ids, report, cleanup and re-run over its own output; refusal to overwrite unrelated files; a controlled functional failure gives exit 1 with diagnostics kept; a file the CLI refuses gives exit 2; an impostor listener on the service or demo port is never attached to and receives no POST) and SIMULATED CLI (unconfirmed exit 3, malformed, empty, unsupported version, contradictory exit code, hang beyond the wait limit, run unconfirmed, run result for another journey, CLI that cannot start, interruption): never success, never a plain functional failure.
- **Clean clone (local):** `git clone` of commit a7548bf into a new folder, `npm ci` (0 vulnerabilities), `npx playwright install chromium` (already cached, nothing downloaded), `npm run example:ci`: PASSED, exit 0, report saved, cleanup ok.
- **Known gap in the tests:** the "exit code contradicts the envelope" test passes even without that specific check (a later check also yields "unconfirmed"), so it shows safe behaviour, not that one check in isolation.
- **CI (inspected):** run [49664375694](https://github.com/rafsancoder/journey-ledger/actions/runs/49664375694), event push, source commit `a7548bfcb2c8bc8788165260e2e722dde771dfd0`, concluded **success**. Step "Example - import and run a journey": success (PASSED, exit code 0, visual unreviewed, cleanup ok); step "Upload example diagnostics": success (artifact `example-ci-import-run`, 49,366 bytes, retention 7 days). The later docs commit has its own run.
- Not verified: macOS; Windows console Ctrl+C; any application other than the synthetic demo.

## Day 14: portable journey files (2026-12-16, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, headless)

Local results (CI result for the pushed commit is recorded below only after that run was inspected):

- `npm run check` (typecheck, lint, format check, tests): 29 test files, **408 passed, 1 skipped** (the POSIX-only Ctrl+C child-process test). New: 14 format tests, 14 service tests (12 over real HTTP with a real store, 2 persistence-failure tests), 21 CLI tests. `npm run build` and `npm audit` (0 vulnerabilities) passed.
- **Simulated vs real.** Scripted fake service: lost apply answer (exit 3, exactly one apply request, no history lookup, no id printed), Ctrl+C in flight (130), 400/500/wrong-shape answers, export write failures. The failed disk write is simulated by making the final rename fail with ENOSPC (data file byte-identical, no temp file, store still usable afterwards). **Real:** export from one project, preview into a second (data file bytes and mtime unchanged), apply (new journey and step ids, identical definition and order, source journey unchanged, no runs added), then `run` of the new id in real Chromium against the demo (exit 0, 3 screenshots); the same flow through `npm run --silent cli -- ... --json` in a child process (clean JSON, exit codes preserved).
- **Mutation checks.** Pointing the preview call at the apply route failed 4 CLI tests; disabling the untrimmed-text rejection failed 2 format tests; both restored and re-run green.
- **Manual end-to-end** with real processes on spare ports and a temporary data folder: export (exit 0), second export to the same file (exit 2, file unchanged), preview (exit 0, destination had 0 journeys afterwards), apply (exit 0, journey created), run of the new id (exit 0, PASSED, 3 of 3 steps). The service and demo processes started for it were stopped by process id.
- `npm run smoke` now also exports, previews, applies and runs the copy: 20 assertions passed locally.
- **CI (inspected):** run [49661987414](https://github.com/rafsancoder/journey-ledger/actions/runs/49661987414) for source commit `08e7c416614f14287fa2e30970a153b06e70ff62` concluded **success**: every step passed (type check, lint, format, tests: 29 files, 409 passed, 0 skipped on Linux; build; smoke: 20 assertions, PASSED). This is the run of the Day 14 source commit only; the later docs commit is a separate run.
- Not verified: Windows console Ctrl+C; behaviour of an imported journey against an application other than the demo.

## Day 13: command-line interface (2026-12-15)

**Local (Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19).**

| Check                                                                                       | Result                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (type check, lint, format, all tests)                                       | Passed: 25 files, **358 passed, 1 skipped** (359). The skip is the POSIX-only Ctrl+C child-process test                                                                                |
| `npx vitest run cli`                                                                        | 32 passed, 1 skipped, about 17 s: pure parsing; scripted fake service; real service + real Chromium; real child processes                                                              |
| Mutation check: exit code for "unconfirmed" changed 3 to 1 in `commands.ts`, then restored  | 6 CLI tests failed as they should; passed again after restoring                                                                                                                        |
| `npm run build`                                                                             | Passed                                                                                                                                                                                 |
| `npm run smoke` (now also runs the CLI against the real processes)                          | Passed: 16 assertions including `cli: run ... exited 0` and `cli: status ... "passed"`                                                                                                 |
| Real CLI by hand against the real service and demo (spare ports 48787 and 44180, temp data) | Passing journey: exit 0, 2.8 s total through `npm run --silent cli --`; failing journey: exit 1; `status`: exit 0; down service: exit 2 with the start command; missing option: exit 2 |
| `--json` through the quiet npm wrapper                                                      | stdout parsed as one JSON object (no npm banner); progress lines went to stderr                                                                                                        |

What the tests prove, by kind. **Real** (service, run manager, Chromium, demo site): a passing run is exit 0 and the
saved run agrees; a failing journey is exit 1 and is reported as failed with its failed step; a second start while a run
is active is a confirmed `run_busy` rejection (exit 2); `status` of a finished run. **Real service with a simulated
browser launcher** (to hold the run open): a wait deadline gives exit 3, leaves the saved run `running`, and the service
later finishes it as `error`, which the CLI then reads. **Scripted fake service:** a lost start answer (socket
destroyed) is exit 3 with exactly one POST and no history lookup; a malformed acceptance; busy and missing resources;
redirect refusal; wrong-shape bodies; a request that never answers cannot outlive the waiting time; retries of safe
reads; in-process interrupt (exit 130, run id kept, no further requests, only GET and one POST ever sent); interrupt
while the start is in flight. **Child processes:** `--version`, `--help`, bad option (exit 2); the quiet npm
invocation returns exit codes 0, 1 and 2 and clean JSON; `JOURNEYLEDGER_API_URL`.

**Remote: GitHub Actions run 49649569734** (workflow CI, event `push`, branch `main`, source commit
`1a2db282987d19064b8dada495c88726796bfdf2`, checked out as that SHA). Every step passed: the tests ran **25 files, 359
tests, 0 skipped** (the POSIX Ctrl+C test that is skipped on Windows ran on Linux and passed, about 0.5 s), and the
smoke test passed including its three CLI assertions. The job took about 4 min 53 s. The failure-diagnostics upload was
skipped, as nothing failed.

**Not verified.** Ctrl+C in a real Windows console; macOS;
Node versions other than 26 locally and 24 in CI; very long waits.

## Day 12: continuous integration (2026-12-15)

**Local (Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19).**

| Check                                                                                       | Result                                                                                          |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run smoke -- --out <folder>`                                                           | Passed, exit 0, 2.7 s: 13 assertions; `run.json`, `step-1.png` (11,358 bytes), two logs written |
| The same script with one expected text altered in a temporary copy (deleted afterwards)     | Failed as intended: exit 1, last log lines printed, processes stopped                           |
| `npm test -- --reporter=default --reporter=junit --outputFile.junit=test-results/junit.xml` | Passed: 24 files, 326 tests, 0 failures, 0 skipped, JUnit file written                          |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run check`                | Passed, exit 0                                                                                  |
| Workflow YAML                                                                               | Parsed by GitHub and executed (below). No separate linter such as `actionlint` was run          |

**Remote: GitHub Actions run 49533420649** (workflow CI, event `push`, branch `main`, source commit
`be90bb2b3b516660334f62fe92263d51fd3b9b8c`; the log shows the same SHA fetched and checked out. A push run
tests the pushed commit itself, with no merge revision). Image `ubuntu-24.04` (release 20261129.29),
Node v24.22.3.

| Step                                          | Result                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm ci`                                      | Passed: 231 packages added in 4 s, 0 vulnerabilities reported                              |
| `npx playwright install --with-deps chromium` | Passed: Chrome for Testing 160.0.8195.19 (Playwright chromium v1259) downloaded, about 4 s |
| Type check, lint, format check                | Passed                                                                                     |
| Unit, integration and browser tests           | Passed: 24 files, **326 tests** (same count as locally), 149 s; JUnit file written         |
| Production build                              | Passed                                                                                     |
| Chromium smoke test                           | Passed: all 13 assertions, about 2 s                                                       |
| Upload diagnostics                            | Skipped (only on failure); 0 artifacts were stored                                         |
| Whole job                                     | Success, 3 min 21 s                                                                        |

**Not verified.** A failing run on GitHub (so the diagnostics upload has never executed there, and no
broken commit was pushed to find out); a pull-request run; the manual trigger (checked in the follow-up
below if recorded); Windows or macOS runners; other Node versions; actionlint.

## Day 11: commands run (2026-12-15, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, headless)

| Check                                                                                                                            | Result                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starting state: `git status`, `git ls-remote origin main`, draft release                                                         | Passed: clean, `main` = `d1020cf`, draft prerelease targeting `d1020cf`                                                                                                                |
| Documented start-up (`$env:JOURNEYLEDGER_DATA_FILE="data/demo/journeyledger.json"`, `npm run dev`, `npm run demo:seed`)          | Passed: data file created under `data/demo`; user's real `data/journeyledger.json` unchanged (1,127 bytes, same date)                                                                  |
| Report generation with that data location, **before** the fix                                                                    | **Failed** 2 of 2: HTTP 500, `EPERM … rename … .tmp-…`                                                                                                                                 |
| The same, after the `vite.config.ts` change                                                                                      | Passed 4 of 4 (HTTP 201)                                                                                                                                                               |
| Day 10 workflow script from the in-repository data folder (approve, unchanged compare, controlled change, compare, scan, report) | Passed, no console errors. One earlier run of it failed because the data folder still held baselines from an aborted attempt (my set-up, not a defect); rerun on a fresh folder passed |
| Real-app checks of F-02, F-03, F-04                                                                                              | Passed (hint and notice text, `aria-describedby`, focus on the report heading)                                                                                                         |
| `npm run check`                                                                                                                  | Passed: exit 0; 24 files, **326 tests** (323 + 3 new)                                                                                                                                  |
| `npm run build`                                                                                                                  | Passed: exit 0                                                                                                                                                                         |
| Cleanup                                                                                                                          | Only processes started for this work were stopped by process id; ports 8787, 4180, 5173 free; `data/demo` removed (my own folder)                                                      |

**Not tested.** Another operating system; the Vite watcher fix on macOS or Linux (not needed
there, not checked); a human participant; narrow-width layout of the new "Jump to" row (it wraps,
not measured); the clean-clone install again (no dependency or lockfile change).

## Day 10: commands run (2026-12-15, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, headless)

The candidate commit is the one that begins `day-10: document, verify, and prepare the initial
release`; its full SHA is in the draft release and the handoff. Everything below was run on that
commit, in a fresh `git clone` of it (no `node_modules`, no `data`), except where stated.

| Check                                                                             | Result                                                                                                          |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `git clone` of the candidate commit, `git status`                                 | Passed: clean, nothing untracked                                                                                |
| `npm ci` (committed lockfile)                                                     | Passed: exit 0 in 5 s, 0 vulnerabilities reported                                                               |
| `npm run browser:install`                                                         | Passed: exit 0 (Chromium 160 was already cached on this computer, so the download itself was **not** re-tested) |
| `npm run check` (typecheck, lint, format check, tests)                            | Passed: exit 0; 24 test files, **323 tests**, about 46 s                                                        |
| `npm run build`                                                                   | Passed: exit 0                                                                                                  |
| `npm audit` (working copy)                                                        | Passed: 0 vulnerabilities                                                                                       |
| `npm run dev` + `npm run demo:seed` from the README                               | Passed: service 8787, demo 4180, web app 5173 all listening; 4 journeys seeded                                  |
| Core workflow through the web interface in real Chromium                          | Passed, no console errors (see below)                                                                           |
| Report ZIP extracted, opened from disk after the app was stopped, network blocked | Passed: 9 images loaded, 0 `<script>`, 0 non-file requests                                                      |
| Stop and start again on the same data file                                        | Passed: 3 runs, 1 report, 2 baselines still present                                                             |
| Ports 8787, 4180, 5173 after each stop                                            | Free (only processes started for this work were stopped, by process id)                                         |

**Workflow detail** (isolated empty data file, demo journey "accessibility page"): run with scan
(Passed, 2 rules with violations: `button-name`, `label`) -> 3 of 3 unreviewed -> approved steps 1 and 3
as baselines -> unchanged run compared: 2 matched, 1 unreviewed -> `demo:theme -- changed` ->
run with scan, compared: functional Passed, **2 changed**, 1 unreviewed; the scan now reports 3 rules
(adds `color-contrast`) -> report generated, 7 images. The comparison used baseline version 1.
The first (working-copy) run of the same script recorded 6,574 of 1,024,000 differing pixels
(0.64%) for the changed steps; the clean-clone run was checked for "2 changed" but its pixel count
was not read.

**Screenshots.** Five images in `docs/images/` were viewed before being added. The comparison image
was re-taken once because the first capture was taken before its images had loaded; see
[images/README.md](images/README.md).

**Not changed by Day 10.** No source file changed, so no regression test was added. The version
bump touches only `package.json` and `package-lock.json`.

**CI.** The repository has no workflow files (`.github` does not exist), so there is no CI result
to inspect. This is a gap, not a pass.

**Not tested.** macOS and Linux; Node versions other than 26.15.0; a first-time Chromium
download on a computer without the cache; Firefox, Safari, real phones and screen readers; a real
disk-full failure; two service processes on one data folder (unsupported); the Markdown report in
a second viewer; the draft release page in a browser after creation (see the handoff).

## Day 9: commands run (2026-12-15, Windows 11 Pro 10.0.26300, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, headless)

| Command                                                       | Result                                                                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (final)                                       | exit 0: typecheck, lint, format, 24 files, **323 tests** (318 before: 5 new, plus extended assertions in 3 existing tests) |
| `npm run build`                                               | exit 0                                                                                                                     |
| `npm audit`                                                   | found 0 vulnerabilities                                                                                                    |
| Clean copy of the working tree in an empty folder: `npm ci`   | exit 0 (5 s), 0 vulnerabilities                                                                                            |
| `npm run browser:install`                                     | exit 0 (Chromium already present)                                                                                          |
| `npm run dev` then `npm run demo:seed`                        | service, demo site and Vite up on 8787, 4180, 5173; seed added 4 journeys                                                  |
| Smoke run of "Demo: start task (should pass)" through the API | passed, 3 screenshots                                                                                                      |
| `npm run check` in the clean copy                             | exit 0, 323 tests                                                                                                          |

The clean copy first failed typecheck because my copy command excluded every folder named `data`
(including the tracked `src/data`); that was my mistake in the copy, not a project defect, and the
re-run above is after correcting it (the tracked-file list was then compared with the copy).

New or extended automated checks: `server/integration.test.ts` (final-save retry; persistent save
failure frees the slot and restart recovers; two simultaneous HTTP starts give 202 + 409; damaged
storage answers `store_corrupt` on reads and writes and the file stays byte-identical); the offline
report test now also opens the package at 360 px; the approval tests assert focus moves and returns
and that the active baseline's own screenshot is not offered again; a UI test for Overview with a
skipped scan. Failure paths already covered by earlier days were reused, not repeated: failed
assertion with skipped steps and a later run, run time limit, stalled scan, screenshot failure
keeping the functional result, scan skipped/error not read as clean, missing artifact, interrupted
run recovery, failed export publishing nothing, late updates to a finished run refused.

Real-browser and manual checks (isolated data in the scratchpad; the repository's `data/` was never
touched; every process started was stopped by its own PID and the three ports were confirmed free):
the full workflow described in PROGRESS; unknown record URLs; keyboard operation of the project
form, the run button, the approval review, the mobile menu; layout at 360, 768 and desktop widths
on every main route after the fixes; a real kill of the service during a run (no Playwright browser
left; the run became Interrupted with the open step Skipped); path and origin probes; the
8-megapixel and 150 MB timing script and the 200-run store timing (throwaway scripts, not in the repo).

### Not verified on Day 9

- macOS, Linux, Firefox, Safari, real phones, screen readers; Windows 11 with Chromium only.
- A full-disk or permission failure on the real data folder (simulated by a faulty store only).
- The responsive fixes have no automated test; an automated layout test would need a real browser per page.
- Concurrency between two service processes (not supported).
- Whether the new narrow-screen CSS looks right in every state (only the pages above were measured).

## Day 8: commands run (2026-12-15, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, fflate 0.8.4)

| Command                         | Result                                                          |
| ------------------------------- | --------------------------------------------------------------- |
| `npm run check` (after changes) | exit 0 (typecheck, lint, format check), 23 files, **318 tests** |
| `npm run build`                 | exit 0; CSS 26.3 kB (5.8 kB gzip), JS 337 kB (96.9 kB gzip)     |
| `npm audit`                     | found 0 vulnerabilities (with fflate 0.8.4)                     |

The first full run after the UI work failed one test (the old placeholder test expected Reports to
be a placeholder). It was corrected to use Settings and the suite was re-run to green; the earlier
failure is not hidden. Library facts: `npm view fflate` gave 0.8.4, MIT; `npm view jszip` gave
3.10.2, "MIT OR GPL-3.0-or-later".

### Automated, by area (27 new tests)

- Real Chromium + real demo site + real services (`server/reports/reports.test.ts`, 19): an
  accessibility journey run three times (baseline approved from run A, run B matched, the demo look
  changed for run C); a report for run B has two real matched comparisons, a real scan (2 rules,
  2 node entries), 3 screenshots, step 2 shown as "no approved baseline" and a ZIP with exactly
  `index.html`, `manifest.json`, `report.md` and generated `assets/img-NNN-xxxxxxxx.png`; the HTML
  has no script, no `<link>`, no `/api/`, no remote `src`, and only dequeuniversity `href`s; HTML
  and Markdown print the same four results and counts; the baseline version and id used are
  present; asset bytes equal the recorded files; assets are stored once per distinct content;
  a report for run C shows real changed comparisons with pixel counts; a failed run exports with
  its failure, skipped step, failure screenshot and a skipped scan that is not worded as clean; an
  unscanned run says "Accessibility was not scanned for this run."; approving a new baseline and
  editing the journey and project afterwards change nothing in an earlier report (ZIP and HTML
  byte-identical) and a new report gets a new id; explicit comparison ids are respected, another
  run's id, an unknown id and duplicates are 400; unknown run 404; bad body or extra fields 400;
  an active run 409; a scan pointing at another run 422 and nothing published; a deleted screenshot
  file is an explicit gap with the result kept and coverage incomplete; a damaged baseline file is
  `file-invalid`; a failing write publishes nothing and leaves no folder, and a retry works; a
  deleted package leaves the record, reports `packageAvailable: false` and 404 `package_missing`,
  and file names such as `../model.json` are refused; `reconcile` removes `.tmp-*` and unrecorded
  folders and keeps finished reports; reports, detail and files survive a restart through the real
  HTTP API; an edited **copy** of a real run holding `<script>`, quotes, backticks, pipes, newlines,
  a `javascript:` help URL and a snippet containing a fence stays inert (no raw tag, no unsafe
  `href`, fences not closable, every Markdown table row has the header's column count); the
  extracted package opened with `file://` in Chromium with every non-file request aborted and the
  context offline shows all images, no script and no console errors; helper tests for fences,
  code spans, inline escaping and https-only links.
- UI against the real service with synthetic runs (`src/features/reports/reports.test.tsx`, 8):
  empty state; Generate report offered only for a finished run and states what it does not do;
  not offered while running; a generated ready report shows the extraction steps, a download link
  to the ZIP, a sandboxed frame and a real Markdown text tab; a report with a gap is "Ready,
  evidence incomplete" with the gaps listed; a refused generation shows the reason and publishes
  nothing; the list reopens after a service restart; a deleted package shows the error state with
  no download link and the record kept.

### Real walkthrough (isolated temporary data file, repo `data/` untouched)

Service, demo site and Vite started with a temporary data file; `npm run demo:seed`. Through the
API: ran "Demo: accessibility page" with a scan (run A), approved baseline v1 for steps 1 and 3,
ran again (run B) and compared, switched the demo look with `npm run demo:theme -- changed`, ran
again (run C) and compared: **steps 1 and 3 changed, 6,574 differing pixels each**, step 2 skipped
(no baseline); also ran "wrong expected text" (failed at step 3, skipped step 4). In the browser
pane: opened run C, pressed **Generate report** (nothing else ran), the report page opened
("Ready", 7 images, 114 KB), the HTML preview showed the report with all 9 images loaded, and the
download link pointed at `package.zip`. Downloaded the ZIP over HTTP (116,547 bytes) and extracted
it with `Expand-Archive` into a separate folder: `assets/` (7 PNGs), `index.html`, `manifest.json`,
`report.md`. A report for the failed run was generated too (functional `failed`, scan `skipped`).
Then **the service, demo site and Vite were stopped (by PID; ports 8787, 4180, 5173 confirmed
free)**, and with the browser context offline and every non-file request aborted, Chromium opened
`index.html` from the extracted folder: 9 images loaded, 0 scripts, 0 non-file requests, 0 console
errors, 14 tables. `report.md` was rendered with `marked` 18.4.1 installed in a throwaway folder
outside the repository: 13 tables, 9 images (all loaded offline), 6 code blocks, 0 script elements,
and the rule links pointed at dequeuniversity.com. This run's scan genuinely found 3 rules with
violations in the changed look (the two deliberate ones plus a contrast rule).

Problem found and fixed during the walkthrough: the first HTML response carried a `sandbox` CSP
directive, which made the document's origin opaque so `img-src 'self'` blocked every image; the
header no longer includes `sandbox` (the app's preview iframe is sandboxed instead). A fully opaque
iframe (`sandbox=""`) also rendered blank in the embedded browser, so the preview uses
`allow-same-origin` with no script permission (D-028). After the fix the preview showed all images.

### Not verified on Day 8

- Opening `index.html` in browsers other than Chromium, on other systems, or by double-click from a
  file manager (the offline check used Chromium with `file://`, which is the same path).
- Markdown in other viewers (GitHub, VS Code preview, Obsidian); only `marked` was used.
- A real disk-full, a crash between the folder rename and the record write, and antivirus locking
  of the folder (simulated or reasoned about only).
- Large reports near the 200-image and 150 MB limits (the limit logic exists but was not exercised
  with that much data).
- Screen-reader and keyboard walkthrough of the new screens and of the exported HTML; keyboard
  reachability was checked only by the skip link taking focus first (a test) and reading the DOM.
- The new screens and the exported HTML were not scanned with axe.

## Day 7: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19, axe-core 4.14.1)

| Command                         | Result                                                           |
| ------------------------------- | ---------------------------------------------------------------- |
| `npm test` (code, no new tests) | 18 files, 249 tests passed (existing suite vs the Day 7 changes) |
| `npm run check` (after)         | exit 0 (typecheck, lint, format check), 21 files, **291 tests**  |
| `npm run build`                 | exit 0; CSS 25.8 kB (5.7 kB gzip), JS 325 kB (94.5 kB gzip)      |
| `npm audit`                     | found 0 vulnerabilities (with axe-core 4.14.1)                   |

Engine facts checked: `npm view axe-core` 4.14.1 (MPL-2.0); `@axe-core/playwright` 4.14.1 exists
but was not used (D-023); a node check of the installed engine showed `axe.source` is a string
and the requested tags select 62 (`wcag2a`), 3, 1, 3 and 1 rules (`wcag2aa`, `wcag21a`,
`wcag21aa`, `wcag22aa`), 105 rules in all. A throwaway script (deleted) ran the real runner on
the demo's `/a11y` page before the tests were written: 2 violations (`button-name` on `.icon`,
`label` on `input`), 13 passed rules, 50 inapplicable, 140 ms.

### Automated, by area (42 new tests)

- Real Chromium + real axe-core + the real demo site (`server/accessibility/accessibility.test.ts`,
  16): the fixture serves problems only on `/a11y` and a corrected page on request; scanning off
  leaves no record; steps pass while exactly the two deliberate rules are reported with targets
  `input` and `.icon`, page URL, checkpoint (final step id, position 3), viewport, engine
  version, profile, times, nearby screenshot id; the run has no notes and no error (popup and
  origin guards untouched); a restart reloads the scan; a fixed page gives a NEW run and scan
  without those rules while the first scan's stored JSON is byte-identical; a failed step gives
  `skipped` with a reason and no results; an unreachable base page gives run `error` and a
  skipped scan; too little time gives `skipped`; a scanner that never answers (the engine script
  is replaced in the real page) is stopped at its budget as `timeout`, the browser is really
  disconnected, the steps and run stay `passed`, the slot is free and a following run
  succeeds; a throwing scanner and an unreadable engine answer are `error` with no results and a
  later real scan works; unfinished scans (`running`, `pending`) become `interrupted` on startup;
  an older run has no `accessibility` key; the store refuses a completed scan without results
  and a failed scan with results; the API accepts only a real boolean and saves the
  configuration with the run; every requested tag is supported by the installed engine.
- Synthetic engine-shaped fixtures (`normalise.test.ts`, 9; clearly labelled, not real
  findings): categories kept apart (incomplete → needs review), nested shadow-DOM targets kept,
  `null` and unknown impacts, rule vs node-entry vs distinct-target counts, hostile snippets
  unchanged, the 100-entry cap with omitted count, incomplete or malformed results refused, and
  `safeGuidanceUrl` rejecting http, `javascript:`, `data:`, other hosts, look-alike hosts,
  credentials, ports and non-strings.
- UI against the real service with synthetic scan records (`accessibility.test.tsx`, 17): not
  scanned wording and the new-run button; skipped, timed-out, failed and interrupted scans show
  the reason, no counts and never "no violations"; violations and needs-review separate with
  rule and node-entry counts, impact badges including "Not specified"; no "100%", "certified" or
  score text; a hostile snippet is shown as text (no `img`, no script, no side effect) and a
  nested target keeps its grouping; unsafe help URLs get no link and safe ones open with
  `noopener`; the impact filter (labelled select) including "Not specified"; a clean scan wording;
  list page empty state and ordering; the unticked checkbox sends no scan option and ticking
  it sends `accessibility: true` (request intercepted, no browser started).

### Real walkthrough (Browser pane, isolated temporary data file, repo `data/` untouched)

Started the service, demo site and Vite with a temporary data file and ran `npm run demo:seed`
(the fourth example journey is new). On Test Journeys the checkbox was unticked; ticking it and
running "Demo: accessibility page" gave a passed run and **Scan completed**: 2 rules with
violations (`button-name` "Buttons must have discernible text" on `.icon` and `label` "Form
elements must have labels" on `input`, both Critical), 0 needs review, 13 passed, 50 not
applicable, the page URL, "after the final step (step 3)", viewport, axe-core 4.14.1, the five
tags, scope text, time budget, a link to the nearby screenshot and the "not the same instant"
note. After `npm run demo:a11y -- fixed` a second scanned run passed and its scan said "No
automated violations detected in this scanned state". The Accessibility list showed both scans;
the first still said 2 rules. After stopping and restarting the service (by PID) the API still
returned both scans with the same counts. At a 375 px viewport the findings page had no
horizontal overflow (document scroll width 375). The sidebar footer was corrected from "Day 6"
text. Processes I started were stopped by PID; viewport emulation was reset.

### Not verified on Day 7

- The new screens were **not** scanned with axe themselves and not tested with a screen reader;
  keyboard operation relies on native controls (checkbox, select, links, `details`) and was not
  walked through by hand. Focus rings come from the existing global style.
- Real needs-review results from a real page (the demo produces none); that shape is only tested
  with synthetic fixtures. Real shadow-DOM or iframe pages were not scanned.
- Other browsers or operating systems; heavy pages near the 100-entry cap or the time budget.
- Reproducing a finding in another tool is documented, not automated.

## Day 6: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19)

| Command                  | Result                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npm run check` (before) | exit 0, 14 files, 202 tests passed (Day 5 baseline)             |
| `npm run check` (after)  | exit 0 (typecheck, lint, format check), 18 files, **249 tests** |
| `npm run build`          | exit 0; CSS 25.3 kB (5.6 kB gzip), JS 304 kB (89.7 kB gzip)     |
| `npm audit`              | found 0 vulnerabilities (with pixelmatch 8.0.0, pngjs 7.0.0)    |

Libraries: `npm view` gave pixelmatch 8.0.0 (ISC, ESM, ships types), pngjs 7.0.0 (MIT, node

> = 14.19), @types/pngjs 6.0.5. pixelmatch's README (read in `node_modules`) gives defaults
> threshold 0.1, `includeAA` false, and requires equal dimensions; `effectiveSettings()` reads the
> installed versions at run time and a test asserts they are recorded.

### Automated, by area

- Arithmetic on small synthetic PNGs: identical images give 0 differences; a 40×20 block gives
  exactly 800 differing pixels and 800 / (w×h) percent (not per channel); threshold 0.1 vs 0
  on the same pair gives 0 vs every pixel (sensitivity and allowed count are separate); a
  different size is reported, never resized; empty, truncated, corrupt, oversized and
  absurd-header files are refused with a named reason.
- Workflow (no browser): unreviewed is not a pass; approval keeps scope, context, source ids and
  a private image copy; ineligible candidates (failure screenshot, other run, other step, failed
  run or step, no evidence, missing, corrupt or wrong-size file, unrecorded capture context) are
  rejected and leave no baseline or stray file; matched, changed, incompatible (size, browser
  major version, scale, profile, missing context) and error (missing, corrupt, tampered
  baseline) results; a failed diff write is an `error`, not a success; one comparison at a time;
  v2 replaces v1 while v1, its image and earlier comparisons stay byte-identical; stale and
  overlapping approvals give a conflict and no orphan files; runs used by a comparison survive
  the 200-run cap; a journey edit (selector) needs fresh review, a rename does not; the saved
  run snapshot is used; other viewports and steps are separate; HTTP statuses; restart; a Day 5
  (version 2) file upgrades to 3; a damaged baseline record is reported and not overwritten.
- UI against the real service: unreviewed state, review panel, approve, cancel, failed run,
  conflict message, matched, "Functional checks passed · visual change detected", comparison
  viewer (three images, legend, settings, original links), approve v2 from the viewer, old
  comparison still on v1, incompatible explanation, Visual Changes list after a restart.
- Real Chromium end to end (`server/visual/endToEnd.test.ts`): A approve v1, B unchanged run
  matches (0 of 1,024,000 pixels), C change the demo look, D run passes and both compared
  steps are changed, E approve v2, F matches v2, G the earlier comparison is byte-identical and
  still on v1; the demo's default page is byte-identical to the Day 5 page.

### Real walkthrough (Browser pane, isolated temporary data file, repo `data/` untouched)

Ran the desktop journey from the UI; every screenshot Unreviewed; opened the review panel
(image, project, journey, step, viewport, `chromium 160.0.8195.19`, OS, locale, time zone);
approved step 1 in the UI and step 3 by API. After `npm run demo:theme -- changed` a new run
passed and steps 1 and 3 were compared as changed: **6,574 of 1,024,000 pixels (0.64%)**; step
2 was skipped as unreviewed. The comparison page showed baseline v1, current and difference
(red button area) with legend and settings. Approved v2 for steps 1 and 3; a new run matched
(0 pixels, v2). The first comparison was byte-for-byte the same afterwards and still said v1.
The API was restarted; Visual Changes still listed everything, the old comparison said "since
replaced by v2". On a 375 px wide viewport the pages had no horizontal overflow. Processes I
started were stopped by PID.

### Not verified on Day 6

- Other browsers, operating systems or machines; behaviour with a different font set.
- A real disk-full when saving a diff (simulated by a failing write).
- Screen-reader and automated accessibility audit of the new screens (Day 7 adds scanning);
  keyboard use was reasoned about (native buttons and links) and not exercised by hand beyond
  the tests' role queries.
- Very large images and heavy workloads beyond the enforced bounds.

## Day 5: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 160.0.8195.19)

| Command                  | Result                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npm run check` (before) | exit 0, 12 files, 181 tests passed (Day 4 baseline)             |
| `npm run check` (after)  | exit 0 (typecheck, lint, format check), 14 files, **202 tests** |
| `npm run build`          | exit 0; CSS 24.0 kB (5.5 kB gzip), JS 280 kB (84.7 kB gzip)     |

New automated coverage (real Chromium and the real demo site unless noted):

- **Capture:** three after-step PNGs for a passing desktop run, each linked to its step id,
  1280×800 read from the file and equal to the recorded size, byte size equal to the file, the
  first and last image differ; mobile is a separate run with 390×844 images and its own ids;
  no image data in the JSON file; environment fields present (browser version, Playwright
  version, time zone, scale factor 1, tested revision `unknown`).
- **Failure image:** failing assertion gives two after-step images and exactly one `failure`
  image for step 3, none for skipped step 4.
- **Capture failure:** a store whose writes always fail (simulated disk full): the run stays
  `passed`, all three captures are `failed` with the reason, evidence is `incomplete 0 of 3`,
  and the run summary still says `passed`. Failing run plus failing failure-capture: still
  `failed`, original assertion text unchanged and not replaced by the disk error.
- **Timeout:** run limit 2.5 s on a hanging page: `error/run_timeout`, finished well inside
  15 s, browser disconnected, the cut-off step has no image, step 1 does, evidence
  `incomplete`; a following run passes with three images.
- **API:** image by id (200, `image/png`, inline; `?download=1` attachment with an id-built name;
  bytes equal the file); the same image and run after building a brand-new store, manager and
  server on the same folder ("restart"); unknown id, six traversal spellings (`..`, encoded
  slashes and backslashes, a run-id/artifact-id pair, a drive path), no id, wrong method:
  404 or 405 as JSON; a deleted file: 404 `image_missing` with neither the temp folder nor
  the word "artifacts" in the body; a capture that failed has no image (404).
- **Store and older data:** unsafe ids rejected, atomic write leaves no `.tmp`, folders of runs
  no longer stored are removed, a run without `evidence` loads and reports status `none`, a
  malformed `evidence` is reported as a damaged file and the file is left in place.
- **Viewer (jsdom, runs written straight into the data file):** one image per step with alt
  text, real width and height, open-in-new-tab with `noopener`, download link; no wording that
  claims a comparison passed; settings list with "Unknown" tested revision and "Not recorded"
  for a missing value; "Passed" with "Screenshots incomplete (1 of 3)", failed and skipped
  reasons, also on the run list; failure label and no image for a skipped step; older run with
  no evidence (no alert, no settings); missing image file; running run.

### Real runs (Browser pane, `npm run dev` with a temporary data file; the real `data/` folder was not touched)

1. `npm run demo:seed` added the project and three journeys.
2. Ran, from the Test Journeys page: desktop pass, mobile pass, mobile fail. Results: Passed 3/3,
   Passed 3/3, Failed at step 3 (step 4 skipped).
3. **The PNGs were opened and looked at.** Desktop step 1 shows "Idle", step 2 "Working...",
   step 3 "Task complete" (1280×800); mobile step 1 shows "Idle" at 390×844; the failure image
   of the failing mobile run shows "Task complete" while the assertion expected "Task finished
   successfully", i.e. the real page at the time of failure. The recorded sizes in the store
   (1280×800, 390×844) match the images. Identical steps gave byte-identical files across
   the two mobile runs (9286, 9935, 10232 bytes), which is an observation on this machine only.
4. Stored environment: Chromium 160.0.8195.19, Playwright 1.66.0, Windows_NT 10.0.26300 (x64),
   en-US, a local time zone, light scheme, scale factor 1, JourneyLedger revision `0d8f39d`,
   tested application revision `unknown`. The JSON file contains no PNG data.
5. Endpoint through both the Vite proxy and the service: 200 `image/png`, attachment name
   `journeyledger-run-c343932c-step-3-failure.png`, `nosniff`; unknown id and traversal
   spellings gave 404.
6. Stopped and restarted the whole stack: all three runs, their "complete 3/3" evidence and
   the images were still served.
7. Deleted one PNG behind the app's back: the run page showed "The image file is missing" for
   that step, with the rest of the page intact. (A first version cached images for an hour and
   still showed the deleted one; changed to `no-store` and re-verified.)
8. 375 px: no horizontal overflow, original aspect ratio kept (177×384 thumbnails of 390×844
   images). The only target measured under 44 px was the "Capture settings" toggle (20 px);
   it was then given a 44 px minimum height. That last change was **not re-measured** in the
   browser.
9. Stack stopped by its process id; no listeners left on 5173, 8787, 4180 and no Chromium
   processes left.

### Not verified on Day 5

- The "less than 300 ms of the run budget left" skip path and a screenshot that really times out
  at 3 s: the code exists but no test produces those conditions reliably.
- A genuine full disk or permission error (write failure is simulated), and a page that crashes
  while a screenshot is taken.
- A very tall or very long page, high-DPI displays (device scale factor is always 1) and
  pages with animations or web fonts; only the small demo page was captured.
- Keyboard-only and screen-reader use of the viewer (focus styles reviewed by eye only).
- Identical output on another computer, browser version or operating system (not claimed).
- Firefox/WebKit, macOS/Linux, and the Day 4 items already listed below.

## Day 4: commands run (2026-12-14, Windows 11, Node 26.15.0, npm 11.21.3, Playwright 1.66.0, Chromium 1259)

| Command                           | Result                                                      |
| --------------------------------- | ----------------------------------------------------------- |
| `npm install playwright`          | 0 vulnerabilities                                           |
| `npx playwright install chromium` | Chromium 1259 installed (about 1 GB on disk with extras)    |
| `npm run check`                   | exit 0 (typecheck, lint, format check, tests)               |
| `npm test`                        | 12 files, **181 tests passed**, about 24 s                  |
| `npm run build`                   | exit 0; CSS 23.1 kB (5.3 kB gzip), JS 273 kB (82.8 kB gzip) |
| `npm audit`                       | 0 vulnerabilities                                           |

Tests per file: `shared/validation` 55, `server/app` 21, `server/store` 20, `server/runner/runner`
13, `workflow` 13, `App` 11, `routes` 11, `format` 10, `badges` 9, `runStore` 6,
`stepDraft` 6, `runs` (UI) 6.

New Day 4 coverage:

- **Runner, real Chromium + real demo site (13 tests):** passing Navigate → Click → Assert
  (the assertion step took over 200 ms, proving it waited for the delayed message); failing
  assertion with the later step skipped and a run that is `failed`, not `error`; literal,
  case-sensitive matching (`task complete` and `Task.*` both fail); a second start while one
  runs is refused (two simultaneous starts: exactly one wins) and a later start works;
  run time limit: browser really closed (`isConnected()` false), finished far sooner than the
  30 s navigation limit, next run passes; **off-origin redirect fails clearly and the other
  server receives 0 requests**; HTTP 500 is a step failure; missing element is a step
  failure; unreachable base URL is `setup_failed` with every step skipped and none blamed;
  launch failure is recorded on the run and frees the slot; unapproved target, too many steps
  and unknown journey are rejected and save nothing; a snapshot survives editing the journey
  and a store restart; an orphaned `running` record becomes `interrupted`.
- **Store (6):** a Day 3 version 1 file loads with its data and is upgraded on first write;
  runs persist through a fresh store; a finished run cannot be changed back; interrupted
  recovery; newest-first listing; a damaged run record is reported and the file untouched.
- **API (4):** runner info, start validation (bad ids; extra properties like `url`,
  `executablePath`, `command` are not read), 404/405, 422 for an unapproved target.
- **UI with real service and Chromium (6):** empty states, disabled Run button with the
  reason, run passing and failing journeys from the list and read the detail pages, refresh,
  service restart, overview counts, and the busy message from the service.
- A first version of the request guard passed an off-origin redirect (found by a
  throw-away experiment: the other server was hit once). It was replaced and the test above
  now guards against a regression.

### Real browser walkthrough (Browser pane, `npm run dev`, temporary data file)

1. Started the stack; listeners were on 127.0.0.1 only for 5173, 8787 and 4180.
   `npm run demo:seed` added the project and two journeys; running it again added nothing.
2. Ran "should pass" from the journeys list: landed on the result page, all 3 steps Passed,
   step 3 about 1 s. Ran "should fail": the page showed the live state (step 3 Running, step 4
   Pending), then "Failed at step 3" with the expected text, what the page really said, the
   5 s wait, and step 4 Skipped. Mobile run showed 390×844.
3. Reloaded the page, opened Test Runs and the Overview: both results and correct counts
   ("1 passed · 1 failed").
4. Started a run through the API; a second start returned **HTTP 409 run_busy**. Killed the
   whole process tree mid-run (file still said `running`, no Chromium left), restarted:
   "Marked 1 unfinished run(s) as interrupted"; the run showed Interrupted with steps
   passed, passed, skipped, skipped.
5. At 375 px: no horizontal overflow on runs, run detail, journeys; after a fix every link and
   button measured at least 44 px. At 1440 px the layout matches the Day 2/3 design.
6. Console: no errors from the pages themselves. The only errors seen came from my own
   process kill (connection refused) and a syntax slip I introduced and fixed during the
   session. The real `data/journeyledger.json` was not touched.

## Not verified on Day 4

- A multi-hop redirect chain (only a single off-origin hop is tested), popups, downloads,
  JavaScript dialogs, service-worker blocking, and a blocked sub-resource: the code exists
  but has no dedicated test.
- The persistence-failure path (final save failing twice) and cleanup errors reported in
  notes.
- Chromium launch failure from a genuinely missing browser (simulated by a failing launcher).
- Firefox/WebKit (not supported), macOS/Linux, CI, real phones, screen readers.
- Any hostile or non-local page; the guard is not designed for them.
- Runs of 20 steps or a long journey end to end; the 20-step limit is tested only by
  lowering `maxSteps`.

## Day 3: commands run (2026-12-13, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                | Result                                                       |
| ---------------------- | ------------------------------------------------------------ |
| `npm run check`        | exit 0 (typecheck, lint, format check, tests)                |
| `npm test`             | 9 files, **151 tests passed**                                |
| `npm run build`        | exit 0; CSS 19.9 kB (4.85 kB gzip), JS 261 kB (80.2 kB gzip) |
| `npm audit --omit=dev` | 0 vulnerabilities                                            |

Tests per file: `shared/validation` 55, `server/store` 20, `server/app` 17, `App` shell 11,
`workflow` (UI flows) 13, `format` 10, `routes` 10, `badges` 9, `stepDraft` 6.

What they cover:

- **Validators:** every field, boundary lengths, loopback hosts accepted and remote/
  credentialed/query URLs rejected, path traversal forms, selector engine prefixes, unknown
  step types, malformed payloads, error keys like `steps.2.selector`.
- **Store (real files in a temp directory):** save then reload through a fresh store;
  missing file is empty; malformed JSON and several wrong shapes (wrong version, missing arrays, dangling project reference) raise a corrupt-store error and the
  file is byte-for-byte unchanged; edit preserves `id`/`createdAt` and changes `updatedAt`;
  missing project rejected; **25 overlapping creates all kept**; no temp file left behind.
- **API (real server on an ephemeral loopback port):** CRUD, status codes, non-loopback
  `Host` and `Origin` refused, no CORS headers, 415 for wrong content type, 413 for large
  bodies, 404/405, and a corrupt data file reported as a clear 500 that is left untouched (the message names the file on purpose).
- **UI flows (real service and store behind a stubbed `fetch`):** empty store, create
  project, create a journey with Navigate/Click/Assert steps, remount (refresh), restart the
  service, edit and reorder, persisted; field errors beside fields, focus on first invalid
  field, input kept when the service is down then saved after it returns; overview counts
  and "No runs yet"; no demo text remains.
- **Mutation check:** I temporarily replaced the store's serialising queue with a direct
  call. The overlapping-create test then failed (only 1 of 25 records kept). The change was
  reverted and confirmed gone.

### Real browser walkthrough (Browser pane, Chromium-based, `npm run dev`)

Fresh start with no `data/` directory, then:

1. Projects page showed the empty state. Submitting an empty form showed two errors beside
   the fields, kept the input, and moved focus to "Project name". `https://example.com` was
   rejected with a reason. A valid project saved and showed a success panel.
2. Created a journey with Navigate, Click and Assert text steps; new steps were announced
   in the live region and focus moved to them. Saved; success panel said it has not been run.
3. Reloaded the page: journey listed with project, "Mobile viewport", step summary and
   "Not run". `data/journeyledger.json` inspected on disk: correct content, no temp files.
4. Stopped both processes and started `npm run dev` again: journey still listed.
5. Edited: renamed, moved the Assert step above the Click step, saved. On disk: same `id`
   and `createdAt`, new `updatedAt`, order `navigate, assert-text, click`, same step ids.
   Project select is disabled on edit.
6. Layout at 1440x900, 768x1024 and 375x812: no horizontal page overflow; at 375 every
   visible control measured at least 44px tall; step editor and overview readable.
7. Console: no errors. Both listeners bound to 127.0.0.1 only (checked with
   `Get-NetTCPConnection`). `data/` not reported by `git status`.

## Not verified on Day 3

- Firefox, Safari, real phones, macOS/Linux, CI.
- Screen reader behaviour and an automated accessibility audit (planned Day 7).
- A hand-corrupted file through the real UI (covered by store and API tests only).
- Two browser tabs editing the same record (last save wins by design, untested).
- Any execution of journeys: there is none yet.
- The product hypothesis (see below).

## Day 2: commands run (2026-12-12, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                  | Result                                                      |
| ------------------------ | ----------------------------------------------------------- |
| `npm run typecheck`      | exit 0                                                      |
| `npm run lint`           | exit 0                                                      |
| `npm run format:check`   | exit 0                                                      |
| `npm test`               | 5 files, 48 tests passed                                    |
| `npm run build`          | exit 0; CSS 16.7 kB (4.4 kB gzip), JS 241 kB (74.8 kB gzip) |
| `npm install` (Tailwind) | 0 vulnerabilities reported                                  |

What the 48 tests cover: `summarise` (empty input, per-status counts, resolved findings
excluded, demo-data consistency), `formatDuration` / `formatDateTime` (including invalid
input), `routeFromHash` and the route table (unique ids/paths, every nav href resolves, the
eight required labels in order), badges and `SummaryCard` markup (text labels, `dt`/`dd`),
and App-level behaviour: default overview, one `<h1>`, nav links and `aria-current`, every
route reaching a real page, placeholder and not-found pages, focus moved to the heading
after navigation (not on first load), drawer open/close/Escape with focus return and
`inert`, demo-data labelling, card values matching the data, table headers and rows,
focusable scroll region, and that the only buttons are the two menu controls.

### Inspected in the browser (Browser pane, Chromium-based, dev server on 127.0.0.1:5173)

Viewport emulation at 1440x900, 768x1024 and 375x812; screenshots viewed and DOM measured
with script:

| Check                                            | 1440 | 768         | 375         |
| ------------------------------------------------ | ---- | ----------- | ----------- |
| Page horizontal overflow (scrollWidth > width)   | none | none        | none        |
| Sidebar permanently visible / menu button hidden | yes  | no (drawer) | no (drawer) |
| Summary cards per row                            | 4    | 2           | 1           |

- At 375px the table scrolls inside its own region (341px visible, 640px content), not the page.
- At 375px every visible link/button measured at least 44x44px. The only smaller element
  is the visually hidden skip link, which is shown only on keyboard focus.
- Drawer, real click and key events: opens with focus on Close; page behind is `inert`;
  Escape closes it and returns focus to the menu button; choosing "Reports" navigates,
  closes the drawer, updates the title and focuses the heading; unknown hash shows
  "Page not found"; browser Back restores the previous page.
- Keyboard focus ring visible on a sidebar link after Tab (2px solid accent).
- Console: no errors or warnings (only Vite connection and React DevTools info messages).
- A bug found by inspection and fixed: the "Not run" badge wrapped onto two lines in the
  table; badges now do not wrap (re-measured: one line, 20px).

### Colour contrast (computed from the tokens in `src/index.css`)

WCAG 2.x relative-luminance ratios, calculated with a throwaway script (not committed):
ink on surface 17.85:1; muted on surface 7.58:1; accent on surface 6.70:1; and every
status/severity text on its soft background between 5.59:1 (failed) and 7.08:1 (critical).
Focus ring (accent) on surface 6.70:1, on canvas 6.25:1. These are measurements of token
pairs, not an accessibility audit.

### Not verified on Day 2

- No screen-reader testing (NVDA, VoiceOver) and no automated axe scan of the dashboard.
- Only one browser engine; Firefox and Safari not tried. `inert` is supported in current
  evergreen browsers but was not checked in each.
- Viewport sizes were emulated in a desktop pane, not on physical phones or tablets;
  touch behaviour was not tested.
- Clicking the drawer backdrop to close was not exercised (the close button and Escape were).
- Hover states were not visually inspected.
- Dark mode does not exist.

## Day 1: commands run (2026-12-12, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                    | Result                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm install`              | 215 packages added, 0 vulnerabilities reported                                                                       |
| `npm run typecheck`        | exit 0                                                                                                               |
| `npm run lint`             | exit 0                                                                                                               |
| `npm run format:check`     | exit 0, all files formatted                                                                                          |
| `npm test`                 | 1 file, 1 test passed (App smoke test)                                                                               |
| `npm run build`            | exit 0, `dist/` produced (219 kB JS, 68.6 kB gzip)                                                                   |
| `npm run dev` + HTTP probe | `GET http://127.0.0.1:5173/` returned 200 with `#root`; listener bound to 127.0.0.1 only; process stopped afterwards |

**Limits of this evidence.** The only test is a render smoke test; it proves the toolchain,
not product behaviour. The page was fetched over HTTP, not inspected in a browser.
No cross-OS or CI run has happened.

## Research notes (web search, 2026-12-12; not independently verified)

- Playwright visual comparisons: <https://playwright.dev/docs/test-snapshots>. Search
  results were mostly third-party mirrors; **read the official page and confirm the
  default `threshold` and snapshot-naming behaviour on Day 6** before relying on them.
  Playwright itself warns rendering varies by OS, hardware and headless mode.
- Argos: <https://argos-ci.com/> describes MIT-licensed SDKs and a Playwright SDK
  (`@argos-ci/playwright`). Paid pricing figures conflict across sources; not used.
- Chromatic: <https://chromatic.com/pricing> lists a free tier (reported 5,000
  snapshots/month) and Playwright support. Paid prices unconfirmed.
- Vendor comparison pages are marketing; treat their claims as such.

## Dependency facts checked with `npm view` (2026-12-12)

Peer/engine ranges for typescript-eslint, Vite, Vitest, `@vitejs/plugin-react`,
`@tailwindcss/vite`, Playwright and `@axe-core/playwright`; licences: Playwright
Apache-2.0, `@axe-core/playwright` MPL-2.0, Vite/Vitest/React MIT.

## Not yet validated

Everything about the product hypothesis. Plan: Day 10 write-up comparing the workflow
with plain Playwright, and if possible feedback from 2 or 3 students or small-team devs.

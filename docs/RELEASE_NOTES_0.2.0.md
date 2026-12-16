# JourneyLedger 0.2.0 (second release candidate)

A local-first tool that runs short browser journeys against a local website and keeps the
**functional result**, **screenshots**, **visual comparison against baselines you approved** and
**an automated accessibility scan** as separate outcomes, then exports an offline evidence report.
Single user, one computer, loopback only. **Prerelease: not a hosted service, no external user has tried it.**

The commit, version and CI run this candidate was verified at are in the GitHub draft release body
(a tracked file cannot contain its own commit id). The earlier `v0.1.0` draft is unchanged and still
targets `81ba93e`.

## What is new since the 0.1.0 draft (`81ba93e`)

| Day | Capability                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| 12  | GitHub Actions CI: type check, lint, formatting, tests, build, Chromium smoke test.                                |
| 13  | Local CLI: `projects`, `journeys`, `run`, `status`, `--json` envelope, documented exit codes.                      |
| 14  | Portable journey files: `journeys export`, import preview and `--apply` (one new journey, fresh ids).              |
| 15  | `npm run example:ci`: import a committed journey file and run it; part of CI.                                      |
| 16  | **Compare runs**: read-only dashboard view for two finished runs of one journey.                                   |
| 17  | **Export comparison**: the ordered pair as an offline report (HTML, Markdown, manifest, images named by run role). |
| 18  | `npm run workflow:check`: the whole workflow in one real pass; part of CI. Version 0.2.0.                          |

Details: [CHANGELOG.md](../CHANGELOG.md).

## Set up and try it

```powershell
git clone https://github.com/rafsancoder/journey-ledger.git
cd journey-ledger
npm ci
npm run browser:install
npm run workflow:check
```

`workflow:check` needs nothing running and touches no real data. To use the app: `npm run dev`, open
<http://127.0.0.1:5173>. Full instructions: [README.md](../README.md).

## Compatibility

| What                           | Version                          | Note                                                                                                               |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Application                    | 0.2.0                            | Minor bump (new features, no breaking change to 0.1.x data or interfaces).                                         |
| Data file                      | 3                                | Unchanged. Old files load. A file that contains a comparison report is **not** readable by 0.1.x: back up `data/`. |
| Portable journey file          | `journeyledger.journey` format 1 | Unchanged.                                                                                                         |
| CLI JSON envelope              | 1                                | Unchanged; exit codes 0, 1, 2, 3, 130 as documented.                                                               |
| Single-run / comparison report | schema 1 / schema 1              | Single-run reports unchanged; the comparison kind is new.                                                          |

## Verified

Local (Windows 11 Pro 10.0.26300, Node 26.15.0, Chromium 160.0.8195.19): type check, lint, formatting,
483 tests passed and 1 skipped (a POSIX-only Ctrl+C test), production build, `npm audit` (0
vulnerabilities), and `npm run workflow:check` in a clean checkout installed with `npm ci`.
Records: [docs/VALIDATION.md](VALIDATION.md). CI (Ubuntu 24.04, Node 24): see the release body.

## Known limitations

- Tested on Windows 11 and Node 26 locally and Ubuntu 24.04 with Node 24 in CI only; no macOS, Firefox, Safari, real phones or screen readers.
- The CLI cannot request an accessibility scan, so a CLI-only workflow shows "not scanned" (stated, never zero).
- Comparison shows two runs side by side only: no calculated image difference, no cross-journey or imported-copy comparison, and the cause of a difference is not determined.
- The tested application's version is never recorded.
- Pixel comparison and the accessibility scan are automated aids, not proof of correctness or a WCAG audit.
- Three step types, one run at a time, no cancel, no delete of projects, journeys or runs.
- **The Day 11 participant feedback session has not happened.** All verification here is technical and by the author.
- Licence decision (MIT) is still marked proposed.

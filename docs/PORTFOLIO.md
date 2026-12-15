# Portfolio handoff

Based only on what was built and checked (see [VALIDATION.md](VALIDATION.md)). Numbers are from
the measurements recorded there. Edit the wording to taste, but keep the claims within these limits.

## Repository description (one line)

Local-first visual QA and user-journey evidence tool: Playwright journeys, explicitly approved
baselines, pixel diffs, axe-core scans and offline reports.

## Overview (about 125 words)

JourneyLedger is a local-first tool for recording what a web journey actually did. You define an
ordered journey (navigate, click, assert text), run it in headless Chromium against a local site,
and get four deliberately separate results: the functional outcome, the saved screenshots, a pixel
comparison against baselines you approved yourself, and one automated axe-core accessibility scan.
A run can pass functionally while its screenshots changed or the scan found problems, and the
interface says so instead of showing one green tick. Data lives in a local JSON file with PNG
artifacts, and any run can be exported as an offline HTML and Markdown evidence report. It is a
single-user, loopback-only prototype built with React, TypeScript, Node and Playwright, developed
with Claude Code assistance.

## CV or portfolio bullets

- Built JourneyLedger, a local-first visual QA tool (React 19, TypeScript, Node, Playwright) that
  runs declarative browser journeys and records functional results, screenshots, visual
  differences and axe-core accessibility findings as separate outcomes. Developed with Claude
  Code assistance; I set the scope, reviewed each daily checkpoint and approved every push.
- Implemented explicit-approval baseline versioning scoped by a journey-definition fingerprint,
  pixelmatch comparison with baseline/current/difference images, and offline ZIP evidence reports
  (HTML and Markdown) verified to open from disk with no network and no scripts.
- Maintained a 323-test Vitest suite plus real-Chromium integration runs, and used a dedicated
  integration pass to reproduce and fix seven defects (for example retrying the final result save,
  keyboard focus in the baseline review, and overflow of long text at 360 px).

## Three decisions to be able to explain

1. **A local JSON file instead of a database.** One person, one computer, a few hundred runs:
   a single file written atomically (temp file then rename, behind a promise-queue mutex) is
   simple to back up and needs no install. Trade-off: the whole file is read per request and two
   service processes on one file are unsupported. Measured on a synthetic 200-run, 6 MB file:
   about 25 ms per read. Corrupt files are reported and never overwritten. Revisit if data grows
   or several users appear.
2. **Four separate outcomes and explicit baseline approval.** A functional pass says the steps
   worked; it says nothing about how the page looks or whether it is accessible. So the UI never
   merges them, "unreviewed" screenshots are shown as unchecked rather than passed, and a
   baseline exists only after a person reviews and approves an image. Baselines are tied to the
   journey's execution fingerprint, so editing a journey cannot silently reuse an old baseline.
   Trade-off: more clicks than auto-approving the first run, and pixel diffs depend on the
   rendering environment.
3. **Historical accuracy and a narrow trust boundary.** A run stores the project and journey as
   they were when it started, and a report is built only from recorded data (it never re-runs
   anything). The runner visits only loopback origins that the operator approved in server
   configuration, never ones the browser supplies, and journeys are declarative data (no scripts).
   Trade-off: a small step vocabulary, so it cannot test logins or typing yet.

## Prioritised future improvements (not started)

1. Run on Linux and macOS and add a CI workflow (today it has been checked on Windows only).
2. Typing, waiting and other step types, so real forms and logins can be tested.
3. Delete and retention controls for projects, journeys, runs and reports.
4. Cancel a run, and a queue; block other Run buttons while one is active.
5. Record the tested app's Git revision and dirty state so a report can link to a commit.

## Honest limits to mention

Not production-ready or secured for use beyond one local user; no claim of WCAG compliance;
tested on one operating system; no external users or feedback; the pixel counts in the demo are
from one computer.

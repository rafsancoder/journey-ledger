# CLAUDE.md: working agreement for JourneyLedger

JourneyLedger is a local-first visual QA and user-journey evidence tool for small
development teams. The owner is the developer; the assistant is an engineering aid, not an
autonomous replacement for their judgement.

## Read first, every session

1. `git status`, current branch, `git remote -v`.
2. `docs/ROADMAP.md` (the plan), `docs/PROGRESS.md` (what is actually done),
   `docs/DECISIONS.md` (why), `docs/VALIDATION.md` (what is verified).

## Rules

- **One roadmap day at a time.** Never start a later day without explicit instruction.
- **Never fabricate results.** Only report tests/commands that were actually run.
  A day that misses its acceptance criteria is labelled incomplete.
- **Docs describe reality**, not intent. Update `docs/PROGRESS.md` every day.
- **Commit and push only after the owner approves the checkpoint.** No force-push or
  history rewrite without explicit approval.
- Small scope, simple architecture, strict TypeScript, real tests for real logic.
- Verify package versions and APIs against official docs before adopting them. Check
  licences before reusing any third-party code.
- Explain significant decisions and alternatives; record them in `docs/DECISIONS.md`.

## Security boundaries (non-negotiable for the MVP)

- Tests run only against explicitly configured **local** URLs (`localhost`, `127.0.0.1`,
  `[::1]`). No open remote browser-testing endpoint.
- Local services bind to loopback only.
- Screenshots are PNG files in `data/artifacts/<run>/<id>.png` (git-ignored), found only by server-made ids; never put image data in the JSON store or publish evidence without review.
- The runner visits only operator-approved origins (`JOURNEYLEDGER_APPROVED_ORIGINS`); a
  request or the UI can never add one. Never loosen this without a recorded decision.
- No arbitrary shell execution, uploaded scripts, unrestricted file access or untrusted
  URL fetching. Journey files are data validated against a fixed set of step types.
- No credentials collected or stored. No cloud services, paid APIs, auth, databases,
  Docker or Kubernetes without approved justification.
- Accessibility scans (Day 7) run axe-core inside the already-open page, after the steps passed,
  with a hard time budget; they never scan a PNG or reopen a URL, never loosen the popup or
  origin guards, and a skipped/failed/timed-out scan must never read as "no violations".
  Scan findings and HTML snippets stay in local run data, never in Git.
- Evidence reports (Day 8) are built only from saved data, never by re-running, capturing,
  comparing or scanning. `buildReport` is the one model; HTML and Markdown only print it. Missing
  evidence is a named gap, never a newer substitute or "clean". The API accepts a run id and
  optional comparison ids only (no paths or ZIP entry names). Publish = temp folder, rename, then
  record. Reports live in `data/reports/` and never go to Git.
- Day 9 rule: UI text must never claim a feature is missing that exists, and must not mention a
  milestone day. Long user text must wrap inside its box (global `overflow-wrap: anywhere`).
- Screenshots and run data stay local (`.journeyledger/` and `evidence/` are gitignored).
  Never publish evidence to GitHub without review. The demo app uses synthetic data only.

## Commands

| Command                             | Purpose                                                         |
| ----------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                       | Service (:8787) + demo site (:4180) + Vite (:5173), loopback    |
| `npm run demo:seed`                 | Add the demo project and example journeys (service running)     |
| `npm run demo:theme -- X`           | Switch the running demo site's look (`changed` / `default`)     |
| `npm run demo:a11y -- X`            | Switch the demo's `/a11y` page (`broken` / `fixed`)             |
| `npm run browser:install`           | Download Chromium for Playwright (one time)                     |
| `npm run build`                     | Typecheck, then production build                                |
| `npm run typecheck`                 | `tsc --noEmit`                                                  |
| `npm run lint`                      | ESLint                                                          |
| `npm run format:check`              | Prettier check (`npm run format` to fix)                        |
| `npm test`                          | Vitest, single run                                              |
| `npm run --silent cli -- <command>` | CLI client of the running service (`--help` lists commands)     |
| `npm run smoke`                     | Real-process Chromium smoke test (what CI runs last)            |
| `npm run check`                     | typecheck + lint + format:check + test (run before checkpoints) |

## Conventions

- TypeScript `strict` plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- Prettier: single quotes, trailing commas, width 90. ESLint flat config.
- Tests live next to the code as `*.test.ts(x)`.
- Commit style: `day-NN: short imperative summary`.
- Day 10 rule: documentation images are real captures of the running app with a provenance note;
  never edit, compose or relabel them, and never commit runtime data. Record the tested commit in the
  release, not by repeatedly editing a tracked file.
- Day 11 rule: verify release workflows with the **default** data location inside the repository, not only
  an isolated folder elsewhere (a Windows dev-server file watcher broke report export there). An AI
  walkthrough is not user evidence; never write that users found something intuitive without a real session.
- Day 12 rule: CI is `.github/workflows/ci.yml` (read-only token, no secrets, action references pinned to full
  commit SHAs with a version comment). A workflow file is configuration only: report CI as verified only after
  inspecting the real run of the pushed commit, and never describe an earlier run as proof for a later commit.
- Day 13 rule: the CLI (`cli/`) is a client of the HTTP API only. It sends the start request once and never repeats it,
  never guesses a run id, never claims cancellation, and treats any response of the wrong shape as a failure. Keep its
  exit-code contract (0, 1, 2, 3, 130) and its `--json` envelope in step with the README.
- Day 14 rule: portable journey files hold the definition only (no ids, times, addresses or evidence) and are validated
  strictly by `shared/journeyFile.ts` on the service as well as in the CLI. Preview must never write; apply sends once and
  creates one new journey through the store's atomic `createJourney`. Commit only synthetic example files, never real exports.
- Day 15 rule: `examples/ci-import-run/run.mjs` may use only the CLI and HTTP API. Keep its exit codes aligned with the CLI (0/1/2/3/130), never treat an unconfirmed outcome as success or as a journey failure, and keep `example-out/` uncommitted.
- Day 16 rule: the compare-runs view uses only the two runs' saved records (never the current journey, active baseline or environment), keeps unknown as unknown, never derives accessibility differences from incompatible or incomplete scans, and never says a difference proves a regression, a fix or a speed change. It must stay read-only.
- Day 17 rule: a comparison report is built only from the two saved runs resolved by the service (never client-supplied content), uses the shared Day 16 model, keeps run A/B order, namespaces images by run role, treats a wrong-run reference as an integrity error and a missing file as a gap, and never claims a regression, fix or speed change.

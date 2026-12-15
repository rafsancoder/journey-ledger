# Example: import a journey file and run it (`npm run example:ci`)

One command that shows the whole public workflow, and that you can copy into your own CI:

1. start JourneyLedger's service and the synthetic demo site, isolated, on free loopback ports;
2. create a destination project over the HTTP API;
3. **preview**, then **apply**, the committed journey file with the CLI;
4. read the confirmed id of the imported journey and **run that exact journey** with the CLI;
5. save a summary, the CLI results and logs (and, as a bonus, the evidence report);
6. stop what it started and delete its temporary data.

It uses only synthetic data, needs no internet and no credentials, and never touches your real `data/` folder.
Source: [examples/ci-import-run/run.mjs](../examples/ci-import-run/run.mjs). It calls only `cli/main.ts` and
HTTP routes; it does not import server code and never edits the data file.

## Prerequisites (installed separately; the example installs nothing)

```powershell
npm ci
npm run browser:install
```

Node `^22.18 || ^24 || >=26` (see `engines`), and Playwright's Chromium for the version in `package-lock.json`.

## Run it

```powershell
npm run example:ci
```

Options (all optional): `--out <folder>`, `--journey-file <file>`, `--api-port <n>`, `--demo-port <n>`.
By default the output goes to `example-out/ci-import-run/` (git-ignored). The folder is created by the example
and marked with `.journeyledger-example-output`; an existing **non-empty folder without that marker is refused**,
so unrelated files are never overwritten. A folder that has the marker is the example's own earlier output and is replaced.

## Four different things called "address" or "path"

| Name                          | Value in the example                           | Meaning                                                                     |
| ----------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| JourneyLedger API             | `http://127.0.0.1:<free port>`                 | The service the CLI talks to (`--api`). Chosen per invocation.              |
| Demo target                   | `http://127.0.0.1:<another free port>`         | The application being tested. The service approves **only** this origin.    |
| Relative paths in the journey | `/` in `docs/examples/start-task.journey.json` | Resolved against the destination project's base URL. The file has no host.  |
| Generated output folder       | `example-out/ci-import-run/`                   | Summary, envelopes, logs, report. Separate from the committed journey file. |

## What each stage does

| #   | Stage                      | How                                                                                                                                                                                                                                                                                                         |
| --- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Output folder              | Created and marked (see above).                                                                                                                                                                                                                                                                             |
| 1   | Isolated resources         | A new temporary data folder (`JOURNEYLEDGER_DATA_FILE`), two free loopback ports, `JOURNEYLEDGER_APPROVED_ORIGINS` = the demo origin only.                                                                                                                                                                  |
| 2   | Start service and demo     | `server/main.ts` and `server/demo/main.ts` as child processes. Ready only when **that child printed its own start line** for its port, has not exited, and answers its probe. A different program already on the port makes the child exit with "already in use", and the example fails; it never attaches. |
| 3   | Destination project        | `POST /api/projects` with the demo origin; the returned id and base URL are checked.                                                                                                                                                                                                                        |
| 4   | Preview                    | `journeys import --project <id> --file <journey file> --json`. Must exit 0, say `previewed`, name the destination project, and the project must still have no journeys.                                                                                                                                     |
| 5   | Apply                      | The same command plus `--apply`, **sent once, never retried**. Must exit 0, say `created`, name the destination, and the id is checked again with `GET /api/journeys/:id`.                                                                                                                                  |
| 6   | Run                        | `run --project <id> --journey <imported id> --json`, using the CLI's own waiting rules. The result must be a confirmed terminal state for that project and journey, and `GET /api/runs/:id` must agree.                                                                                                     |
| 7   | Evidence report (optional) | `POST /api/reports` for the exact confirmed run, then download `package.zip`. **Supplementary**: if it fails, the status says so but the result does not change.                                                                                                                                            |
| 8   | Cleanup                    | Only the two children it started are stopped (by handle); logs are saved first; then only its own `jl-example-*` temporary folder is deleted.                                                                                                                                                               |

## Results and exit codes

The example uses the same numbers as the CLI, and a non-zero code is **not** automatically "a failed journey".

| Exit | `result`      | Meaning                                                                                                                                                                                                                                                                                 |
| ---- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `passed`      | Setup done, import confirmed, the run belongs to the expected project and imported journey and reached a confirmed terminal **pass**, summary saved.                                                                                                                                    |
| 1    | `failed`      | The run reached a confirmed terminal state that is not "passed". This is the journey's functional failure.                                                                                                                                                                              |
| 2    | `error`       | Setup or verification problem: port or output folder in use, a file the CLI refuses, a refused import, a mismatching id, the CLI could not start. Nothing is concluded about the journey.                                                                                               |
| 3    | `unconfirmed` | The import or run was sent but its outcome could not be confirmed: CLI exit 3, a timeout, empty or malformed output, unsupported `schemaVersion`, a contradictory exit code, an unexpected signal. **Check the service** (see below); never treat it as a pass or as a journey failure. |
| 130  | `interrupted` | Ctrl+C or SIGTERM. If the CLI was waiting for a run, the server-side run is **not** claimed cancelled.                                                                                                                                                                                  |

Functional result, visual comparison, accessibility and evidence are separate fields in the summary. A functional pass
here has `visual: unreviewed` (no baseline exists) and `accessibility: {"requested": false}`: **no visual comparison or
accessibility scan was performed**. Nothing in the example approves a baseline.

When the CLI stops waiting (exit 3), the summary keeps the last state the CLI saw. If you need the current state, use
`npm run --silent cli -- status --run <run id>` against a running service. The example's own service is gone after it ends.
An unconfirmed _import_ does not continue to the run: the example never guesses which journey was created.

## Real output (synthetic demo, Windows 11, Node 26.15.0, 2026-12-15; ports and ids differ per run)

```text
[example] ok: prepare isolated resources (data folder C:\Users\<you>\AppData\Local\Temp\jl-example-ESO0ju)
[example] ok: start service and demo (pids service 34176, demo 32680)
[example] ok: create destination project (1ae6691f-ec2c-48eb-b5c1-9d4489c4caac)
[example] ok: preview import (3 steps, nothing saved)
[example] ok: apply import (53b4992c-83a0-4603-a5bd-46cf95f75f6e)
[example] ok: run imported journey (run 46aa2657-76f8-48b6-b247-4ab487df383e is passed)

JourneyLedger example "ci-import-run": PASSED (exit code 0)
  JourneyLedger API (temporary): http://127.0.0.1:56975
  Demo target (temporary):      http://127.0.0.1:56974
  Project 1ae6691f-…  Journey 53b4992c-…  Run 46aa2657-…
  Functional result: passed (confirmed terminal)
  Visual comparison: unreviewed
  Accessibility scan: {"requested":false}
  Evidence report (supplementary): saved
  Cleanup: ok
  Output: C:\Users\<you>\Claude Code\journey-ledger\example-out\ci-import-run
```

## Where the results are

In `example-out/ci-import-run/`:

| File                                     | Content                                                                                                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `summary.json` / `summary.txt`           | Result, exit code, reason, addresses, ids, stages, commands, functional/visual/accessibility/evidence status, cleanup status, Node, OS, source revision (`git rev-parse HEAD`, `null` outside a checkout). |
| `envelopes/NN-*.json`                    | The raw JSON the CLI printed for the preview, apply and run (or a note that stdout was empty).                                                                                                             |
| `logs/NN-*.stderr.txt`                   | The last 20 KB of each CLI's progress output.                                                                                                                                                              |
| `logs/service.log`, `logs/demo-site.log` | The last 20 KB of the two services' output.                                                                                                                                                                |
| `report/package.zip`                     | The evidence report for the run (supplementary; only when a confirmed run exists).                                                                                                                         |

The saved logs contain synthetic data only. If you adapt the example to your own application, **review them before
sharing**, as with journey files (docs/JOURNEY_FILE.md).

## In GitHub Actions

The workflow (`.github/workflows/ci.yml`) runs `npm run example:ci -- --out example-out/ci-import-run` after the smoke test.
Its exit status is the step's status (no `continue-on-error`). A second step uploads the folder as the artifact
**`example-ci-import-run`** whether the example passed or failed (retention 7 days). To inspect a failure:

1. Open the failed run, then the **Example - import and run a journey** step: the last lines are the text summary and its "Why".
2. Download the artifact `example-ci-import-run` and read `summary.json` (`result`, `reason`, `stages`), then the matching file under `envelopes/` and `logs/`.
3. If the artifact is missing, the upload step shows a warning "No files were found": the example failed before creating its output folder (for example it refused the folder). The step's log is then the only record.
4. `result: "unconfirmed"` means check the cause (usually a timeout or lost connection) rather than re-running blindly.

## Cleanup

The example stops only the two processes it spawned, by handle (no name-based or global kill), waits up to 5 s, then forces them.
It then deletes only its own temporary data folder, whose name it created (`jl-example-*` in the operating-system temp folder).
If cleanup has a problem it is listed under `cleanup` in the summary and never replaces an earlier failure.
Limits: service start 30 s, each HTTP request 15 s, each CLI call 120 s, the whole example 240 s (the workflow step allows 6 minutes).

## Adapting it to your own application

Currently supported and grounded in existing behaviour:

- **Your application's address** must be a local one (`localhost`, `127.0.0.1` or `[::1]`) and must be approved by the **operator** of the service through
  `JOURNEYLEDGER_APPROVED_ORIGINS` (a comma-separated list; see README). The example sets it to the demo origin. A journey file can never add an approved origin.
- **Your journey**: export one you already saved with `journeys export` (docs/JOURNEY_FILE.md), or write a file by hand,
  then run the example with `--journey-file <your file>`. Paths in the file are relative; they are resolved against the project's base URL.
- **Your project**: the example creates its project with the demo origin in `run.mjs` (stage 3, and the two ports in stage 1). To test your own
  local application, start it yourself, replace the demo process and `demoOrigin` there, and keep the approved-origin list to exactly that origin.
  This takes a small edit of `run.mjs`; there is no configuration file for it.
- Selectors are not checked against your page until a run, and a successful import never guarantees the same result elsewhere.

## Status

Verified: see the validation record (docs/VALIDATION.md, Day 15) for the exact environments. Not verified: macOS, Windows console Ctrl+C,
any application other than the synthetic demo. This example shows that the workflow works end to end; it says nothing about whether
real users find JourneyLedger useful or easy. The Day 11 external feedback is still pending.

# Backup and recovery (cold, local)

Added on Day 19. It copies JourneyLedger's saved data into an ordinary folder, checks it, and restores it into a **new** folder. It is a **cold** backup: **the service must be stopped first**. There is no lock or other coordination between the service and the backup tool, so a live backup is not supported and the tool cannot prove the service is stopped. (It does refuse when it finds a half-written store file, and it re-checks the source after copying, but neither is proof.)

It protects against a damaged or deleted data folder **only if the backup is kept somewhere else**. A backup made on the same disk does not protect against losing that disk.

## What is included

Everything the service writes, inside the data folder (default `data/`, or the folder of `JOURNEYLEDGER_DATA_FILE`):

| Path in the data folder                                    | Contents                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `journeyledger.json`                                       | Projects, journeys, saved run snapshots and results, accessibility results, baseline versions and active pointers, comparison records, report records. |
| `artifacts/<run>/*.png`                                    | Screenshots.                                                                                                                                           |
| `artifacts/baselines/*.png`, `artifacts/comparisons/*.png` | Baseline images and difference images.                                                                                                                 |
| `reports/<id>/`                                            | Single-run and comparison reports: `package.zip`, `index.html`, `report.md`, `manifest.json`, `model.json`, `assets/*.png`.                            |

Not copied (and listed in the manifest as excluded): temporary files of writers, anything else found in the data folder, dependencies, `.git`, caches, lock files and process ids. The stored records contain **no absolute file paths** (checked on the drill data), so a restored folder works at any location.

**Privacy.** A backup contains screenshots, URLs, selectors and typed text from your tests. Keep it out of Git (`backups/`, `restored/` and `recovery-out/` are git-ignored) and treat it like the original. It is not encrypted; checksums detect damage and edits, they do not prove who made it.

## Commands

Stop the service first: end the `npm run dev` / `npm run server` terminal (Ctrl+C), and the demo site if it is running. Confirm no JourneyLedger `node` process remains. Stop only processes you started.

```powershell
# 1. create (the output folder must already exist and must be outside the data folder)
mkdir backups
npm run backup -- create --data data --out backups

# 2. verify at any time (no writes)
npm run backup -- verify --backup backups\journeyledger-backup-<time>-<id>

# 3. preview a restore (writes nothing)
npm run backup -- restore --backup backups\journeyledger-backup-<time>-<id> --into restored\data

# 4. restore, only into a folder that does not exist yet
npm run backup -- restore --backup backups\journeyledger-backup-<time>-<id> --into restored\data --apply
```

Start the app on the restored data (own port; your original install stays untouched):

```powershell
$env:JOURNEYLEDGER_DATA_FILE = "$PWD\restored\data\journeyledger.json"
$env:JOURNEYLEDGER_PORT = "8790"
npm run server
```

The dashboard (`npm run dev`) talks to port 8787 by default; to browse the restored data in the dashboard set `JOURNEYLEDGER_PORT` the same way for it, or read the saved evidence through the service's `/api` on the restored port.

Exit codes of `npm run backup`: 0 done, 1 refused or failed, 2 bad arguments.

## What the manifest says

`manifest.json` holds the backup format (`journeyledger.backup`, version 1), the data schema version (3), the application version and git revision if known (with `dirty` true, false or `null` when unknown), the creation time, the layout, every file with size and SHA-256, anything excluded, and notes. Backup format, application version and data schema version are separate numbers. A backup is complete only when `manifest.json` exists with `state: "complete"`; it is written last, after every file was copied and re-read.

## Rules the tool enforces

- Backup output is a **new** folder with a generated name, created exclusively. The output folder may not contain, or be inside, the data folder.
- Restore creates a **new** folder only. An existing destination, even an empty one, is refused. There is no overwrite and no merge. Files are copied to a staging folder beside the destination, verified, and only then moved into the destination; on any failure only what the operation created is removed.
- Manifest paths must be plain relative paths of the application's own layout; absolute paths, `..`, drive letters, backslashes, symbolic links, unknown files, duplicates and case-conflicting names are rejected.
- Supported combination: data schema **3** exactly, backup format **1**, written and read by the same application build, on the tested environment below. Older store versions (1 and 2) must be opened and saved by the application first. Nothing is migrated, downgraded or reinterpreted.
- Restoring does not run journeys, open any website, rescan, recapture, approve baselines, recompute comparisons or regenerate reports.

## Missing evidence and unfinished runs

- A file listed in the manifest that is later missing or changed fails `verify`.
- Evidence that was **already** missing when the backup was made is not hidden or repaired: the backup notes it (`notes.recordedEvidenceMissing`) and prints it. The app keeps showing the gap.
- A run still marked "running" in the data is kept as saved (the count is in `notes.unfinishedRuns`). When a service later starts on that data it turns such runs into **Interrupted** (existing startup recovery, never passed). That is a normal startup change, separate from the byte-for-byte restoration check. A backup of a cleanly stopped service has none.

## Common refusals

| Message                                                    | Meaning and remedy                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `The backup destination and the data folder overlap`       | Choose an output folder outside `data/`.                                                                                            |
| `... is a temporary file of a store write`                 | The service is running, or died mid-save. Stop it; if nothing runs, read the file's name, then move it away yourself and try again. |
| `The data folder changed while it was being copied`        | A writer was still running. Stop it and retry.                                                                                      |
| `Unsupported data schema version`                          | The data or backup is not version 3. Open it with the app that matches, do not edit it.                                             |
| `Missing file listed in the manifest` / `checksum differs` | The backup is damaged or incomplete. Use another copy.                                                                              |
| `The destination already exists`                           | Pick a path that does not exist. Nothing was changed.                                                                               |
| `There is no readable manifest.json`                       | An interrupted or foreign folder. It is not a backup.                                                                               |

## Tested

`npm run recovery:drill` (also a CI step) builds synthetic data through the real API and CLI (project, imported journey, two runs with accessibility scans, a baseline, a comparison, two single-run reports and a comparison report), stops the service and demo it started, backs up, verifies, previews, restores, then starts a separate service on the restored folder and checks that it serves identical records, 6 images and 12 report files, and that the original data did not change. Unit tests cover damaged, truncated, unsafe and unsupported backups. Results with dates: [VALIDATION.md](VALIDATION.md), Day 19.

Not covered: live backups, other operating systems, copying to another disk or computer, restoring with a different application build, very large data sets, power-loss durability, encryption.

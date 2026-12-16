import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  applyRestore,
  BackupError,
  createBackup,
  previewRestore,
  verifyBackup,
} from './backup.ts';

/**
 * Offline maintenance command (Day 19): `npm run backup -- <command>`. It never contacts the
 * service, so it works with the service stopped (which is required).
 *
 *   create   --data <data folder> --out <existing folder>
 *   verify   --backup <backup folder>
 *   restore  --backup <backup folder> --into <NEW folder>          preview only (writes nothing)
 *   restore  --backup <backup folder> --into <NEW folder> --apply  restore
 *
 * Exit codes: 0 done, 1 refused or failed, 2 bad arguments.
 */
const appRoot = path.resolve(import.meta.dirname, '..', '..');
const USAGE = `Usage:
  npm run backup -- create  --data <data folder> --out <existing folder>
  npm run backup -- verify  --backup <backup folder>
  npm run backup -- restore --backup <backup folder> --into <new folder> [--apply]
Stop the JourneyLedger service and demo first (see docs/RECOVERY.md).`;

function summary(manifest: {
  counts: Record<string, number>;
  storeSchemaVersion: number;
  application: { version: string | null; revision: string | null; dirty: boolean | null };
  notes: { unfinishedRuns: number; recordedEvidenceMissing: string[] };
}): void {
  const c = manifest.counts;
  console.log(
    `  contents: ${c.projects} project(s), ${c.journeys} journey(s), ${c.runs} run(s), ${c.baselines} baseline(s), ${c.comparisons} comparison(s), ${c.reports} report(s)`,
  );
  console.log(
    `  files: ${c.files} (${c.bytes} bytes); data schema ${manifest.storeSchemaVersion}`,
  );
  const a = manifest.application;
  console.log(
    `  made by application ${a.version ?? 'unknown'}, revision ${a.revision ?? 'unknown'}, working tree ${a.dirty === null ? 'unknown' : a.dirty ? 'had uncommitted changes' : 'clean'}`,
  );
  if (manifest.notes.unfinishedRuns > 0) {
    console.log(
      `  note: ${manifest.notes.unfinishedRuns} run(s) were unfinished when saved; kept as they were`,
    );
  }
  for (const gap of manifest.notes.recordedEvidenceMissing) {
    console.log(`  note: evidence already missing before the backup: ${gap}`);
  }
}

async function main(): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: process.argv.slice(2),
      allowPositionals: true,
      options: {
        data: { type: 'string' },
        out: { type: 'string' },
        backup: { type: 'string' },
        into: { type: 'string' },
        apply: { type: 'boolean' },
      },
    });
  } catch (error) {
    console.error(`${(error as Error).message}\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const command = positionals[0];
  try {
    if (command === 'create' && values.data && values.out) {
      const { backupDir, manifest } = await createBackup({
        dataDir: values.data,
        outDir: values.out,
        appRoot,
      });
      console.log(`Backup complete and verified: ${backupDir}`);
      summary(manifest);
      return 0;
    }
    if (command === 'verify' && values.backup) {
      const verdict = await verifyBackup(values.backup);
      if (!verdict.ok) {
        console.error('Backup NOT valid:');
        for (const e of verdict.errors) console.error(`  - ${e}`);
        return 1;
      }
      console.log(`Backup valid: ${path.resolve(values.backup)}`);
      if (verdict.manifest) summary(verdict.manifest);
      return 0;
    }
    if (command === 'restore' && values.backup && values.into) {
      if (!values.apply) {
        const p = await previewRestore(values.backup, values.into);
        console.log(`Preview (nothing was written). Destination: ${p.destination}`);
        if (p.manifest) summary(p.manifest);
        if (!p.canProceed) {
          for (const e of p.errors) console.error(`  - ${e}`);
          console.error('Restore cannot proceed.');
          return 1;
        }
        console.log('Restore can proceed. Add --apply to create the destination.');
        return 0;
      }
      const { dataDir, manifest } = await applyRestore({
        backupDir: values.backup,
        into: values.into,
      });
      console.log(`Restored and verified: ${dataDir}`);
      summary(manifest);
      console.log(
        `Start it with: JOURNEYLEDGER_DATA_FILE=${path.join(dataDir, 'journeyledger.json')} JOURNEYLEDGER_PORT=<free port> npm run server`,
      );
      return 0;
    }
  } catch (error) {
    console.error(
      error instanceof BackupError
        ? `${error.message}`
        : `Unexpected error: ${(error as Error).message}`,
    );
    return 1;
  }
  console.error(USAGE);
  return 2;
}

process.exitCode = await main();

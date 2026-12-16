import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, type Dirent, type Stats } from 'node:fs';
import {
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { SCHEMA_VERSION } from '../../shared/types.ts';
import type { StoreData } from '../../shared/types.ts';
import { JsonStore } from '../store.ts';

/**
 * Local COLD backup and restore (Day 19).
 *
 * A backup is an ordinary folder: `manifest.json` plus a `data/` folder that mirrors the service's
 * data folder (`journeyledger.json`, `artifacts/`, `reports/`). Everything here works on files only:
 * it never starts the service, a browser or a journey, and never rescans, recaptures, compares or
 * regenerates anything. Importing this module has no side effects.
 *
 * What it does NOT do: it does not stop the service for you (there is no lock or other writer
 * coordination in the application, so the service must be stopped by the operator first), it does
 * not encrypt or compress, and checksums detect changes and corruption; they do not authenticate
 * who made a backup. Nothing here claims crash durability (no fsync guarantee) or atomicity across
 * file systems.
 */

export const BACKUP_FORMAT = 'journeyledger.backup';
export const BACKUP_FORMAT_VERSION = 1;
export const MANIFEST_NAME = 'manifest.json';
export const DATA_DIR = 'data';
const STORE_FILE = 'journeyledger.json';

const SAFE = /^[A-Za-z0-9_-]{1,64}$/;
const REPORT_FILES = new Set([
  'package.zip',
  'model.json',
  'index.html',
  'report.md',
  'manifest.json',
]);
const ASSET = /^(?:img|a|b)-\d{3}-[0-9a-f]{8}\.png$/;

export class BackupError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
  }
}

export interface ManifestFile {
  path: string;
  size: number;
  sha256: string;
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  /** `complete` is written only after every file was copied and verified. */
  state: 'complete';
  createdAt: string;
  /** The application data schema version of the backed-up store (not the backup format). */
  storeSchemaVersion: number;
  application: { version: string | null; revision: string | null; dirty: boolean | null };
  counts: Record<string, number>;
  /** Layout of the data folder inside this backup. */
  layout: { dataDir: string; roots: string[] };
  files: ManifestFile[];
  /** Things in the data folder that were NOT copied, and why. */
  excluded: { path: string; reason: string }[];
  /** Conditions that existed BEFORE the backup (kept as they were, never repaired). */
  notes: {
    unfinishedRuns: number;
    recordedEvidenceMissing: string[];
  };
}

// --------------------------------------------------------------------------------- helpers

async function sha256Of(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

const exists = async (p: string): Promise<boolean> =>
  lstat(p).then(
    () => true,
    () => false,
  );

/** Is `inner` the same path as, or inside, `outer`? (Both resolved.) */
function isInside(outer: string, inner: string): boolean {
  const rel = path.relative(path.resolve(outer), path.resolve(inner));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Is this relative path one the application itself would create? Anything else is not supported
 * and is neither backed up nor accepted from a backup.
 */
export function isSupportedRelativePath(rel: string): boolean {
  if (rel === STORE_FILE) return true;
  const parts = rel.split('/');
  if (parts[0] === 'artifacts') {
    return (
      parts.length === 3 &&
      SAFE.test(parts[1]!) &&
      /^[A-Za-z0-9_-]{1,64}\.png$/.test(parts[2]!)
    );
  }
  if (parts[0] === 'reports') {
    if (!SAFE.test(parts[1] ?? '')) return false;
    if (parts.length === 3) return REPORT_FILES.has(parts[2]!);
    return parts.length === 4 && parts[2] === 'assets' && ASSET.test(parts[3]!);
  }
  return false;
}

/** A manifest path must be plain relative POSIX: no absolute, drive, backslash, `.` or `..`. */
function checkEntryPath(rel: unknown): string {
  if (typeof rel !== 'string' || rel === '') {
    throw new BackupError('unsafe_path', 'A manifest entry has no path.');
  }
  if (
    rel.startsWith('/') ||
    /^[A-Za-z]:/.test(rel) ||
    rel.includes('\\') ||
    rel.includes('\0') ||
    rel.split('/').some((part) => part === '' || part === '.' || part === '..')
  ) {
    throw new BackupError(
      'unsafe_path',
      `Unsafe path in the manifest: ${JSON.stringify(rel)}.`,
    );
  }
  if (!isSupportedRelativePath(rel)) {
    throw new BackupError(
      'unsupported_entry',
      `Unsupported entry in the manifest: ${JSON.stringify(rel)} is not part of the application's storage layout.`,
    );
  }
  return rel;
}

async function walk(root: string, rel = ''): Promise<{ rel: string; entry: Dirent }[]> {
  const out: { rel: string; entry: Dirent }[] = [];
  const entries = await readdir(path.join(root, rel), { withFileTypes: true });
  for (const entry of entries) {
    const r = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await walk(root, r)));
    else out.push({ rel: r, entry });
  }
  return out;
}

function gitInfo(cwd: string): { revision: string | null; dirty: boolean | null } {
  const run = (args: string[]) =>
    execFileSync('git', args, { cwd, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  try {
    const revision = run(['rev-parse', 'HEAD']) || null;
    let dirty: boolean | null = null;
    try {
      dirty = run(['status', '--porcelain']) !== '';
    } catch {
      dirty = null;
    }
    return { revision, dirty };
  } catch {
    return { revision: null, dirty: null };
  }
}

async function appVersion(root: string): Promise<string | null> {
  try {
    const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')) as {
      version?: unknown;
    };
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}

// -------------------------------------------------------------------------------- inspect

interface Inventory {
  files: { rel: string; abs: string; stat: Stats }[];
  excluded: { path: string; reason: string }[];
}

/** List what would be backed up from a data folder. Unsupported links or special files abort. */
async function inventory(dataDir: string): Promise<Inventory> {
  const files: Inventory['files'] = [];
  const excluded: Inventory['excluded'] = [];
  const top = await readdir(dataDir, { withFileTypes: true });
  for (const entry of top) {
    const rel = entry.name;
    const abs = path.join(dataDir, rel);
    if (entry.isSymbolicLink()) {
      throw new BackupError(
        'unsupported_link',
        `${rel} is a symbolic link, which is not supported.`,
      );
    }
    if (rel === STORE_FILE) {
      files.push({ rel, abs, stat: await lstat(abs) });
    } else if (rel === 'artifacts' || rel === 'reports') {
      if (!entry.isDirectory()) {
        throw new BackupError('unsupported_entry', `${rel} is not a folder.`);
      }
      for (const item of await walk(dataDir, rel)) {
        const itemAbs = path.join(dataDir, ...item.rel.split('/'));
        const stat = await lstat(itemAbs);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          throw new BackupError(
            'unsupported_link',
            `${item.rel} is a symbolic link or not an ordinary file, which is not supported.`,
          );
        }
        const leaf = item.rel.split('/');
        if (leaf.some((p) => p.startsWith('.tmp-') || p.endsWith('.tmp'))) {
          excluded.push({ path: item.rel, reason: 'temporary staging file of a writer' });
        } else if (isSupportedRelativePath(item.rel)) {
          files.push({ rel: item.rel, abs: itemAbs, stat });
        } else {
          excluded.push({
            path: item.rel,
            reason: 'not part of the application storage layout',
          });
        }
      }
    } else if (/^journeyledger\.json\..*\.tmp$/.test(rel)) {
      throw new BackupError(
        'writer_active',
        `${rel} is a temporary file of a store write. Either the service is still running or it stopped in the middle of a save. Stop the service, and if no service is running, move that file away and read docs/RECOVERY.md.`,
      );
    } else {
      excluded.push({ path: rel, reason: 'not application storage (not copied)' });
    }
  }
  return { files, excluded };
}

async function readStore(dataDir: string): Promise<StoreData> {
  const file = path.join(dataDir, STORE_FILE);
  if (!(await exists(file))) {
    throw new BackupError('no_store', `There is no ${STORE_FILE} in ${dataDir}.`);
  }
  let raw: { schemaVersion?: unknown };
  try {
    raw = JSON.parse(await readFile(file, 'utf8')) as { schemaVersion?: unknown };
  } catch {
    throw new BackupError('store_invalid', `${STORE_FILE} is not valid JSON.`);
  }
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    throw new BackupError(
      'unsupported_schema',
      `The data file has schemaVersion ${JSON.stringify(raw.schemaVersion)}; this build supports exactly ${SCHEMA_VERSION}. Nothing is migrated or reinterpreted. Open it with the application first, or use a matching build.`,
    );
  }
  try {
    return await new JsonStore({ filePath: file }).snapshot(); // read-only validation
  } catch (error) {
    throw new BackupError(
      'store_invalid',
      `The data file is not valid: ${(error as Error).message}`,
    );
  }
}

/** Evidence the records already say exists but whose file is absent: a pre-existing gap. */
function missingEvidence(data: StoreData, present: Set<string>): string[] {
  const gaps: string[] = [];
  for (const run of data.runs) {
    for (const s of run.evidence?.screenshots ?? []) {
      if (s.status === 'captured' && !present.has(`artifacts/${run.id}/${s.id}.png`)) {
        gaps.push(`artifacts/${run.id}/${s.id}.png (screenshot of run ${run.id})`);
      }
    }
  }
  for (const b of data.baselines) {
    if (!present.has(`artifacts/baselines/${b.imageArtifactId}.png`)) {
      gaps.push(`artifacts/baselines/${b.imageArtifactId}.png (baseline ${b.id})`);
    }
  }
  for (const c of data.comparisons) {
    if (
      c.diffArtifactId &&
      !present.has(`artifacts/comparisons/${c.diffArtifactId}.png`)
    ) {
      gaps.push(`artifacts/comparisons/${c.diffArtifactId}.png (comparison ${c.id})`);
    }
  }
  for (const r of data.reports) {
    if (!present.has(`reports/${r.id}/package.zip`)) {
      gaps.push(`reports/${r.id}/package.zip (report ${r.id})`);
    }
  }
  return gaps;
}

function countsOf(data: StoreData, files: ManifestFile[]): Record<string, number> {
  return {
    projects: data.projects.length,
    journeys: data.journeys.length,
    runs: data.runs.length,
    baselines: data.baselines.length,
    comparisons: data.comparisons.length,
    reports: data.reports.length,
    screenshotFiles: files.filter((f) => f.path.startsWith('artifacts/')).length,
    reportFiles: files.filter((f) => f.path.startsWith('reports/')).length,
    files: files.length,
    bytes: files.reduce((sum, f) => sum + f.size, 0),
  };
}

// ---------------------------------------------------------------------------------- create

export interface CreateOptions {
  /** The service's data folder (the one holding journeyledger.json). */
  dataDir: string;
  /** An existing folder in which a NEW backup folder is created. */
  outDir: string;
  /** The repository root, for version and revision information. */
  appRoot: string;
  now?: () => Date;
  /** Test seam: called after each file is copied. */
  afterCopy?: (rel: string) => Promise<void> | void;
}

export async function createBackup(options: CreateOptions): Promise<{
  backupDir: string;
  manifest: BackupManifest;
}> {
  const dataDir = path.resolve(options.dataDir);
  const outDir = path.resolve(options.outDir);
  if (!(await exists(dataDir))) {
    throw new BackupError('no_data', `The data folder does not exist: ${dataDir}`);
  }
  if (!(await exists(outDir))) {
    throw new BackupError(
      'no_out',
      `The destination folder does not exist: ${outDir}. Create it first.`,
    );
  }
  if (isInside(dataDir, outDir) || isInside(outDir, dataDir)) {
    throw new BackupError(
      'overlap',
      'The backup destination and the data folder overlap. Choose a destination outside the data folder (a backup must never be copied into itself).',
    );
  }
  const now = (options.now ?? (() => new Date()))();
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const backupDir = path.join(
    outDir,
    `journeyledger-backup-${stamp}-${randomUUID().slice(0, 8)}`,
  );

  const before = await inventory(dataDir);
  const data = await readStore(dataDir);
  const storeBefore = await sha256Of(path.join(dataDir, STORE_FILE));

  await mkdir(backupDir); // exclusive: fails if it exists; this operation owns it from here on
  try {
    await mkdir(path.join(backupDir, DATA_DIR));
    const files: ManifestFile[] = [];
    for (const item of before.files) {
      const dest = path.join(backupDir, DATA_DIR, ...item.rel.split('/'));
      await mkdir(path.dirname(dest), { recursive: true });
      const sourceHash = await sha256Of(item.abs);
      await copyFile(item.abs, dest, constants.COPYFILE_EXCL);
      const copyHash = await sha256Of(dest);
      const size = (await lstat(dest)).size;
      if (copyHash !== sourceHash || size !== item.stat.size) {
        throw new BackupError(
          'copy_mismatch',
          `${item.rel} changed while it was copied (the service may still be running) or the copy is damaged.`,
        );
      }
      files.push({ path: item.rel, size, sha256: copyHash });
      await options.afterCopy?.(item.rel);
    }
    // The source must not have changed during the copy: a sign of a live writer.
    const after = await inventory(dataDir);
    const sameSet =
      after.files.length === before.files.length &&
      after.files.every(
        (f, i) =>
          f.rel === before.files[i]?.rel && f.stat.size === before.files[i]?.stat.size,
      );
    if (!sameSet || (await sha256Of(path.join(dataDir, STORE_FILE))) !== storeBefore) {
      throw new BackupError(
        'source_changed',
        'The data folder changed while it was being copied, so the backup is not a consistent snapshot. Stop the service and try again.',
      );
    }
    files.sort((a, b) => a.path.localeCompare(b.path));
    const present = new Set(files.map((f) => f.path));
    const git = gitInfo(path.resolve(options.appRoot));
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      state: 'complete',
      createdAt: now.toISOString(),
      storeSchemaVersion: data.schemaVersion,
      application: {
        version: await appVersion(path.resolve(options.appRoot)),
        revision: git.revision,
        dirty: git.dirty,
      },
      counts: countsOf(data, files),
      layout: { dataDir: DATA_DIR, roots: [STORE_FILE, 'artifacts/', 'reports/'] },
      files,
      excluded: before.excluded,
      notes: {
        unfinishedRuns: data.runs.filter((r) => r.status === 'running').length,
        recordedEvidenceMissing: missingEvidence(data, present),
      },
    };
    // The manifest is written last, through a temporary name: without it this is not a backup.
    const temp = path.join(backupDir, `${MANIFEST_NAME}.${randomUUID().slice(0, 8)}.tmp`);
    await writeFile(temp, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    await rename(temp, path.join(backupDir, MANIFEST_NAME));
    const verdict = await verifyBackup(backupDir);
    if (!verdict.ok) {
      throw new BackupError(
        'verify_failed',
        `The finished backup did not verify: ${verdict.errors.join('; ')}`,
      );
    }
    return { backupDir, manifest };
  } catch (error) {
    await rm(backupDir, { recursive: true, force: true }).catch(() => undefined); // ours only
    throw error;
  }
}

// ---------------------------------------------------------------------------------- verify

export interface Verdict {
  ok: boolean;
  errors: string[];
  manifest?: BackupManifest;
}

export async function verifyBackup(backupDirIn: string): Promise<Verdict> {
  const backupDir = path.resolve(backupDirIn);
  const errors: string[] = [];
  const fail = (message: string): Verdict => ({
    ok: false,
    errors: [...errors, message],
  });
  const manifestFile = path.join(backupDir, MANIFEST_NAME);
  let manifest: BackupManifest;
  try {
    const st = await lstat(manifestFile);
    if (!st.isFile()) return fail('manifest.json is not an ordinary file.');
    manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as BackupManifest;
  } catch {
    return fail(
      'There is no readable manifest.json. A folder without it is not a finished backup (it may be an interrupted one).',
    );
  }
  if (
    manifest === null ||
    typeof manifest !== 'object' ||
    manifest.format !== BACKUP_FORMAT
  ) {
    return fail(
      `This is not a JourneyLedger backup (format ${JSON.stringify((manifest as { format?: unknown } | null)?.format)}).`,
    );
  }
  if (manifest.formatVersion !== BACKUP_FORMAT_VERSION) {
    return fail(
      `Unsupported backup format version ${JSON.stringify(manifest.formatVersion)} (this build reads ${BACKUP_FORMAT_VERSION}).`,
    );
  }
  if (manifest.state !== 'complete') return fail('The backup is not marked complete.');
  if (manifest.storeSchemaVersion !== SCHEMA_VERSION) {
    return fail(
      `Unsupported data schema version ${JSON.stringify(manifest.storeSchemaVersion)} (this build supports ${SCHEMA_VERSION}). Nothing is migrated or reinterpreted.`,
    );
  }
  if (manifest.layout?.dataDir !== DATA_DIR || !Array.isArray(manifest.files)) {
    return fail('The manifest layout is not supported.');
  }

  const seen = new Set<string>();
  const seenLower = new Set<string>();
  for (const entry of manifest.files) {
    let rel: string;
    try {
      rel = checkEntryPath(entry?.path);
    } catch (error) {
      errors.push((error as Error).message);
      continue;
    }
    if (seen.has(rel) || seenLower.has(rel.toLowerCase())) {
      errors.push(`Duplicate or conflicting path in the manifest: ${rel}.`);
      continue;
    }
    seen.add(rel);
    seenLower.add(rel.toLowerCase());
    if (
      !Number.isInteger(entry.size) ||
      entry.size < 0 ||
      !/^[0-9a-f]{64}$/.test(String(entry.sha256))
    ) {
      errors.push(`${rel}: the manifest has an invalid size or checksum.`);
      continue;
    }
    const abs = path.join(backupDir, DATA_DIR, ...rel.split('/'));
    let st: Stats;
    try {
      st = await lstat(abs);
    } catch {
      errors.push(`Missing file listed in the manifest: ${rel}.`);
      continue;
    }
    if (st.isSymbolicLink() || !st.isFile()) {
      errors.push(`${rel} is a symbolic link or not an ordinary file.`);
      continue;
    }
    if (st.size !== entry.size) {
      errors.push(`${rel}: size ${st.size} differs from the recorded ${entry.size}.`);
      continue;
    }
    if ((await sha256Of(abs)) !== entry.sha256) {
      errors.push(
        `${rel}: checksum differs from the manifest (the file was changed or damaged).`,
      );
    }
  }
  if (!seen.has(STORE_FILE)) errors.push(`${STORE_FILE} is not listed in the manifest.`);

  // Nothing may be in the data folder that the manifest does not list.
  try {
    for (const item of await walk(path.join(backupDir), DATA_DIR)) {
      const rel = item.rel.slice(DATA_DIR.length + 1);
      if (!seen.has(rel)) errors.push(`File not listed in the manifest: ${rel}.`);
    }
  } catch {
    errors.push('The data folder of the backup is missing.');
  }

  if (errors.length === 0) {
    try {
      const data = await readStore(path.join(backupDir, DATA_DIR));
      if (data.schemaVersion !== manifest.storeSchemaVersion)
        errors.push('The store schema does not match the manifest.');
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  return { ok: errors.length === 0, errors, manifest };
}

// ---------------------------------------------------------------------------------- restore

export interface RestorePreview {
  canProceed: boolean;
  errors: string[];
  destination: string;
  manifest?: BackupManifest;
}

/** Read-only: verifies the backup and checks the destination. Writes nothing. */
export async function previewRestore(
  backupDirIn: string,
  intoIn: string,
): Promise<RestorePreview> {
  const backupDir = path.resolve(backupDirIn);
  const into = path.resolve(intoIn);
  const verdict = await verifyBackup(backupDir);
  const errors = [...verdict.errors];
  if (await exists(into)) {
    errors.push(
      `The destination already exists: ${into}. Restore only creates a new folder and never overwrites or merges.`,
    );
  }
  if (isInside(backupDir, into) || isInside(into, backupDir)) {
    errors.push('The destination and the backup overlap.');
  }
  if (!(await exists(path.dirname(into)))) {
    errors.push(
      `The parent folder of the destination does not exist: ${path.dirname(into)}.`,
    );
  }
  return {
    canProceed: errors.length === 0,
    errors,
    destination: into,
    ...(verdict.manifest ? { manifest: verdict.manifest } : {}),
  };
}

/** Check a data folder against a manifest: every listed file present and equal, nothing else. */
export async function verifyDataFolder(
  dataDir: string,
  manifest: BackupManifest,
): Promise<string[]> {
  const errors: string[] = [];
  const listed = new Set<string>();
  for (const f of manifest.files) {
    listed.add(f.path);
    const abs = path.join(dataDir, ...f.path.split('/'));
    try {
      const st = await lstat(abs);
      if (
        st.isSymbolicLink() ||
        !st.isFile() ||
        st.size !== f.size ||
        (await sha256Of(abs)) !== f.sha256
      ) {
        errors.push(`${f.path} does not match the backup.`);
      }
    } catch {
      errors.push(`${f.path} is missing.`);
    }
  }
  for (const item of await walk(dataDir)) {
    if (!listed.has(item.rel))
      errors.push(`Unexpected file in the restored data: ${item.rel}.`);
  }
  return errors;
}

export interface RestoreOptions {
  backupDir: string;
  into: string;
  /** Test seam: called after each file is copied into staging. */
  afterCopy?: (rel: string) => Promise<void> | void;
}

/**
 * Restore into a NEW folder. Files are copied into a staging folder next to the destination,
 * verified, and only then moved into a destination folder that was created exclusively. The
 * destination is reported as usable only when verification succeeded; on failure only what this
 * operation created is removed.
 */
export async function applyRestore(options: RestoreOptions): Promise<{
  dataDir: string;
  manifest: BackupManifest;
}> {
  const backupDir = path.resolve(options.backupDir);
  const into = path.resolve(options.into);
  const preview = await previewRestore(backupDir, into);
  if (!preview.canProceed || !preview.manifest) {
    throw new BackupError(
      'preview_failed',
      `Restore refused: ${preview.errors.join('; ')}`,
    );
  }
  const manifest = preview.manifest;
  const staging = `${into}.partial-${randomUUID().slice(0, 8)}`;
  let claimed = false;
  await mkdir(staging); // exclusive
  try {
    for (const f of manifest.files) {
      const src = path.join(backupDir, DATA_DIR, ...f.path.split('/'));
      const dest = path.join(staging, ...f.path.split('/'));
      await mkdir(path.dirname(dest), { recursive: true });
      await copyFile(src, dest, constants.COPYFILE_EXCL);
      await options.afterCopy?.(f.path);
    }
    const problems = await verifyDataFolder(staging, manifest);
    if (problems.length > 0) {
      throw new BackupError(
        'restore_mismatch',
        `The restored copy does not match the backup: ${problems.join('; ')}`,
      );
    }
    await mkdir(into); // exclusive claim of the final name; fails if it appeared meanwhile
    claimed = true;
    for (const name of await readdir(staging)) {
      await rename(path.join(staging, name), path.join(into, name));
    }
    await rm(staging, { recursive: true, force: true });
    const final = await verifyDataFolder(into, manifest);
    if (final.length > 0) {
      throw new BackupError(
        'restore_mismatch',
        `The restored folder does not match the backup: ${final.join('; ')}`,
      );
    }
    return { dataDir: into, manifest };
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    if (claimed) await rm(into, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

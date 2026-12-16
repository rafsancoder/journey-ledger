// @vitest-environment node
import { createHash } from 'node:crypto';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonStore } from '../store.ts';
import {
  applyRestore,
  BackupError,
  createBackup,
  isSupportedRelativePath,
  previewRestore,
  verifyBackup,
} from './backup.ts';

let root: string;
let dataDir: string;
let outDir: string;
const RUN = 'run-1';

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

/** A synthetic data folder: real validated store records plus plain files in the real layout. */
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'jl-backup-'));
  dataDir = path.join(root, 'data');
  outDir = path.join(root, 'backups');
  await mkdir(outDir);
  const store = new JsonStore({ filePath: path.join(dataDir, 'journeyledger.json') });
  const p = await store.createProject({ name: 'Demo', baseUrl: 'http://localhost:3000' });
  await store.createJourney({
    projectId: p.id,
    name: 'Buy',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/' }],
  });
  await mkdir(path.join(dataDir, 'artifacts', RUN), { recursive: true });
  await writeFile(
    path.join(dataDir, 'artifacts', RUN, 'shot-1.png'),
    Buffer.from('png-bytes-1'),
  );
  await mkdir(path.join(dataDir, 'reports', 'rep-1', 'assets'), { recursive: true });
  await writeFile(path.join(dataDir, 'reports', 'rep-1', 'package.zip'), 'zip');
  await writeFile(path.join(dataDir, 'reports', 'rep-1', 'index.html'), '<html></html>');
  await writeFile(
    path.join(dataDir, 'reports', 'rep-1', 'assets', 'a-001-0123abcd.png'),
    'img',
  );
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const app = path.resolve(import.meta.dirname, '..', '..');
const make = () => createBackup({ dataDir, outDir, appRoot: app });

async function listAll(dir: string, rel = ''): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await listAll(dir, r)));
    else out.push(`${r}:${sha(await readFile(path.join(dir, r)))}`);
  }
  return out.sort();
}

describe('create and verify', () => {
  it('copies the store, screenshots and reports, and records versions and checksums', async () => {
    const { backupDir, manifest } = await make();
    expect(manifest.state).toBe('complete');
    expect(manifest.formatVersion).toBe(1);
    expect(manifest.storeSchemaVersion).toBe(3);
    expect(manifest.counts).toMatchObject({ projects: 1, journeys: 1, files: 5 });
    expect(manifest.files.map((f) => f.path)).toContain('artifacts/run-1/shot-1.png');
    expect((await verifyBackup(backupDir)).ok).toBe(true);
    // The source is unchanged.
    expect(await listAll(dataDir)).toHaveLength(5);
  });

  it('refuses a destination inside the data folder and one that contains it', async () => {
    await expect(
      createBackup({ dataDir, outDir: dataDir, appRoot: app }),
    ).rejects.toMatchObject({ code: 'overlap' });
    await mkdir(path.join(dataDir, 'inner'));
    await expect(
      createBackup({ dataDir, outDir: path.join(dataDir, 'inner'), appRoot: app }),
    ).rejects.toMatchObject({ code: 'overlap' });
    await expect(
      createBackup({ dataDir, outDir: root, appRoot: app }),
    ).rejects.toMatchObject({ code: 'overlap' });
  });

  it('does not copy foreign files and says so', async () => {
    await writeFile(path.join(dataDir, 'notes.txt'), 'private');
    const { manifest, backupDir } = await make();
    expect(manifest.files.some((f) => f.path === 'notes.txt')).toBe(false);
    expect(manifest.excluded).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'notes.txt' })]),
    );
    await expect(stat(path.join(backupDir, 'data', 'notes.txt'))).rejects.toBeTruthy();
  });

  it('refuses while a store write is half done, and leaves no backup folder', async () => {
    await writeFile(path.join(dataDir, 'journeyledger.json.123.abc.tmp'), '{');
    await expect(make()).rejects.toMatchObject({ code: 'writer_active' });
    expect(await readdir(outDir)).toEqual([]);
  });

  it('leaves no folder that looks like a backup when copying fails midway', async () => {
    await expect(
      createBackup({
        dataDir,
        outDir,
        appRoot: app,
        afterCopy: (rel) => {
          if (rel.startsWith('artifacts/')) throw new Error('disk full');
        },
      }),
    ).rejects.toThrow('disk full');
    expect(await readdir(outDir)).toEqual([]);
  });

  it('rejects a data file with an unsupported schema version, without migrating it', async () => {
    const file = path.join(dataDir, 'journeyledger.json');
    const raw = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
    raw.schemaVersion = 2;
    await writeFile(file, JSON.stringify(raw));
    await expect(make()).rejects.toMatchObject({ code: 'unsupported_schema' });
  });
});

describe('verification of a damaged backup (always on a COPY)', () => {
  it('rejects a changed file', async () => {
    const { backupDir } = await make();
    await writeFile(
      path.join(backupDir, 'data', 'artifacts', RUN, 'shot-1.png'),
      Buffer.from('png-bytes-X'),
    );
    const v = await verifyBackup(backupDir);
    expect(v.ok).toBe(false);
    expect(v.errors.join()).toMatch(/shot-1\.png.*checksum/);
  });

  it('rejects a removed file', async () => {
    const { backupDir } = await make();
    await rm(path.join(backupDir, 'data', 'reports', 'rep-1', 'package.zip'));
    expect((await verifyBackup(backupDir)).errors.join()).toMatch(
      /Missing file.*package\.zip/,
    );
  });

  it('rejects an extra unlisted file', async () => {
    const { backupDir } = await make();
    await writeFile(path.join(backupDir, 'data', 'extra.txt'), 'x');
    expect((await verifyBackup(backupDir)).errors.join()).toMatch(/not listed/);
  });

  it('rejects a folder without a manifest (an interrupted copy)', async () => {
    const { backupDir } = await make();
    await rm(path.join(backupDir, 'manifest.json'));
    expect((await verifyBackup(backupDir)).ok).toBe(false);
  });

  it('rejects an unsupported format version, an unsupported schema and a non-complete state', async () => {
    const { backupDir } = await make();
    const manifestPath = path.join(backupDir, 'manifest.json');
    const original = JSON.parse(await readFile(manifestPath, 'utf8')) as Record<
      string,
      unknown
    >;
    for (const [key, value, pattern] of [
      ['formatVersion', 2, /format version/],
      ['storeSchemaVersion', 4, /schema version/],
      ['state', 'copying', /not marked complete/],
      ['format', 'other', /not a JourneyLedger backup/],
    ] as const) {
      await writeFile(manifestPath, JSON.stringify({ ...original, [key]: value }));
      expect((await verifyBackup(backupDir)).errors.join()).toMatch(pattern);
    }
  });

  it('rejects manifest paths that are absolute, escaping, drive-lettered, backslashed or foreign', async () => {
    const { backupDir } = await make();
    const manifestPath = path.join(backupDir, 'manifest.json');
    const original = JSON.parse(await readFile(manifestPath, 'utf8')) as {
      files: { path: string; size: number; sha256: string }[];
    };
    for (const bad of [
      '/etc/passwd',
      '../secret.png',
      'artifacts/../../x',
      'C:/x.png',
      'artifacts\\run-1\\shot-1.png',
      'artifacts/run-1/shot-1.png/..',
      'node_modules/x.js',
      'artifacts/run-1/notes.txt',
    ]) {
      const files = [...original.files, { path: bad, size: 1, sha256: 'a'.repeat(64) }];
      await writeFile(manifestPath, JSON.stringify({ ...original, files }));
      const v = await verifyBackup(backupDir);
      expect(v.ok, bad).toBe(false);
    }
  });

  it('rejects duplicate and case-conflicting entries', async () => {
    const { backupDir } = await make();
    const manifestPath = path.join(backupDir, 'manifest.json');
    const original = JSON.parse(await readFile(manifestPath, 'utf8')) as {
      files: { path: string; size: number; sha256: string }[];
    };
    const first = original.files.find((f) => f.path === 'artifacts/run-1/shot-1.png')!;
    await writeFile(
      manifestPath,
      JSON.stringify({ ...original, files: [...original.files, first] }),
    );
    expect((await verifyBackup(backupDir)).errors.join()).toMatch(/Duplicate/);
    await writeFile(
      manifestPath,
      JSON.stringify({
        ...original,
        files: [...original.files, { ...first, path: 'artifacts/RUN-1/shot-1.png' }],
      }),
    );
    expect((await verifyBackup(backupDir)).ok).toBe(false);
  });

  it('rejects a symbolic link where a file is listed (skipped where links need privileges)', async () => {
    const { backupDir } = await make();
    const target = path.join(backupDir, 'data', 'artifacts', RUN, 'shot-1.png');
    const outside = path.join(root, 'outside.png');
    await writeFile(outside, Buffer.from('png-bytes-1'));
    await rm(target);
    try {
      await symlink(outside, target);
    } catch {
      return; // creating links needs a privilege on some systems; nothing to test there
    }
    expect((await verifyBackup(backupDir)).errors.join()).toMatch(/symbolic link/);
  });
});

describe('restore', () => {
  it('preview writes nothing and reports the destination and totals', async () => {
    const { backupDir } = await make();
    const into = path.join(root, 'restored');
    const before = await listAll(root);
    const p = await previewRestore(backupDir, into);
    expect(p.canProceed).toBe(true);
    expect(p.manifest?.counts.files).toBe(5);
    expect(await listAll(root)).toEqual(before);
    await expect(stat(into)).rejects.toBeTruthy();
  });

  it('restores a valid backup byte for byte, keeping identities', async () => {
    const { backupDir, manifest } = await make();
    const into = path.join(root, 'restored');
    const result = await applyRestore({ backupDir, into });
    expect(result.dataDir).toBe(into);
    expect(await listAll(into)).toEqual(await listAll(dataDir));
    const a = await new JsonStore({
      filePath: path.join(dataDir, 'journeyledger.json'),
    }).snapshot();
    const b = await new JsonStore({
      filePath: path.join(into, 'journeyledger.json'),
    }).snapshot();
    expect(b).toEqual(a);
    expect(manifest.files).toHaveLength(5);
    expect((await readdir(root)).filter((n) => n.includes('.partial-'))).toEqual([]);
  });

  it('refuses an existing destination, even an empty one, and leaves it alone', async () => {
    const { backupDir } = await make();
    const into = path.join(root, 'restored');
    await mkdir(into);
    await writeFile(path.join(into, 'mine.txt'), 'keep');
    await expect(applyRestore({ backupDir, into })).rejects.toMatchObject({
      code: 'preview_failed',
    });
    expect(await readdir(into)).toEqual(['mine.txt']);
    const empty = path.join(root, 'empty');
    await mkdir(empty);
    expect((await previewRestore(backupDir, empty)).canProceed).toBe(false);
  });

  it('refuses a damaged backup and creates nothing', async () => {
    const { backupDir } = await make();
    const copy = path.join(root, 'copy-of-backup');
    await cp(backupDir, copy, { recursive: true });
    await writeFile(
      path.join(copy, 'data', 'reports', 'rep-1', 'index.html'),
      'tampered',
    );
    const into = path.join(root, 'restored');
    await expect(applyRestore({ backupDir: copy, into })).rejects.toBeInstanceOf(
      BackupError,
    );
    await expect(stat(into)).rejects.toBeTruthy();
    expect((await readdir(root)).filter((n) => n.includes('partial'))).toEqual([]);
    expect((await verifyBackup(backupDir)).ok).toBe(true); // the original backup is untouched
  });

  it('removes what it created when copying fails, never reports success, and keeps the backup', async () => {
    const { backupDir } = await make();
    const into = path.join(root, 'restored');
    await expect(
      applyRestore({
        backupDir,
        into,
        afterCopy: (rel) => {
          if (rel.startsWith('reports/')) throw new Error('copy failed');
        },
      }),
    ).rejects.toThrow('copy failed');
    await expect(stat(into)).rejects.toBeTruthy();
    expect((await readdir(root)).filter((n) => n.includes('partial'))).toEqual([]);
    expect((await verifyBackup(backupDir)).ok).toBe(true);
  });

  it('refuses a destination inside the backup', async () => {
    const { backupDir } = await make();
    expect((await previewRestore(backupDir, path.join(backupDir, 'x'))).canProceed).toBe(
      false,
    );
  });
});

describe('supported layout', () => {
  it('accepts only the paths the application creates', () => {
    for (const ok of [
      'journeyledger.json',
      'artifacts/r1/s1.png',
      'artifacts/baselines/b.png',
      'reports/r/package.zip',
      'reports/r/assets/b-002-deadbeef.png',
    ]) {
      expect(isSupportedRelativePath(ok), ok).toBe(true);
    }
    for (const bad of [
      'other.json',
      'artifacts/x.png',
      'artifacts/r/s.exe',
      'reports/r/assets/x.png',
      'reports/r/other.txt',
      'artifacts/r/a/b.png',
      '',
    ]) {
      expect(isSupportedRelativePath(bad), bad).toBe(false);
    }
  });
});

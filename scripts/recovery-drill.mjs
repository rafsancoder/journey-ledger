// Local recovery drill (Day 19):  npm run recovery:drill [-- --out <folder>]
//
// Builds a synthetic dataset through the public interfaces (service API and CLI against the
// controlled demo site, in a temporary data folder), stops every process it started, backs the
// data up, verifies, previews and restores into a NEW folder, then starts a SEPARATE service on the
// restored folder and compares what it serves with what the original served. The restored service
// is never given a demo site to run against, so nothing can be re-run or re-captured.
// Exit code 0 only if every stage was verified. It never touches your real data/ folder and stops
// only the processes it started, by handle.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOST = '127.0.0.1';
const argv = process.argv.slice(2);
const oi = argv.indexOf('--out');
const OUT = path.resolve(oi >= 0 && argv[oi + 1] ? argv[oi + 1] : 'recovery-out');
const JOURNEY_FILE = path.join(ROOT, 'docs', 'examples', 'start-task.journey.json');

const stages = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const check = (c, m) => {
  if (!c) throw new Error(m);
};
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
async function stage(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    stages.push({ name, ok: true, ms: Date.now() - t, detail: detail ?? null });
    console.log(`[drill] ok: ${name}${detail ? ` (${detail})` : ''}`);
  } catch (error) {
    stages.push({ name, ok: false, ms: Date.now() - t, error: error.message });
    console.log(`[drill] FAILED: ${name}: ${error.message}`);
    throw error;
  }
}
const owned = [];
function start(script, env) {
  const child = spawn(process.execPath, [script], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  const handle = {
    child,
    exited: new Promise((r) => child.once('exit', (code, sig) => r({ code, sig }))),
  };
  owned.push(handle);
  return handle;
}
async function stopAndConfirm(handle, port) {
  if (handle.child.exitCode === null && handle.child.signalCode === null)
    handle.child.kill();
  const result = await Promise.race([handle.exited, sleep(10_000).then(() => null)]);
  check(result !== null, `process ${handle.child.pid} did not exit within 10 s`);
  const open = await new Promise((resolve) => {
    const s = net.connect(port, HOST);
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });
  check(!open, `port ${port} still answers after the process exited`);
}
async function waitFor(url, what) {
  const end = Date.now() + 30_000;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  throw new Error(`${what} did not answer at ${url}`);
}
function listFiles(dir, rel = '') {
  const out = {};
  for (const name of readdirSync(path.join(dir, rel))) {
    const r = rel ? `${rel}/${name}` : name;
    if (statSync(path.join(dir, r)).isDirectory()) Object.assign(out, listFiles(dir, r));
    else out[r] = sha(readFileSync(path.join(dir, r)));
  }
  return out;
}
function run(args) {
  const r = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 180_000,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const backupCmd = (args) => run(['server/backup/main.ts', ...args]);
function api(base) {
  return async (method, p, body) => {
    const r = await fetch(`${base}/api${p}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const bytes = Buffer.from(await r.arrayBuffer());
    const type = r.headers.get('content-type') ?? '';
    return {
      status: r.status,
      bytes,
      body: type.includes('json') ? JSON.parse(bytes.toString('utf8')) : bytes,
    };
  };
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(path.join(os.tmpdir(), 'jl-drill-'));
const originalData = path.join(work, 'original-data');
const backups = path.join(work, 'backups');
const restoredData = path.join(work, 'restored', 'data');
mkdirSync(originalData);
mkdirSync(backups);
mkdirSync(path.dirname(restoredData));
const summary = { result: 'error', stages, ids: {}, work, out: OUT };

try {
  const [demoPort, apiPort, restoredPort] = [
    await freePort(),
    await freePort(),
    await freePort(),
  ];
  const demo = `http://${HOST}:${demoPort}`;
  const origin = `http://${HOST}:${apiPort}`;
  const call = api(origin);
  const cliJson = (args) => {
    const r = spawnSync(
      process.execPath,
      ['cli/main.ts', ...args, '--json', '--api', origin],
      { cwd: ROOT, encoding: 'utf8' },
    );
    return { code: r.status, envelope: JSON.parse(r.stdout) };
  };
  let demoProc;
  let service;
  const original = {};

  await stage(
    'A. build the synthetic dataset through the public interfaces',
    async () => {
      demoProc = start('server/demo/main.ts', {
        JOURNEYLEDGER_DEMO_PORT: String(demoPort),
      });
      service = start('server/main.ts', {
        JOURNEYLEDGER_PORT: String(apiPort),
        JOURNEYLEDGER_DATA_FILE: path.join(originalData, 'journeyledger.json'),
        JOURNEYLEDGER_APPROVED_ORIGINS: demo,
      });
      await waitFor(`${origin}/api/health`, 'the service');
      await waitFor(`${demo}/`, 'the demo site');
      const project = (
        await call('POST', '/projects', {
          name: 'Recovery drill (synthetic)',
          baseUrl: demo,
        })
      ).body;
      const apply = cliJson([
        'journeys',
        'import',
        '--project',
        project.id,
        '--file',
        JOURNEY_FILE,
        '--apply',
      ]);
      check(apply.code === 0 && apply.envelope.outcome === 'created', 'import failed');
      const journey = (await call('GET', '/journeys')).body.find(
        (j) => j.projectId === project.id,
      );
      const finish = async (accessibility) => {
        const started = await call('POST', '/runs', {
          journeyId: journey.id,
          accessibility,
        });
        check(started.status === 202, `run start answered ${started.status}`);
        for (let i = 0; i < 300; i++) {
          const r = (await call('GET', `/runs/${started.body.id}`)).body;
          if (r.status !== 'running') return r;
          await sleep(300);
        }
        throw new Error('run did not finish');
      };
      const runA = await finish(true);
      check(runA.status === 'passed', `Run A ${runA.status}`);
      check(
        runA.accessibility?.status === 'completed' || runA.accessibility,
        'Run A has no accessibility result',
      );
      const shot = runA.evidence.screenshots[0];
      const baseline = await call('POST', '/baselines', {
        runId: runA.id,
        stepId: shot.stepId,
        artifactId: shot.id,
        expectedActiveVersionId: null,
        note: 'synthetic drill baseline',
      });
      check(baseline.status === 201, `baseline answered ${baseline.status}`);
      await fetch(`${demo}/__fixture/theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: 'changed' }),
      });
      const runB = await finish(true);
      check(runB.status === 'passed', `Run B ${runB.status}`);
      const compared = await call('POST', '/comparisons', { runId: runB.id });
      check(compared.status === 201, `compare answered ${compared.status}`);
      const reportA = await call('POST', '/reports', { runId: runA.id });
      const reportB = await call('POST', '/reports', { runId: runB.id });
      const reportC = await call('POST', '/reports/comparison', {
        runA: runA.id,
        runB: runB.id,
      });
      check(
        [reportA, reportB, reportC].every((r) => r.status === 201),
        'a report was not created',
      );
      Object.assign(summary.ids, {
        projectId: project.id,
        journeyId: journey.id,
        runA: runA.id,
        runB: runB.id,
        baselineId: baseline.body.id,
        comparisonIds: compared.body.results
          .filter((r) => r.kind === 'compared')
          .map((r) => r.comparison.id),
        singleRunReports: [reportA.body.id, reportB.body.id],
        comparisonReport: reportC.body.id,
      });
      // What the ORIGINAL service serves, recorded before anything is stopped.
      original.runs = [
        (await call('GET', `/runs/${runA.id}`)).body,
        (await call('GET', `/runs/${runB.id}`)).body,
      ];
      original.projects = (await call('GET', '/projects')).body;
      original.journeys = (await call('GET', '/journeys')).body;
      original.reports = (await call('GET', '/reports')).body;
      original.comparisons = [];
      for (const id of summary.ids.comparisonIds)
        original.comparisons.push((await call('GET', `/comparisons/${id}`)).body);
      original.images = {};
      for (const run of original.runs)
        for (const s of run.evidence.screenshots)
          original.images[s.id] = sha((await call('GET', `/artifacts/${s.id}`)).bytes);
      original.reportFiles = {};
      for (const id of [...summary.ids.singleRunReports, summary.ids.comparisonReport]) {
        for (const f of ['package.zip', 'index.html', 'report.md', 'manifest.json']) {
          original.reportFiles[`${id}/${f}`] = sha(
            (await call('GET', `/reports/${id}/files/${f}`)).bytes,
          );
        }
      }
      summary.counts = {
        runs: original.runs.length,
        comparisons: original.comparisons.length,
        reports: original.reports.length,
        images: Object.keys(original.images).length,
      };
      return `project ${project.id}, runs ${runA.id} and ${runB.id}, ${summary.counts.reports} reports, ${summary.counts.images} images`;
    },
  );

  let originalHashes;
  await stage(
    'B. stop the service and the demo (both started here) and confirm they exited',
    async () => {
      await stopAndConfirm(service, apiPort);
      await stopAndConfirm(demoProc, demoPort);
      originalHashes = listFiles(originalData);
      return `${Object.keys(originalHashes).length} files; exit codes service ${service.child.exitCode ?? service.child.signalCode}, demo ${demoProc.child.exitCode ?? demoProc.child.signalCode}`;
    },
  );

  let backupDir;
  await stage('C. create and verify the backup', async () => {
    const c = backupCmd(['create', '--data', originalData, '--out', backups]);
    check(c.code === 0, `create exit ${c.code}: ${c.err}${c.out}`);
    backupDir = path.join(backups, readdirSync(backups)[0]);
    const v = backupCmd(['verify', '--backup', backupDir]);
    check(v.code === 0, `verify exit ${v.code}: ${v.err}`);
    check(
      isDeepStrictEqual(listFiles(originalData), originalHashes),
      'the original data changed during the backup',
    );
    writeFileSync(path.join(OUT, 'backup-create.txt'), c.out);
    return c.out
      .split('\n')
      .find((l) => l.includes('files:'))
      ?.trim();
  });

  await stage('D. preview writes nothing, then restore into a fresh folder', async () => {
    const before = JSON.stringify(listFiles(work));
    const p = backupCmd(['restore', '--backup', backupDir, '--into', restoredData]);
    check(
      p.code === 0 && /nothing was written/.test(p.out),
      `preview exit ${p.code}: ${p.err}`,
    );
    check(JSON.stringify(listFiles(work)) === before, 'the preview changed files');
    const r = backupCmd([
      'restore',
      '--backup',
      backupDir,
      '--into',
      restoredData,
      '--apply',
    ]);
    check(r.code === 0, `restore exit ${r.code}: ${r.err}${r.out}`);
    const again = backupCmd([
      'restore',
      '--backup',
      backupDir,
      '--into',
      restoredData,
      '--apply',
    ]);
    check(
      again.code === 1 && /already exists/.test(again.err),
      'a second restore into the same folder was not refused',
    );
    writeFileSync(path.join(OUT, 'restore-apply.txt'), r.out);
    return 'preview unchanged; second restore refused';
  });

  await stage(
    'E. before starting anything: restored files equal the original, byte for byte',
    async () => {
      const restored = listFiles(restoredData);
      check(
        isDeepStrictEqual(restored, originalHashes),
        'restored files differ from the original data',
      );
      return `${Object.keys(restored).length} files identical`;
    },
  );

  let restoredHashesAtStart;
  await stage(
    'F-I. start a separate service on the restored folder and compare what it serves',
    async () => {
      restoredHashesAtStart = listFiles(restoredData);
      const svc = start('server/main.ts', {
        JOURNEYLEDGER_PORT: String(restoredPort),
        JOURNEYLEDGER_DATA_FILE: path.join(restoredData, 'journeyledger.json'),
        JOURNEYLEDGER_APPROVED_ORIGINS: demo, // nothing listens there: no run can happen
      });
      const rc = api(`http://${HOST}:${restoredPort}`);
      await waitFor(`http://${HOST}:${restoredPort}/api/health`, 'the restored service');
      const eq = (what, a, b) =>
        check(isDeepStrictEqual(a, b), `${what} differ after restore`);
      eq('projects', (await rc('GET', '/projects')).body, original.projects);
      eq('journeys', (await rc('GET', '/journeys')).body, original.journeys);
      for (const run of original.runs)
        eq(`run ${run.id}`, (await rc('GET', `/runs/${run.id}`)).body, run);
      eq('reports', (await rc('GET', '/reports')).body, original.reports);
      for (const c of original.comparisons)
        eq(
          `comparison ${c.comparison?.id ?? ''}`,
          (await rc('GET', `/comparisons/${c.comparison.id}`)).body,
          c,
        );
      for (const [id, hash] of Object.entries(original.images))
        check(
          sha((await rc('GET', `/artifacts/${id}`)).bytes) === hash,
          `image ${id} differs`,
        );
      for (const [key, hash] of Object.entries(original.reportFiles)) {
        const [id, f] = key.split('/');
        check(
          sha((await rc('GET', `/reports/${id}/files/${f}`)).bytes) === hash,
          `report file ${key} differs`,
        );
      }
      const runsNow = (await rc('GET', '/runs')).body;
      check(
        runsNow.length === 2,
        `restored service lists ${runsNow.length} runs, expected 2 (a run was started?)`,
      );
      await stopAndConfirm(svc, restoredPort);
      const after = listFiles(restoredData);
      const startupChanges = Object.keys(after).filter(
        (k) => after[k] !== restoredHashesAtStart[k],
      );
      summary.startupChanges = startupChanges;
      return `${Object.keys(original.images).length} images and ${Object.keys(original.reportFiles).length} report files identical; files changed by startup: ${startupChanges.length === 0 ? 'none' : startupChanges.join(', ')}`;
    },
  );

  await stage(
    'J. the original data is unchanged and the backup still verifies',
    async () => {
      check(
        isDeepStrictEqual(listFiles(originalData), originalHashes),
        'the original data changed',
      );
      check(
        backupCmd(['verify', '--backup', backupDir]).code === 0,
        'the backup no longer verifies',
      );
      return 'unchanged';
    },
  );
  summary.result = 'passed';
} catch (error) {
  summary.error = error.message;
  summary.result = 'failed';
} finally {
  for (const h of owned)
    if (h.child.exitCode === null && h.child.signalCode === null) h.child.kill();
  writeFileSync(path.join(OUT, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(
    summary.result === 'passed'
      ? `[drill] PASSED (summary: ${path.join(OUT, 'summary.json')})`
      : `[drill] FAILED: ${summary.error}`,
  );
  process.exitCode = summary.result === 'passed' ? 0 : 1;
}

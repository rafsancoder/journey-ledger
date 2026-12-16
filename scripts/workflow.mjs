/* global document */
// Integrated workflow check (Day 18):  npm run workflow:check [-- --out <folder>]
//
// One real pass through the public workflow, on isolated synthetic data (temporary data folder, free
// loopback ports, the controlled demo site). It uses the real CLI, the real API and the real dashboard
// (driven with Playwright):
//   1 start demo, service and dashboard       6 change the demo (theme "changed"); same saved journey
//   2 create a destination project            7 run it again (Run B) with the CLI
//   3 preview the portable journey (saves     8 open Run A and Run B in the dashboard comparison view
//     nothing), then apply it once            9 press "Export comparison", download the ZIP, extract it
//   4 verify the journey and its step ids    10 stop everything it started (by handle)
//   5 run it with the CLI (Run A)            11 open the extracted index.html offline
// Exit code: 0 every stage verified; 1 a stage failed (the first problem is printed). It never touches
// your real data/ folder and stops only the processes it started. Output: summary.json and artefacts.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOST = '127.0.0.1';
const argv = process.argv.slice(2);
const outIndex = argv.indexOf('--out');
const OUT = path.resolve(
  outIndex >= 0 && argv[outIndex + 1] ? argv[outIndex + 1] : 'workflow-out',
);
const JOURNEY_FILE = path.join(ROOT, 'docs', 'examples', 'start-task.journey.json');

const { chromium } = await import('playwright');
const { unzipSync } = await import('fflate');

const stages = [];
const owned = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
function check(condition, message) {
  if (!condition) throw new Error(message);
}
async function stage(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    stages.push({ name, ok: true, ms: Date.now() - t, detail: detail ?? null });
    console.log(`[workflow] ok: ${name}${detail ? ` (${detail})` : ''}`);
  } catch (error) {
    stages.push({ name, ok: false, ms: Date.now() - t, error: error.message });
    console.log(`[workflow] FAILED: ${name}: ${error.message}`);
    throw error;
  }
}
function start(script, args, env) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  owned.push(child);
  return child;
}
async function waitFor(url, what, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  throw new Error(`${what} did not answer at ${url} within ${ms / 1000} s`);
}
function cli(api, args) {
  const result = spawnSync(
    process.execPath,
    ['cli/main.ts', ...args, '--json', '--api', api],
    { cwd: ROOT, encoding: 'utf8', timeout: 180_000 },
  );
  let envelope = null;
  try {
    envelope = JSON.parse(result.stdout);
  } catch {
    /* reported by the caller */
  }
  return { code: result.status, envelope, stderr: result.stderr };
}

const summary = { result: 'error', stages, ids: {}, out: OUT };
mkdirSync(OUT, { recursive: true });
const data = mkdtempSync(path.join(os.tmpdir(), 'jl-workflow-'));
let browser;

try {
  const [demoPort, apiPort, webPort] = [
    await freePort(),
    await freePort(),
    await freePort(),
  ];
  const demo = `http://${HOST}:${demoPort}`;
  const api = `http://${HOST}:${apiPort}`;
  const web = `http://${HOST}:${webPort}`;
  const call = async (method, p, body) => {
    const r = await fetch(`${api}/api${p}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const type = r.headers.get('content-type') ?? '';
    return {
      status: r.status,
      body: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()),
    };
  };

  await stage(
    'start demo site, service and dashboard (isolated data, free ports)',
    async () => {
      start('server/demo/main.ts', [], { JOURNEYLEDGER_DEMO_PORT: String(demoPort) });
      start('server/main.ts', [], {
        JOURNEYLEDGER_PORT: String(apiPort),
        JOURNEYLEDGER_DATA_FILE: path.join(data, 'journeyledger.json'),
        JOURNEYLEDGER_APPROVED_ORIGINS: demo,
      });
      start(
        'node_modules/vite/bin/vite.js',
        ['--port', String(webPort), '--strictPort', '--bypass-lock'],
        {
          JOURNEYLEDGER_PORT: String(apiPort),
        },
      );
      await waitFor(`${api}/api/health`, 'the service');
      await waitFor(`${demo}/`, 'the demo site');
      await waitFor(`${web}/`, 'the dashboard');
      return `service ${api}, demo ${demo}, dashboard ${web}`;
    },
  );

  let project;
  await stage('create the destination project', async () => {
    const r = await call('POST', '/projects', {
      name: 'Workflow check (synthetic)',
      baseUrl: demo,
    });
    check(r.status === 201, `project creation answered ${r.status}`);
    project = r.body;
    summary.ids.projectId = project.id;
    return project.id;
  });

  await stage('preview the journey file: nothing is saved', async () => {
    const r = cli(api, [
      'journeys',
      'import',
      '--project',
      project.id,
      '--file',
      JOURNEY_FILE,
    ]);
    check(
      r.code === 0 && r.envelope?.outcome === 'previewed',
      `preview exit ${r.code}, outcome ${r.envelope?.outcome}`,
    );
    const list = await call('GET', '/journeys');
    check(
      list.body.filter((j) => j.projectId === project.id).length === 0,
      'the preview saved a journey',
    );
    return 'previewed, 0 journeys saved';
  });

  let journey;
  await stage('apply the import once and verify the new journey', async () => {
    const r = cli(api, [
      'journeys',
      'import',
      '--project',
      project.id,
      '--file',
      JOURNEY_FILE,
      '--apply',
    ]);
    check(
      r.code === 0 && r.envelope?.outcome === 'created',
      `apply exit ${r.code}, outcome ${r.envelope?.outcome}`,
    );
    const list = (await call('GET', '/journeys')).body.filter(
      (j) => j.projectId === project.id,
    );
    check(list.length === 1, `expected 1 journey in the project, found ${list.length}`);
    journey = list[0];
    check(
      journey.steps.length === 3 && journey.steps.every((s) => typeof s.id === 'string'),
      'the imported journey lacks fresh step ids',
    );
    summary.ids.journeyId = journey.id;
    summary.ids.stepIds = journey.steps.map((s) => s.id);
    return `journey ${journey.id}, ${journey.steps.length} steps`;
  });

  const runIt = async (label) => {
    const r = cli(api, ['run', '--project', project.id, '--journey', journey.id]);
    const run = r.envelope?.run;
    check(
      r.code === 0 && r.envelope?.outcome === 'passed',
      `${label}: CLI exit ${r.code}, outcome ${r.envelope?.outcome} (not a confirmed pass)`,
    );
    check(
      run?.id && run.confirmedTerminal,
      `${label}: the CLI did not confirm a terminal state`,
    );
    const saved = (await call('GET', `/runs/${run.id}`)).body;
    check(
      saved.projectId === project.id &&
        saved.journeyId === journey.id &&
        saved.status === 'passed',
      `${label}: the saved run does not match the CLI result`,
    );
    return saved;
  };

  let runA, runB;
  await stage(
    'Run A: run the imported journey with the CLI (demo look "default")',
    async () => {
      runA = await runIt('Run A');
      summary.ids.runA = runA.id;
      return `run ${runA.id} passed; accessibility ${runA.accessibility ? runA.accessibility.status : 'not requested'}`;
    },
  );

  await stage(
    'controlled change: switch the demo look to "changed" (journey untouched)',
    async () => {
      const r = await fetch(`${demo}/__fixture/theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: 'changed' }),
      });
      check(r.status === 200, `theme switch answered ${r.status}`);
      const after = (await call('GET', `/journeys/${journey.id}`)).body;
      check(
        JSON.stringify(after.steps) === JSON.stringify(journey.steps),
        'the saved journey changed',
      );
      return 'button and heading colours differ; selectors and texts unchanged';
    },
  );

  await stage('Run B: run the SAME saved journey again', async () => {
    runB = await runIt('Run B');
    summary.ids.runB = runB.id;
    check(runB.id !== runA.id, 'Run B has the same id as Run A');
    return `run ${runB.id} passed`;
  });

  browser = await chromium.launch();
  const compareUrl = `${web}/#/runs/compare?a=${runA.id}&b=${runB.id}`;
  let zipUrl;
  let exported;
  await stage('dashboard: compare the exact pair', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(compareUrl);
    await page
      .getByRole('heading', { name: 'Screenshots for the selected step' })
      .waitFor({ timeout: 30_000 });
    check(
      (await page.locator('#run-a').inputValue()) === runA.id,
      'the Run A selector shows another run',
    );
    check(
      (await page.locator('#run-b').inputValue()) === runB.id,
      'the Run B selector shows another run',
    );
    const text = await page.locator('main').innerText();
    check(
      text.includes(runA.id) && text.includes(runB.id),
      'the page does not name both runs',
    );
    check(
      text.includes('Accessibility was not scanned for this run') ||
        text.includes('Not scanned'),
      'the missing scan is not stated',
    );
    await page.waitForLoadState('networkidle');
    const images = await page.locator('main img').evaluateAll((list) =>
      list.map((i) => ({
        src: i.getAttribute('src'),
        ok: i.complete && i.naturalWidth > 0,
      })),
    );
    check(
      images.length === 2 && images.every((i) => i.ok),
      `expected 2 loaded screenshots, got ${JSON.stringify(images)}`,
    );
    // The default selected step is the first step (no outcome differs): each image must be THAT run's own capture.
    const firstShot = (run) =>
      run.evidence.screenshots.find((s) => s.stepId === run.steps[0].stepId).id;
    check(
      images[0].src.endsWith(firstShot(runA)) && images[1].src.endsWith(firstShot(runB)),
      'a screenshot is not the selected step capture of its own run',
    );
    await page.screenshot({
      path: path.join(OUT, 'dashboard-compare.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Export comparison' }).click();
    const done = page.getByText(/Comparison exported for Run A/);
    await done.waitFor({ timeout: 60_000 });
    const message = await done.innerText();
    check(
      message.includes(runA.id) &&
        message.includes(runB.id) &&
        message.indexOf(runA.id) < message.indexOf(runB.id),
      'the export message does not name the ordered pair',
    );
    zipUrl = new URL(
      await page.getByRole('link', { name: 'Download .zip' }).getAttribute('href'),
      web,
    ).href;
    await page.close();
    return `2 screenshots loaded, export ready`;
  });

  await stage('download and extract the comparison report', async () => {
    const reports = (await call('GET', '/reports')).body;
    exported = reports.find((r) => r.kind === 'comparison');
    check(
      exported && exported.runIds[0] === runA.id && exported.runIds[1] === runB.id,
      'the report record does not hold the ordered pair',
    );
    summary.ids.reportId = exported.id;
    const zip = Buffer.from(await (await fetch(zipUrl)).arrayBuffer());
    check(
      createHash('sha256').update(zip).digest('hex') === exported.package.sha256,
      'the downloaded ZIP does not match the recorded checksum',
    );
    const entries = unzipSync(new Uint8Array(zip));
    const dest = path.join(OUT, 'extracted');
    rmSync(dest, { recursive: true, force: true });
    for (const [name, bytes] of Object.entries(entries)) {
      mkdirSync(path.dirname(path.join(dest, name)), { recursive: true });
      writeFileSync(path.join(dest, name), bytes);
    }
    const text = (n) => Buffer.from(entries[n]).toString('utf8');
    const manifest = JSON.parse(text('manifest.json'));
    check(
      manifest.kind === 'comparison' &&
        manifest.runs.A.id === runA.id &&
        manifest.runs.B.id === runB.id,
      'the manifest does not hold the ordered pair',
    );
    for (const n of ['index.html', 'report.md']) {
      const t = text(n);
      check(
        t.includes(runA.id) &&
          t.includes(runB.id) &&
          t.indexOf(runA.id) < t.indexOf(runB.id),
        `${n} does not name the ordered pair`,
      );
    }
    const assets = Object.keys(entries).filter((n) => n.startsWith('assets/'));
    check(
      assets.length === 6 && manifest.evidence.length === 6,
      `expected 6 packaged images, found ${assets.length}`,
    );
    for (const e of manifest.evidence) {
      check(
        e.state === 'present' && assets.includes(e.path),
        `evidence ${e.ref} is not packaged`,
      );
      const sha = createHash('sha256').update(entries[e.path]).digest('hex');
      check(
        manifest.assets.find((a) => a.path === e.path)?.sha256 === sha,
        `asset ${e.path} differs from the manifest`,
      );
      const stored = (await call('GET', `/artifacts/${e.artifactId}`)).body;
      check(
        Buffer.isBuffer(stored) &&
          createHash('sha256').update(stored).digest('hex') === sha,
        `asset ${e.path} is not the saved image of its run`,
      );
    }
    // The two looks genuinely differ: the packaged step-1 images of Run A and Run B are not the same file.
    const a1 = manifest.assets.find((a) => a.path.startsWith('assets/a-001'));
    const b1 = manifest.assets.find((a) => a.path.startsWith('assets/b-001'));
    check(
      a1.sha256 !== b1.sha256,
      'Run A and Run B step 1 images are identical (the controlled change was not captured)',
    );
    check(
      text('index.html').includes('Accessibility was not scanned for this run'),
      'the report does not state the missing scan',
    );
    return `${assets.length} images, ZIP ${zip.length} bytes, checksum verified`;
  });

  await browser.close();
  browser = undefined;

  await stage('stop the dashboard, service and demo that were started here', async () => {
    for (const child of owned) child.kill();
    await sleep(1500);
    for (const port of [demoPort, apiPort, webPort]) {
      const open = await new Promise((resolve) => {
        const s = net.connect(port, HOST);
        s.once('connect', () => (s.destroy(), resolve(true)));
        s.once('error', () => resolve(false));
      });
      check(!open, `port ${port} still answers`);
    }
    return 'ports closed';
  });

  await stage('open the extracted report offline', async () => {
    browser = await chromium.launch();
    const context = await browser.newContext({
      offline: true,
      viewport: { width: 1100, height: 900 },
    });
    const nonFile = [];
    const errors = [];
    await context.route('**/*', (route) => {
      if (!route.request().url().startsWith('file:')) {
        nonFile.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(OUT, 'extracted', 'index.html')).href);
    const result = await page.evaluate(async () => {
      const imgs = [...document.images];
      await Promise.all(imgs.map((i) => i.decode().catch(() => null)));
      return {
        images: imgs.length,
        loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
        scripts: document.scripts.length,
        limits: document.body.innerText.includes('not evidence of a regression'),
      };
    });
    await page.screenshot({ path: path.join(OUT, 'report-offline.png'), fullPage: true });
    await browser.close();
    browser = undefined;
    check(
      result.images === 6 && result.loaded === 6,
      `images loaded ${result.loaded}/${result.images}`,
    );
    check(
      result.scripts === 0 && nonFile.length === 0 && errors.length === 0,
      `scripts ${result.scripts}, non-file requests ${nonFile.length}, console errors ${errors.length}`,
    );
    check(result.limits, 'the limitations text is missing');
    return '6/6 images, 0 scripts, 0 network requests, 0 console errors';
  });

  summary.result = 'passed';
} catch (error) {
  summary.result = 'failed';
  summary.error = error.message;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  for (const child of owned) child.kill();
  rmSync(data, { recursive: true, force: true });
  writeFileSync(path.join(OUT, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(
    `[workflow] ${summary.result.toUpperCase()}${summary.error ? `: ${summary.error}` : ''} (summary: ${path.join(OUT, 'summary.json')})`,
  );
  process.exitCode = summary.result === 'passed' ? 0 : 1;
}

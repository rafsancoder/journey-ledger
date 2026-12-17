/* global document, window */
// Records and encodes the product demo video (Day 21):  npm run demo:video [-- --out <folder>]
//
// Everything runs on an ISOLATED stack with synthetic data: the controlled demo site, the service
// (temporary data folder) and the dashboard, each on a free loopback port. It drives the REAL redesigned
// app with Playwright, draws short captions and highlights over the page, records 1920x1080, encodes
// VP9 WebM with the ffmpeg that Playwright installed, and writes a poster frame and chapter times.
// Your own data/ folder is never touched. Only processes started here are stopped (by handle).
//
// What is shown is real: the journey is run live in Chromium and its result appears when it exists.
// Nothing is sped up or cut: waiting in the video is the waiting that happened.
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOST = '127.0.0.1';
const argv = process.argv.slice(2);
const oi = argv.indexOf('--out');
const OUT = path.resolve(
  oi >= 0 && argv[oi + 1] ? argv[oi + 1] : path.join(ROOT, 'public', 'media'),
);
const BASENAME = 'journeyledger-demo';
const W = 1920;
const H = 1080;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const owned = [];
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
function start(script, args, env) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  owned.push(child);
  return child;
}
async function waitFor(url, what) {
  const end = Date.now() + 40_000;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error(`${what} did not answer at ${url}`);
}

const work = mkdtempSync(path.join(os.tmpdir(), 'jl-video-'));
const raw = path.join(work, 'raw');
mkdirSync(raw);
mkdirSync(OUT, { recursive: true });
function findFfmpeg() {
  const bases = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter(Boolean);
  for (const b of bases) {
    if (!existsSync(b)) continue;
    for (const d of readdirSync(b)) {
      if (!d.startsWith('ffmpeg-')) continue;
      for (const f of readdirSync(path.join(b, d)))
        if (/^ffmpeg(-[a-z0-9]+)?(\.exe)?$/.test(f)) return path.join(b, d, f);
    }
  }
  throw new Error('Playwright ffmpeg not found. Run: npm run browser:install');
}

let browser;
try {
  const [demoPort, apiPort, webPort] = [
    await freePort(),
    await freePort(),
    await freePort(),
  ];
  const demo = `http://${HOST}:${demoPort}`;
  const web = `http://${HOST}:${webPort}`;
  const api = `http://${HOST}:${apiPort}/api`;
  start('server/demo/main.ts', [], { JOURNEYLEDGER_DEMO_PORT: String(demoPort) });
  start('server/main.ts', [], {
    JOURNEYLEDGER_PORT: String(apiPort),
    JOURNEYLEDGER_DATA_FILE: path.join(work, 'data', 'journeyledger.json'),
    JOURNEYLEDGER_APPROVED_ORIGINS: demo,
  });
  start(
    'node_modules/vite/bin/vite.js',
    ['--port', String(webPort), '--strictPort', '--bypass-lock'],
    { JOURNEYLEDGER_PORT: String(apiPort) },
  );
  await waitFor(`${api}/health`, 'the service');
  await waitFor(`${demo}/`, 'the demo site');
  await waitFor(`${web}/`, 'the dashboard');

  const call = async (method, p, body) => {
    const r = await fetch(`${api}${p}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, body: await r.json() };
  };
  const setTheme = (theme) =>
    fetch(`${demo}/__fixture/theme`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    });
  const finish = async (id) => {
    for (let i = 0; i < 200; i++) {
      const r = (await call('GET', `/runs/${id}`)).body;
      if (r.status !== 'running') return r;
      await sleep(250);
    }
    throw new Error('a run did not finish');
  };

  // Synthetic data through the public API: one project, one journey, Run A on the default look.
  const project = (
    await call('POST', '/projects', {
      name: 'Demo shop (synthetic)',
      description: 'Synthetic data for the demo video.',
      baseUrl: demo,
    })
  ).body;
  const journey = (
    await call('POST', '/journeys', {
      projectId: project.id,
      name: 'Start task',
      viewport: 'desktop',
      steps: [
        { type: 'navigate', path: '/' },
        { type: 'click', selector: '[data-testid="start-button"]' },
        {
          type: 'assert-text',
          selector: '[data-testid="status"]',
          expectedText: 'Task complete',
        },
      ],
    })
  ).body;
  await setTheme('default');
  const started = await call('POST', '/runs', { journeyId: journey.id });
  const runA = await finish(started.body.id);
  if (runA.status !== 'passed') throw new Error(`Run A ${runA.status}`);
  await setTheme('changed'); // the page changes between the two runs; the saved journey does not

  browser = await chromium.launch({ headless: true });
  const t0 = Date.now();
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    recordVideo: { dir: raw, size: { width: W, height: H } },
  });
  const page = await context.newPage();
  const chapters = [];
  const mark = (name) =>
    chapters.push({ name, at: +((Date.now() - t0) / 1000).toFixed(1) });
  const wait = (ms) => page.waitForTimeout(ms);

  let zoom = 1;
  async function setZoom(z) {
    zoom = z;
    await page.evaluate((v) => {
      document.documentElement.style.zoom = String(v);
      const cap = document.getElementById('demo-caption');
      if (cap) cap.style.zoom = String(1.3 / v);
    }, z);
  }
  async function zoomTo(z, ms = 600) {
    const from = zoom;
    for (let i = 1; i <= 8; i++) {
      await setZoom(from + ((z - from) * i) / 8);
      await wait(ms / 8);
    }
  }
  async function caption(text) {
    await page.evaluate(
      ([t, z]) => {
        let el = document.getElementById('demo-caption');
        if (!el) {
          el = document.createElement('div');
          el.id = 'demo-caption';
          el.setAttribute('aria-hidden', 'true');
          el.style.cssText =
            'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:99999;display:flex;align-items:center;gap:12px;padding:14px 26px;border-radius:999px;background:#fff;color:#171717;font:600 22px system-ui,Segoe UI,sans-serif;border:1px solid rgba(23,23,23,.1);box-shadow:0 18px 40px -16px rgba(23,23,23,.45);white-space:nowrap';
          const dot = document.createElement('span');
          dot.style.cssText =
            'width:14px;height:14px;border-radius:50%;background:linear-gradient(135deg,#5c8dff,#ff4fd8,#ff6b4a)';
          const label = document.createElement('span');
          label.id = 'demo-caption-text';
          el.append(dot, label);
          document.body.appendChild(el);
        }
        document.getElementById('demo-caption-text').textContent = t;
        el.style.zoom = String(1.3 / z);
      },
      [text, zoom],
    );
  }
  async function spotlight(locator, ms) {
    const handle = await locator.elementHandle();
    await handle.scrollIntoViewIfNeeded();
    await handle.evaluate((el) => {
      el.dataset.prevOutline = el.style.outline;
      el.style.transition = 'outline-color 200ms, box-shadow 200ms';
      el.style.outline = '4px solid #ff4fd8';
      el.style.outlineOffset = '6px';
      el.style.boxShadow = '0 0 0 12px rgb(255 79 216 / 0.14)';
    });
    await wait(ms);
    await handle.evaluate((el) => {
      el.style.outline = el.dataset.prevOutline ?? '';
      el.style.boxShadow = '';
    });
  }
  async function glide(x, y, steps = 30) {
    await page.mouse.move(x, y, { steps });
  }
  const go = async (hash) => {
    await page.goto(`${web}/#${hash}`);
    await page.waitForLoadState('domcontentloaded');
    // A hash-only change keeps the old scroll position, so start every chapter at the top.
    await page.evaluate(() => window.scrollTo(0, 0));
  };

  // 1. Introduce the product (the real welcome page).
  await go('/welcome');
  await page.waitForSelector('#hero-title');
  await setZoom(1.15);
  mark('intro');
  await caption('JourneyLedger turns every user journey into evidence');
  await glide(1100, 700);
  await wait(900);
  await glide(1500, 600, 40);
  await wait(1400);

  // 1b. The dashboard: recent runs with their separate results, and what needs attention.
  await go('/');
  await page.getByRole('heading', { name: 'Recent runs' }).waitFor();
  await setZoom(1.25);
  mark('overview');
  await caption('See your workspace');
  await wait(900);
  await spotlight(
    page.locator('section', {
      has: page.getByRole('heading', { name: 'Recent runs' }),
    }),
    3400,
  );

  // 2. Define the steps: open the saved journey.
  await go('/journeys');
  await page.getByRole('link', { name: /Edit journey Start task/ }).waitFor();
  await setZoom(1.35);
  mark('define');
  await caption('Define the steps');
  await wait(900);
  await page.getByRole('link', { name: /Edit journey Start task/ }).click();
  await page.locator('legend', { hasText: 'Steps' }).waitFor();
  await wait(700);
  await spotlight(
    page.locator('fieldset', { has: page.locator('legend', { hasText: 'Steps' }) }),
    4400,
  );

  // 3. Run the journey for real.
  await go('/journeys');
  await page.getByRole('button', { name: /Run journey Start task/ }).waitFor();
  mark('run');
  await caption('Run the journey');
  await wait(1300);
  await page.getByRole('button', { name: /Run journey Start task/ }).click();
  await page.getByText('Passed', { exact: true }).first().waitFor({ timeout: 60_000 });
  await wait(3400);

  // 4. Inspect the evidence.
  await caption('Inspect the evidence');
  mark('evidence');
  const shot = page.locator('main img').first();
  await shot.waitFor();
  await zoomTo(1.6, 700);
  await spotlight(shot, 3200);
  await zoomTo(1.35, 500);
  const runBId = (await page.evaluate(() => window.location.hash)).split('/runs/')[1];

  // 5. Compare the two saved runs.
  await go(`/runs/compare?a=${runA.id}&b=${runBId}`);
  await page.waitForSelector('main img');
  mark('compare');
  await caption('Compare saved results');
  await wait(1800);
  await page
    .getByRole('heading', { name: /Screenshots for the selected step/ })
    .scrollIntoViewIfNeeded();
  await wait(600);
  await zoomTo(1.5, 600);
  await spotlight(page.locator('main img').first(), 1800);
  await spotlight(page.locator('main img').nth(1), 1800);
  await zoomTo(1.35, 400);

  // 6. Export the report.
  await caption('Export the report');
  mark('export');
  const exportButton = page.getByRole('button', { name: 'Export comparison' });
  await exportButton.scrollIntoViewIfNeeded();
  await wait(900);
  await exportButton.click();
  await page.getByRole('link', { name: 'Open the report' }).waitFor({ timeout: 60_000 });
  await wait(1000);
  await page.getByRole('link', { name: 'Open the report' }).click();
  await page.getByRole('heading', { level: 2 }).first().waitFor();
  await wait(3600);

  // 7. Finish on the welcome page.
  await go('/welcome');
  await page.waitForSelector('#hero-title');
  await setZoom(1.15);
  await page.evaluate(() => document.getElementById('demo-caption')?.remove());
  mark('outro');
  await caption('Open the app, or follow the setup guide');
  await glide(960, 600);
  await wait(4400);

  const videoHandle = page.video();
  await context.close();
  const rawFile = await videoHandle.path();
  await browser.close();
  browser = undefined;

  // Encode: small, browser-playable VP9 WebM without audio.
  const ff = findFfmpeg();
  const finalVideo = path.join(OUT, `${BASENAME}-silent.webm`);
  const enc = spawnSync(
    ff,
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      rawFile,
      '-an',
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      '35',
      '-row-mt',
      '1',
      '-deadline',
      'good',
      '-cpu-used',
      '2',
      '-pix_fmt',
      'yuv420p',
      finalVideo,
    ],
    { encoding: 'utf8' },
  );
  if (enc.status !== 0) throw new Error(`encoding failed: ${enc.stderr}`);

  // Measure duration and cut a poster from the finished file, in a browser.
  const checker = await chromium.launch();
  const cp = await checker.newPage({ viewport: { width: 1280, height: 720 } });
  await cp.goto(`file:///${finalVideo.replace(/\\/g, '/')}`);
  await cp.waitForSelector('video');
  const meta = await cp.evaluate(
    () =>
      new Promise((res) => {
        const v = document.querySelector('video');
        const f = () => res({ d: v.duration, w: v.videoWidth, h: v.videoHeight });
        if (v.readyState > 0) f();
        else v.addEventListener('loadedmetadata', f);
      }),
  );
  // About 4.5 s into the comparison chapter: Run A and Run B side by side, the highlighted screenshot.
  const posterAt = (chapters.find((c) => c.name === 'compare')?.at ?? 20) + 4.5;
  await cp.evaluate(
    (t) =>
      new Promise((res) => {
        const v = document.querySelector('video');
        v.onseeked = () => res();
        v.currentTime = t;
      }),
    posterAt,
  );
  const posterFile = path.join(OUT, `${BASENAME}-poster.jpg`);
  // The browser's own video page draws player controls over the frame; the poster must not show them.
  await cp.evaluate(() => {
    document.querySelector('video').controls = false;
  });
  const el = await cp.$('video');
  await el.screenshot({ path: posterFile, type: 'jpeg', quality: 82 });
  await checker.close();

  const info = {
    file: `${BASENAME}-silent.webm`,
    durationSeconds: +meta.d.toFixed(1),
    width: meta.w,
    height: meta.h,
    bytes: statSync(finalVideo).size,
    posterAt,
    chapters,
    generatedAt: new Date().toISOString(),
  };
  writeFileSync(path.join(OUT, `${BASENAME}.json`), `${JSON.stringify(info, null, 2)}\n`);
  console.log(JSON.stringify(info, null, 2));
  // The narration step (Windows speech engine) turns the silent file into the final video.
  if (process.platform === 'win32') {
    const v = spawnSync(process.execPath, ['scripts/demo-voiceover.mjs', '--dir', OUT], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    if (v.status !== 0) throw new Error('adding the voice-over failed');
  } else {
    console.log(
      'Voice-over skipped (needs the Windows speech engine): the silent video was written.',
    );
  }
} finally {
  if (browser) await browser.close().catch(() => undefined);
  for (const child of owned)
    if (child.exitCode === null && child.signalCode === null) child.kill();
  await Promise.all(
    owned.map((c) =>
      c.exitCode !== null || c.signalCode !== null
        ? null
        : new Promise((r) => c.once('exit', r)),
    ),
  );
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    /* a temporary folder that could not be removed is left to the operating system */
  }
}

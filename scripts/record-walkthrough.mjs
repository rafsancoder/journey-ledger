/* global document */
// Records a short screen video of the real dashboard (Day 20):  npm run walkthrough:record [-- --out <file.webm>]
// Needs the app running (npm run dev) with some runs saved (npm run demo:seed, then run a journey twice).
// It only READS and navigates: it creates no project, run or report. Captions are drawn on top of the page.
import { mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const oi = argv.indexOf('--out');
const OUT = path.resolve(
  oi >= 0 && argv[oi + 1]
    ? argv[oi + 1]
    : path.join(ROOT, 'docs', 'media', 'walkthrough.webm'),
);
const BASE = process.env.JOURNEYLEDGER_WEB ?? 'http://127.0.0.1:5173';
const API = `${BASE}/api`;
const tmp = path.join(path.dirname(OUT), '.recording-tmp');
mkdirSync(tmp, { recursive: true });

const runs = await (await fetch(`${API}/runs`)).json();
const starts = runs
  .filter(
    (r) =>
      r.journeyName.startsWith('Demo: start task (should pass)') && r.status === 'passed',
  )
  .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
if (starts.length < 2)
  throw new Error(
    'Need two passed runs of "Demo: start task". Run the demo journeys first.',
  );
const [a, b] = starts.slice(-2);
const reports = await (await fetch(`${API}/reports`)).json();
const comparison = reports.find((r) => r.kind === 'comparison');

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: tmp, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();
const sleep = (ms) => page.waitForTimeout(ms);
async function caption(text) {
  await page.evaluate((t) => {
    let el = document.getElementById('walkthrough-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'walkthrough-caption';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText =
        'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;max-width:900px;padding:14px 22px;border-radius:14px;background:rgba(15,23,42,.92);color:#fff;font:600 20px system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.35);text-align:center';
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
}
async function glide(x, y, steps = 25) {
  await page.mouse.move(x, y, { steps });
}
async function slowScroll(px, ms) {
  const n = 20;
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, px / n);
    await sleep(ms / n);
  }
}

await page.goto(`${BASE}/#/`);
await page.waitForSelector('h2#hero-heading');
await caption('JourneyLedger: save a journey, run it, compare it, keep the evidence');
await glide(700, 200);
await sleep(1200);
await glide(1000, 260, 40);
await sleep(1800);
await caption('Everything is saved on this computer: projects, journeys and runs');
await slowScroll(300, 2200);
await sleep(600);

await page.goto(`${BASE}/#/journeys`);
await caption('A journey is a short list of steps: open a page, click, check some text');
await sleep(3200);

await page.goto(`${BASE}/#/runs`);
await caption(
  'Each run is saved with its result, screenshots and optional accessibility scan',
);
await sleep(3500);

await page.goto(`${BASE}/#/runs/compare?a=${a.id}&b=${b.id}`);
await page.waitForSelector('main img');
await caption(
  'Compare two runs of the same journey, side by side: before and after a change',
);
await sleep(2800);
await slowScroll(900, 3500);
await caption('The saved screenshots show exactly what changed between the two runs');
await sleep(3000);
await slowScroll(700, 3000);
await caption('Export the pair as a report that opens without the app or the internet');
await sleep(3200);

if (comparison) {
  await page.goto(`${BASE}/#/reports/${comparison.id}`);
  await caption('The exported comparison report: results and images, ready to share');
  await sleep(4200);
}
await caption('Run it. Compare it. Keep the evidence.');
await sleep(2200);

const video = page.video();
await context.close();
const file = await video.path();
renameSync(file, OUT);
await browser.close();
console.log(`Saved ${OUT}`);

// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Browser } from 'playwright';
import { chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCESSIBILITY_PROFILE, safeGuidanceUrl } from '../../shared/accessibility.ts';
import type { StepInput, TestRun } from '../../shared/types.ts';
import { summariseRun } from '../../shared/types.ts';
import { createApiServer } from '../app.ts';
import { createDemoServer } from '../demo/demoServer.ts';
import type { RunnerLimits } from '../runner/config.ts';
import { DEFAULT_LIMITS } from '../runner/config.ts';
import { RunManager } from '../runner/runManager.ts';
import { JsonStore, StoreCorruptError } from '../store.ts';
import { loadAxe, newScanRecord } from './engine.ts';

/**
 * Day 7 with REAL Chromium and the REAL demo site (both on loopback, random ports, temporary
 * data). The engine is the real axe-core. Where a test needs a scanner that hangs or fails, it
 * replaces only the script injected into the page (`axeSource`): the page, the browser, the
 * timers and the cleanup are all real.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 2_000,
  navigationMs: 5_000,
  runMs: 30_000,
};
const T = 90_000;
const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';

const a11ySteps: StepInput[] = [
  { type: 'navigate', path: '/a11y' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];

let demoOrigin = '';
let demo: ReturnType<typeof createDemoServer>;
beforeAll(async () => {
  demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await demo.close();
});

let dir: string;
let file: string;
let store: JsonStore;
let launched: Browser[] = [];
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-a11y-'));
  file = path.join(dir, 'journeyledger.json');
  store = new JsonStore({ filePath: file });
  launched = [];
  await setA11y('broken');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const trackingLauncher = async (timeout: number) => {
  const browser = await chromium.launch({ headless: true, timeout });
  launched.push(browser);
  return browser;
};

function manager(options: { limits?: RunnerLimits; axeSource?: string } = {}) {
  return new RunManager({
    store,
    approvedOrigins: [demoOrigin],
    limits: options.limits ?? FAST,
    launchBrowser: trackingLauncher,
    ...(options.axeSource === undefined ? {} : { axeSource: options.axeSource }),
  });
}

async function setA11y(state: string) {
  const response = await fetch(`${demoOrigin}/__fixture/a11y`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
  expect(response.status).toBe(200);
}

async function saveJourney(steps: StepInput[] = a11ySteps) {
  const project = await store.createProject({ name: 'Demo', baseUrl: demoOrigin });
  return store.createJourney({
    projectId: project.id,
    name: 'A11y journey',
    viewport: 'desktop',
    steps,
  });
}

async function runAndWait(
  runner: RunManager,
  journeyId: string,
  accessibility?: boolean,
): Promise<TestRun> {
  const started = await runner.start(
    journeyId,
    accessibility === undefined ? {} : { accessibility },
  );
  await runner.idle();
  return store.getRun(started.id);
}

describe('demo accessibility fixture', () => {
  it('serves deliberate problems only on /a11y, and a corrected page on request', async () => {
    const root = await (await fetch(`${demoOrigin}/`)).text();
    expect(root).not.toContain('name-input');
    const broken = await (await fetch(`${demoOrigin}/a11y`)).text();
    expect(broken).toContain('data-testid="name-input"');
    expect(broken).not.toContain('aria-label');
    await setA11y('fixed');
    const fixed = await (await fetch(`${demoOrigin}/a11y`)).text();
    expect(fixed).toContain('<label for="name-input">');
    expect(fixed).toContain('aria-label="Open settings"');
    for (const token of ['data-testid="start-button"', 'data-testid="status"']) {
      expect(fixed).toContain(token);
    }
  });

  it('refuses unknown states and non-JSON requests', async () => {
    const bad = await fetch(`${demoOrigin}/__fixture/a11y`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'perfect' }),
    });
    expect(bad.status).toBe(400);
    const form = await fetch(`${demoOrigin}/__fixture/a11y`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'fixed',
    });
    expect(form.status).toBe(405);
  });
});

describe('scanning switched off (the default)', () => {
  it(
    'leaves the run exactly as before: no scan record, no summary entry',
    async () => {
      const journey = await saveJourney();
      const run = await runAndWait(manager(), journey.id);
      expect(run.status).toBe('passed');
      expect(run.accessibility).toBeUndefined();
      expect(summariseRun(run).accessibility).toBeUndefined();
    },
    T,
  );
});

describe('a scan of the final page state (real axe-core, real Chromium)', () => {
  it(
    'passes the steps, detects the deliberate problems and records what it scanned',
    async () => {
      const journey = await saveJourney();
      const run = await runAndWait(manager(), journey.id, true);

      // Functional outcome is untouched by accessibility findings.
      expect(run.status).toBe('passed');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'passed', 'passed']);
      expect(run.error).toBeUndefined();
      // The popup guard and origin guard saw nothing unusual: no extra window, nothing blocked.
      expect(run.notes).toEqual([]);

      const scan = run.accessibility;
      expect(scan?.status).toBe('completed');
      if (!scan?.results) throw new Error('expected results');
      expect(scan.engine).toEqual({ name: 'axe-core', version: loadAxe().version });
      expect(scan.profile.tags).toEqual([...ACCESSIBILITY_PROFILE.tags]);
      expect(scan.profile.unsupportedTags).toEqual([]);
      expect(scan.profile.iframes).toBe(false);
      expect(scan.profile.exclusions).toEqual([]);
      expect(scan.viewport).toEqual({ name: 'desktop', width: 1280, height: 800 });
      expect(scan.pageUrl).toBe(`${demoOrigin}/a11y`);
      expect(scan.checkpoint).toEqual({
        kind: 'final-step',
        stepId: run.steps[2]?.stepId,
        position: 3,
      });
      expect(Date.parse(scan.startedAt ?? '')).toBeGreaterThan(0);
      expect(Date.parse(scan.completedAt ?? '')).toBeGreaterThanOrEqual(
        Date.parse(scan.startedAt ?? ''),
      );
      // The nearby screenshot is the final step's own, with its own separate capture time.
      const shot = run.evidence?.screenshots.find(
        (s) => s.id === scan.nearbyScreenshotId,
      );
      expect(shot?.stepId).toBe(run.steps[2]?.stepId);
      expect(shot?.kind).toBe('after-step');
      expect(Date.parse(shot?.capturedAt ?? '')).toBeLessThanOrEqual(
        Date.parse(scan.startedAt ?? ''),
      );

      // The specific deliberate problems, and their targets.
      const byId = new Map(scan.results.violations.map((v) => [v.id, v]));
      expect([...byId.keys()].sort()).toEqual(['button-name', 'label']);
      expect(byId.get('label')?.nodes.map((n) => n.target)).toEqual([['input']]);
      expect(byId.get('button-name')?.nodes.map((n) => n.target)).toEqual([['.icon']]);
      expect(byId.get('label')?.nodes[0]?.html).toContain('data-testid="name-input"');
      expect(byId.get('button-name')?.nodes[0]?.failureSummary).toContain(
        'aria-label attribute does not exist',
      );
      for (const rule of scan.results.violations) {
        expect(rule.impact).toBe('critical');
        expect(safeGuidanceUrl(rule.helpUrl)).not.toBeNull();
        expect(rule.tags.some((t) => t.startsWith('wcag'))).toBe(true);
      }
      const counts = scan.results.counts;
      expect(counts.violationRules).toBe(2);
      expect(counts.violationNodeEntries).toBe(2);
      expect(counts.violationUniqueTargets).toBe(2);
      expect(counts.passedRules).toBeGreaterThan(0);
      expect(counts.inapplicableRules).toBeGreaterThan(0);
      expect(scan.results.needsReview).toEqual([]);
      expect(summariseRun(run).accessibility?.counts?.violationRules).toBe(2);
    },
    T,
  );

  it(
    'reopens saved results after a restart, and a fixed page gives a NEW scan while the old one stays unchanged',
    async () => {
      const journey = await saveJourney();
      const runner = manager();
      const first = await runAndWait(runner, journey.id, true);
      const firstSnapshot = JSON.stringify(first.accessibility);

      await setA11y('fixed');
      const second = await runAndWait(runner, journey.id, true);

      // Restart: a brand-new store object on the same file.
      const reopened = new JsonStore({ filePath: file });
      const reloadedFirst = await reopened.getRun(first.id);
      const reloadedSecond = await reopened.getRun(second.id);
      expect(JSON.stringify(reloadedFirst.accessibility)).toBe(firstSnapshot);

      const ids = (run: TestRun) =>
        run.accessibility?.results?.violations.map((v) => v.id) ?? [];
      expect(ids(reloadedFirst).sort()).toEqual(['button-name', 'label']);
      // Both targeted violations are gone from the new scan. Nothing else is claimed.
      expect(reloadedSecond.accessibility?.status).toBe('completed');
      expect(ids(reloadedSecond)).not.toContain('label');
      expect(ids(reloadedSecond)).not.toContain('button-name');
      expect(reloadedSecond.accessibility?.id).not.toBe(reloadedFirst.accessibility?.id);
      expect(reloadedSecond.id).not.toBe(reloadedFirst.id);
      // Same journey and steps: the functional result is the same in both.
      expect(reloadedFirst.status).toBe('passed');
      expect(reloadedSecond.status).toBe('passed');
    },
    T,
  );

  it(
    'skips the scan, with a reason and no results, when a step fails',
    async () => {
      const journey = await saveJourney([
        { type: 'navigate', path: '/a11y' },
        { type: 'assert-text', selector: STATUS, expectedText: 'Never shown' },
      ]);
      const run = await runAndWait(
        manager({ limits: { ...FAST, actionMs: 600 } }),
        journey.id,
        true,
      );
      expect(run.status).toBe('failed');
      expect(run.accessibility?.status).toBe('skipped');
      expect(run.accessibility?.reason).toMatch(/Step 2 failed/);
      expect(run.accessibility?.results).toBeUndefined();
      expect(run.accessibility?.startedAt).toBeUndefined();
    },
    T,
  );

  it(
    'skips the scan when the run could not be completed (unreachable base page)',
    async () => {
      const project = await store.createProject({
        name: 'Gone',
        baseUrl: 'http://127.0.0.1:1',
      });
      const journey = await store.createJourney({
        projectId: project.id,
        name: 'Gone',
        viewport: 'desktop',
        steps: [{ type: 'navigate', path: '/' }],
      });
      const runner = new RunManager({
        store,
        approvedOrigins: ['http://127.0.0.1:1'],
        limits: FAST,
        launchBrowser: trackingLauncher,
      });
      const run = await runAndWait(runner, journey.id, true);
      expect(run.status).toBe('error');
      expect(run.accessibility?.status).toBe('skipped');
      expect(run.accessibility?.results).toBeUndefined();
    },
    T,
  );

  it(
    'skips, rather than starting, when too little time is available',
    async () => {
      const journey = await saveJourney();
      const run = await runAndWait(
        manager({ limits: { ...FAST, accessibilityMs: 500 } }),
        journey.id,
        true,
      );
      expect(run.status).toBe('passed');
      expect(run.accessibility?.status).toBe('skipped');
      expect(run.accessibility?.reason).toMatch(/Too little time/);
      expect(run.accessibility?.results).toBeUndefined();
    },
    T,
  );
});

describe('scanner failures never become "no violations"', () => {
  it(
    'stops a hanging scan at its budget, closes the browser, keeps step results, and the next run works',
    async () => {
      const journey = await saveJourney();
      const runner = manager({
        limits: { ...FAST, accessibilityMs: 1_200 },
        // A scanner that never answers: the page's evaluation really is stuck until it is closed.
        axeSource:
          'window.axe = { run: function () { return new Promise(function () {}); } };',
      });
      const began = Date.now();
      const run = await runAndWait(runner, journey.id, true);
      const elapsed = Date.now() - began;

      expect(run.accessibility?.status).toBe('timeout');
      expect(run.accessibility?.results).toBeUndefined();
      expect(run.accessibility?.reason).toMatch(/not a result/);
      // The functional outcome is untouched.
      expect(run.status).toBe('passed');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'passed', 'passed']);
      // The browser really was closed, and the run did not wait for the hung evaluation.
      expect(launched).toHaveLength(1);
      expect(launched[0]?.isConnected()).toBe(false);
      expect(elapsed).toBeLessThan(20_000);
      // The slot was released: a plain run (no scan) now starts and passes.
      expect(runner.info().activeRunId).toBeNull();
      const next = await runAndWait(runner, journey.id);
      expect(next.status).toBe('passed');
      expect(next.accessibility).toBeUndefined();
      expect(launched).toHaveLength(2);
      expect(launched[1]?.isConnected()).toBe(false);
    },
    T,
  );

  it(
    'records a scanner exception as an error with no results, and a later scan still works',
    async () => {
      const journey = await saveJourney();
      const failing = manager({
        axeSource:
          'window.axe = { run: function () { return Promise.reject(new Error("engine exploded")); } };',
      });
      const run = await runAndWait(failing, journey.id, true);
      expect(run.status).toBe('passed');
      expect(run.steps.every((s) => s.status === 'passed')).toBe(true);
      expect(run.accessibility?.status).toBe('error');
      expect(run.accessibility?.reason).toContain('engine exploded');
      expect(run.accessibility?.results).toBeUndefined();
      expect(summariseRun(run).accessibility?.counts).toBeUndefined();
      expect(launched[0]?.isConnected()).toBe(false);

      // A new run with the real engine succeeds.
      const real = manager();
      const next = await runAndWait(real, journey.id, true);
      expect(next.accessibility?.status).toBe('completed');
    },
    T,
  );

  it(
    'treats an unreadable engine answer as an error, not an empty result',
    async () => {
      const journey = await saveJourney();
      const runner = manager({
        axeSource:
          'window.axe = { run: function () { return Promise.resolve({ nope: 1 }); } };',
      });
      const run = await runAndWait(runner, journey.id, true);
      expect(run.accessibility?.status).toBe('error');
      expect(run.accessibility?.results).toBeUndefined();
    },
    T,
  );
});

describe('persistence and recovery', () => {
  const syntheticRun = (
    scanStatus: 'pending' | 'running',
    id: string,
  ): Promise<TestRun> => {
    // A run that was in progress when the application stopped. Synthetic: no browser involved.
    const base = {
      id,
      projectId: 'p',
      journeyId: 'j',
      project: {
        id: 'p',
        name: 'P',
        baseUrl: demoOrigin,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      journey: {
        id: 'j',
        projectId: 'p',
        name: 'J',
        viewport: 'desktop' as const,
        steps: [{ id: 's1', type: 'navigate' as const, path: '/' }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      viewport: 'desktop' as const,
      viewportSize: { width: 1280, height: 800 },
      status: 'running' as const,
      startedAt: new Date().toISOString(),
      steps: [
        {
          stepId: 's1',
          position: 1,
          step: { id: 's1', type: 'navigate' as const, path: '/' },
          status: 'passed' as const,
        },
      ],
      notes: [],
    };
    const scan = newScanRecord({
      id: `scan-${id}`,
      runId: id,
      viewport: { name: 'desktop', width: 1280, height: 800 },
      timeBudgetMs: 10_000,
    });
    scan.status = scanStatus;
    if (scanStatus === 'running') scan.startedAt = new Date().toISOString();
    return store.createRun({ ...base, accessibility: scan });
  };

  it('recovers an unfinished scan as interrupted on the next startup, never as results', async () => {
    await syntheticRun('running', 'run-a');
    await syntheticRun('pending', 'run-b');
    const restarted = new JsonStore({ filePath: file });
    expect(await restarted.interruptUnfinishedRuns()).toBe(2);
    const a = (await restarted.getRun('run-a')).accessibility;
    const b = (await restarted.getRun('run-b')).accessibility;
    expect(a?.status).toBe('interrupted');
    expect(a?.reason).toMatch(/in progress/);
    expect(b?.status).toBe('interrupted');
    expect(b?.reason).toMatch(/before the scan started/);
    expect(a?.results).toBeUndefined();
    expect((await restarted.getRun('run-a')).status).toBe('interrupted');
  });

  it('keeps older runs without accessibility data readable', async () => {
    // A file written before Day 7: a finished run with no `accessibility` key at all.
    const journey = await saveJourney();
    const run = await runAndWait(manager(), journey.id);
    const reopened = new JsonStore({ filePath: file });
    const loaded = await reopened.getRun(run.id);
    expect('accessibility' in loaded).toBe(false);
    expect(summariseRun(loaded).accessibility).toBeUndefined();
  });

  it(
    'refuses a data file whose completed scan has no results, or whose failed scan has some',
    async () => {
      const journey = await saveJourney();
      const run = await runAndWait(manager(), journey.id, true);
      const data = JSON.parse(await readFile(file, 'utf8'));
      const stored = data.runs[0];
      stored.accessibility.status = 'completed';
      delete stored.accessibility.results;
      await writeFile(file, JSON.stringify(data));
      await expect(
        new JsonStore({ filePath: file }).getRun(run.id),
      ).rejects.toBeInstanceOf(StoreCorruptError);
      stored.accessibility.status = 'error';
      stored.accessibility.results = {
        violations: [],
        needsReview: [],
        passes: [],
        inapplicable: [],
        counts: {},
      };
      await writeFile(file, JSON.stringify(data));
      await expect(
        new JsonStore({ filePath: file }).getRun(run.id),
      ).rejects.toBeInstanceOf(StoreCorruptError);
    },
    T,
  );
});

describe('API option validation', () => {
  it(
    'accepts only a real boolean and starts the scan only when asked',
    async () => {
      const journey = await saveJourney();
      const runner = manager();
      const server = createApiServer(store, runner);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const post = (body: unknown) =>
        fetch(`${base}/api/runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      try {
        const bad = await post({ journeyId: journey.id, accessibility: 'yes' });
        expect(bad.status).toBe(400);
        const badBody = (await bad.json()) as {
          error: { fields: Record<string, string> };
        };
        expect(badBody.error.fields.accessibility).toBeTruthy();
        expect((await store.listRuns()).length).toBe(0);

        const on = await post({ journeyId: journey.id, accessibility: true });
        expect(on.status).toBe(202);
        const started = (await on.json()) as TestRun;
        // The configuration is saved with the run the moment it starts.
        expect(started.accessibility?.status).toBe('pending');
        expect(started.accessibility?.profile.tags).toEqual([
          ...ACCESSIBILITY_PROFILE.tags,
        ]);
        await runner.idle();

        const off = await post({ journeyId: journey.id, accessibility: false });
        expect(off.status).toBe(202);
        const offRun = (await off.json()) as TestRun;
        expect(offRun.accessibility).toBeUndefined();
        await runner.idle();
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    },
    T,
  );
});

describe('engine integration facts', () => {
  it('uses the locally installed axe-core and every requested tag is supported', () => {
    const require = createRequire(import.meta.url);
    const installed = (require('axe-core/package.json') as { version: string }).version;
    expect(loadAxe().version).toBe(installed);
    for (const tag of ACCESSIBILITY_PROFILE.tags) {
      expect(loadAxe().getRules([tag]).length).toBeGreaterThan(0);
    }
  });
});

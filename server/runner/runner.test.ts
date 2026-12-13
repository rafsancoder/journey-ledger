// @vitest-environment node
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Browser } from 'playwright';
import { chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { JourneyInput, StepInput } from '../../shared/types.ts';
import { createDemoServer } from '../demo/demoServer.ts';
import { JsonStore } from '../store.ts';
import type { RunnerLimits } from './config.ts';
import { DEFAULT_LIMITS } from './config.ts';
import { RunManager, RunnerBusyError, RunRejectedError } from './runManager.ts';

/**
 * Integration tests: REAL Chromium against the REAL demo site, both on loopback with random
 * ports. Nothing in the runner is mocked except where a test deliberately replaces the
 * browser launcher to simulate a launch failure.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 2_000,
  navigationMs: 5_000,
  runMs: 30_000,
};

let demoOrigin = '';
let otherOrigin = '';
let otherHits = 0;
let demo: ReturnType<typeof createDemoServer>;
let other: http.Server;

beforeAll(async () => {
  other = http.createServer((_req, res) => {
    otherHits += 1;
    res.end('other site');
  });
  await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
  otherOrigin = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;

  demo = createDemoServer({ redirectTarget: `${otherOrigin}/` });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await demo.close();
  await new Promise<void>((resolve) => other.close(() => resolve()));
});

let dir: string;
let file: string;
let store: JsonStore;
let launched: Browser[] = [];

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-run-'));
  file = path.join(dir, 'journeyledger.json');
  store = new JsonStore({ filePath: file });
  otherHits = 0;
  launched = [];
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Tracks every browser so a test can prove it was really closed. */
const trackingLauncher = async (timeout: number) => {
  const browser = await chromium.launch({ headless: true, timeout });
  launched.push(browser);
  return browser;
};

function manager(limits: RunnerLimits = FAST, approved: string[] = [demoOrigin]) {
  return new RunManager({
    store,
    approvedOrigins: approved,
    limits,
    launchBrowser: trackingLauncher,
  });
}

const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';

async function saveJourney(
  steps: StepInput[],
  options: { baseUrl?: string; viewport?: 'desktop' | 'mobile'; name?: string } = {},
) {
  const project = await store.createProject({
    name: 'Demo',
    baseUrl: options.baseUrl ?? demoOrigin,
  });
  const input: JourneyInput = {
    projectId: project.id,
    name: options.name ?? 'Journey',
    viewport: options.viewport ?? 'desktop',
    steps,
  };
  return store.createJourney(input);
}

const passingSteps: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];

const T = 60_000;

describe('journey runner (real Chromium, local demo site)', () => {
  it(
    'passes Navigate → Click → Assert text, waiting for the delayed message',
    async () => {
      const journey = await saveJourney(passingSteps);
      const runner = manager();

      const started = await runner.start(journey.id);
      expect(started.status).toBe('running'); // returned promptly, before the browser finished
      expect(started.steps.map((s) => s.status)).toEqual([
        'pending',
        'pending',
        'pending',
      ]);
      await runner.idle();

      const run = await store.getRun(started.id);
      expect(run.status).toBe('passed');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'passed', 'passed']);
      expect(run.steps.every((s) => typeof s.durationMs === 'number')).toBe(true);
      // The assertion had to wait: the status only changes ~600 ms after the click.
      expect(run.steps[2]?.durationMs).toBeGreaterThan(200);
      expect(run.error).toBeUndefined();
      expect(run.finishedAt).toBeDefined();
      expect(run.viewportSize).toEqual({ width: 1280, height: 800 });
      expect(launched.every((b) => !b.isConnected())).toBe(true);
    },
    T,
  );

  it(
    'fails a wrong assertion with a clear reason and marks later steps skipped',
    async () => {
      const journey = await saveJourney(
        [
          ...passingSteps.slice(0, 2),
          {
            type: 'assert-text',
            selector: STATUS,
            expectedText: 'Task finished successfully',
          },
          { type: 'click', selector: BUTTON },
        ],
        { viewport: 'mobile' },
      );
      const runner = manager();
      const started = await runner.start(journey.id);
      await runner.idle();

      const run = await store.getRun(started.id);
      expect(run.status).toBe('failed');
      expect(run.steps.map((s) => s.status)).toEqual([
        'passed',
        'passed',
        'failed',
        'skipped',
      ]);
      expect(run.steps[2]?.message).toContain('Task finished successfully');
      expect(run.steps[2]?.message).toContain('Task complete'); // what it actually saw
      expect(run.steps[3]?.message).toContain('step 3 failed');
      expect(run.steps[3]?.durationMs).toBeUndefined(); // never executed
      expect(run.error).toBeUndefined(); // a failed step is not a run-level error
      expect(run.viewportSize).toEqual({ width: 390, height: 844 });
    },
    T,
  );

  it(
    'compares text literally: case-sensitive, and no regular expressions',
    async () => {
      const lower = await saveJourney([
        passingSteps[0]!,
        passingSteps[1]!,
        { type: 'assert-text', selector: STATUS, expectedText: 'task complete' },
      ]);
      const regex = await saveJourney([
        passingSteps[0]!,
        passingSteps[1]!,
        { type: 'assert-text', selector: STATUS, expectedText: 'Task.*' },
      ]);
      const runner = manager();
      for (const journey of [lower, regex]) {
        const started = await runner.start(journey.id);
        await runner.idle();
        expect((await store.getRun(started.id)).status).toBe('failed');
      }
    },
    T,
  );

  it(
    'rejects a second start while one run is active, then accepts one afterwards',
    async () => {
      const journey = await saveJourney(passingSteps);
      const runner = manager();

      // Two requests at the same moment: exactly one may win the slot.
      const results = await Promise.allSettled([
        runner.start(journey.id),
        runner.start(journey.id),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r) => r.status === 'rejected');
      expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(RunnerBusyError);
      expect(runner.info().activeRunId).not.toBeNull();

      await runner.idle();
      expect(runner.info().activeRunId).toBeNull();
      expect(await store.listRuns()).toHaveLength(1); // the rejected start saved nothing

      const next = await runner.start(journey.id);
      await runner.idle();
      expect((await store.getRun(next.id)).status).toBe('passed');
    },
    T,
  );

  it(
    'stops the browser when the run time limit passes, and the next run still works',
    async () => {
      const slow = await saveJourney([{ type: 'navigate', path: '/hang' }], {
        name: 'Hang',
      });
      const good = await saveJourney(passingSteps, { name: 'Good' });
      const runner = manager({ ...FAST, runMs: 6_000, navigationMs: 30_000 });

      const started = await runner.start(slow.id);
      const before = Date.now();
      await runner.idle();
      const elapsed = Date.now() - before;

      const run = await store.getRun(started.id);
      expect(run.status).toBe('error');
      expect(run.error?.code).toBe('run_timeout');
      expect(run.steps[0]?.status).toBe('failed');
      expect(elapsed).toBeLessThan(15_000); // it did not wait for the 30 s navigation limit
      expect(launched).toHaveLength(1);
      expect(launched[0]?.isConnected()).toBe(false); // the browser was really closed

      const next = await runner.start(good.id);
      await runner.idle();
      expect((await store.getRun(next.id)).status).toBe('passed');
    },
    T,
  );

  it(
    'fails clearly, and never contacts the other port, when the page redirects off-origin',
    async () => {
      const journey = await saveJourney([{ type: 'navigate', path: '/redirect-away' }]);
      const runner = manager();
      const started = await runner.start(journey.id);
      await runner.idle();

      const run = await store.getRun(started.id);
      expect(run.status).toBe('failed');
      expect(run.steps[0]?.status).toBe('failed');
      expect(run.steps[0]?.message).toContain(otherOrigin);
      expect(run.steps[0]?.message).toContain('not an approved target');
      expect(run.notes.join(' ')).toContain(otherOrigin);
      expect(otherHits).toBe(0); // the request was aborted before it left the browser
      expect(launched.every((b) => !b.isConnected())).toBe(true);
    },
    T,
  );

  it(
    'reports an unsuccessful HTTP response as a step failure',
    async () => {
      const journey = await saveJourney([{ type: 'navigate', path: '/server-error' }]);
      const runner = manager();
      const started = await runner.start(journey.id);
      await runner.idle();
      const run = await store.getRun(started.id);
      expect(run.status).toBe('failed');
      expect(run.steps[0]?.message).toContain('HTTP 500');
    },
    T,
  );

  it(
    'reports a missing element as a step failure, not a crash',
    async () => {
      const journey = await saveJourney([
        passingSteps[0]!,
        { type: 'click', selector: '[data-testid="nope"]' },
      ]);
      const runner = manager();
      const started = await runner.start(journey.id);
      await runner.idle();
      const run = await store.getRun(started.id);
      expect(run.status).toBe('failed');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'failed']);
      expect(run.steps[1]?.message).toContain('[data-testid="nope"]');
    },
    T,
  );

  it(
    'attributes an unreachable base URL to the run setup, not to the first step',
    async () => {
      // An approved origin where nothing is listening.
      const dead = http.createServer();
      await new Promise<void>((resolve) => dead.listen(0, '127.0.0.1', resolve));
      const deadOrigin = `http://127.0.0.1:${(dead.address() as AddressInfo).port}`;
      await new Promise<void>((resolve) => dead.close(() => resolve()));

      const journey = await saveJourney(passingSteps, { baseUrl: deadOrigin });
      const runner = manager(FAST, [demoOrigin, deadOrigin]);
      const started = await runner.start(journey.id);
      await runner.idle();

      const run = await store.getRun(started.id);
      expect(run.status).toBe('error');
      expect(run.error?.code).toBe('setup_failed');
      expect(run.steps.every((s) => s.status === 'skipped')).toBe(true);
      expect(run.steps.some((s) => s.status === 'failed')).toBe(false);
    },
    T,
  );

  it(
    'records a browser launch failure on the run and frees the slot',
    async () => {
      const journey = await saveJourney(passingSteps);
      const failing = new RunManager({
        store,
        approvedOrigins: [demoOrigin],
        limits: FAST,
        launchBrowser: () => Promise.reject(new Error("Executable doesn't exist at X")),
      });
      const started = await failing.start(journey.id);
      await failing.idle();
      const run = await store.getRun(started.id);
      expect(run.status).toBe('error');
      expect(run.error?.code).toBe('browser_launch_failed');
      expect(run.error?.message).toContain('npx playwright install chromium');
      expect(run.steps.every((s) => s.status === 'skipped')).toBe(true);
      expect(failing.info().activeRunId).toBeNull();
    },
    T,
  );

  it(
    'refuses unapproved targets, long journeys and unknown journeys without saving a run',
    async () => {
      const elsewhere = await saveJourney(passingSteps, {
        baseUrl: 'http://localhost:1234',
      });
      const runner = manager();
      await expect(runner.start(elsewhere.id)).rejects.toMatchObject({
        code: 'unsupported_target',
      });
      await expect(runner.start(elsewhere.id)).rejects.toBeInstanceOf(RunRejectedError);

      const long = await saveJourney(passingSteps);
      await expect(
        manager({ ...FAST, maxSteps: 2 }).start(long.id),
      ).rejects.toMatchObject({
        code: 'too_many_steps',
      });
      await expect(runner.start('missing')).rejects.toMatchObject({
        name: 'NotFoundError',
      });

      expect(await store.listRuns()).toEqual([]);
      expect(runner.info().activeRunId).toBeNull(); // every rejection released the slot
    },
    T,
  );

  it(
    'keeps a snapshot, and results survive a restart',
    async () => {
      const journey = await saveJourney(passingSteps, { name: 'Original name' });
      const runner = manager();
      const started = await runner.start(journey.id);
      await runner.idle();

      // Edit the journey afterwards: history must not change.
      await store.updateJourney(journey.id, {
        projectId: journey.projectId,
        name: 'Renamed later',
        viewport: 'mobile',
        steps: [{ type: 'navigate', path: '/' }],
      });

      const restarted = new JsonStore({ filePath: file }); // a new process would do the same
      const run = await restarted.getRun(started.id);
      expect(run.status).toBe('passed');
      expect(run.journey.name).toBe('Original name');
      expect(run.journey.steps).toHaveLength(3);
      expect(run.viewport).toBe('desktop');
      expect((await restarted.getJourney(journey.id)).name).toBe('Renamed later');
    },
    T,
  );

  it(
    'recovers a run that was left running by a stopped process',
    async () => {
      const journey = await saveJourney(passingSteps);
      const first = manager();
      const started = await first.start(journey.id);
      await first.idle();

      // Pretend the process died mid-run: rewrite the record as still running.
      await store.createRun({
        ...(await store.getRun(started.id)),
        id: 'orphan',
        status: 'running',
        steps: (await store.getRun(started.id)).steps.map((s, i) => ({
          ...s,
          status: i === 0 ? ('passed' as const) : ('pending' as const),
        })),
      });

      const second = manager();
      expect(await second.reconcile()).toBe(1);
      const run = await store.getRun('orphan');
      expect(run.status).toBe('interrupted');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'skipped', 'skipped']);
    },
    T,
  );
});

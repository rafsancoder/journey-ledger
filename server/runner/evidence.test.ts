// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, stat, unlink } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Browser } from 'playwright';
import { chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { JourneyInput, StepInput, TestRun } from '../../shared/types.ts';
import { summariseEvidence, summariseRun } from '../../shared/types.ts';
import { createApiServer } from '../app.ts';
import { ArtifactIdError, ArtifactStore, readPngSize } from '../artifacts.ts';
import { createDemoServer } from '../demo/demoServer.ts';
import { JsonStore, StoreCorruptError } from '../store.ts';
import type { RunnerLimits } from './config.ts';
import { DEFAULT_LIMITS } from './config.ts';
import { RunManager } from './runManager.ts';

/**
 * Day 5: screenshot evidence. REAL Chromium against the REAL demo site; temporary data folder
 * per test, so nothing touches the user's data/ directory.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 2_000,
  navigationMs: 5_000,
  runMs: 30_000,
};
const T = 60_000;
const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';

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
let store: JsonStore;
let launched: Browser[] = [];
const servers: http.Server[] = [];

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-evidence-'));
  store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
  launched = [];
});
afterEach(async () => {
  for (const server of servers.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await rm(dir, { recursive: true, force: true });
});

const trackingLauncher = async (timeout: number) => {
  const browser = await chromium.launch({ headless: true, timeout });
  launched.push(browser);
  return browser;
};

function manager(
  options: { limits?: RunnerLimits; artifacts?: ArtifactStore; store?: JsonStore } = {},
) {
  return new RunManager({
    store: options.store ?? store,
    approvedOrigins: [demoOrigin],
    limits: options.limits ?? FAST,
    launchBrowser: trackingLauncher,
    ...(options.artifacts ? { artifacts: options.artifacts } : {}),
  });
}

async function saveJourney(
  steps: StepInput[],
  viewport: 'desktop' | 'mobile' = 'desktop',
  theStore: JsonStore = store,
) {
  const project = await theStore.createProject({ name: 'Demo', baseUrl: demoOrigin });
  const input: JourneyInput = { projectId: project.id, name: 'J', viewport, steps };
  return theStore.createJourney(input);
}

const passingSteps: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];
const failingSteps: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task finished successfully' },
  { type: 'click', selector: BUTTON },
];

async function runToEnd(runner: RunManager, journeyId: string): Promise<TestRun> {
  const started = await runner.start(journeyId);
  await runner.idle();
  return store.getRun(started.id);
}

/** An artifact store whose disk writes always fail (simulates a full or read-only disk). */
class BrokenArtifacts extends ArtifactStore {
  override write(): Promise<void> {
    return Promise.reject(new Error('ENOSPC: no space left on device'));
  }
}

describe('screenshot evidence (real Chromium)', () => {
  it(
    'captures one PNG per successful step, sized to the viewport, linked to its step',
    async () => {
      const runner = manager();
      const run = await runToEnd(runner, (await saveJourney(passingSteps)).id);

      expect(run.status).toBe('passed');
      const shots = run.evidence?.screenshots ?? [];
      expect(shots.map((s) => [s.position, s.kind, s.status])).toEqual([
        [1, 'after-step', 'captured'],
        [2, 'after-step', 'captured'],
        [3, 'after-step', 'captured'],
      ]);
      for (const shot of shots) {
        expect(shot.stepId).toBe(run.steps[shot.position - 1]?.stepId);
        expect(shot.runId).toBe(run.id);
        expect(shot.pageUrl).toBe(`${demoOrigin}/`);
        // The recorded size is read from the file and agrees with the viewport (CSS pixels).
        const bytes = await readFile(runner.artifacts.resolve(run.id, shot.id));
        expect(readPngSize(bytes)).toEqual({ width: 1280, height: 800 });
        expect([shot.width, shot.height]).toEqual([1280, 800]);
        expect(shot.byteSize).toBe(bytes.length);
      }
      // Distinct images: the status text changes between step 1 and step 3.
      const first = await readFile(runner.artifacts.resolve(run.id, shots[0]!.id));
      const last = await readFile(runner.artifacts.resolve(run.id, shots[2]!.id));
      expect(first.equals(last)).toBe(false);

      const env = run.evidence?.environment;
      expect(env?.viewport).toEqual({ name: 'desktop', width: 1280, height: 800 });
      expect(env?.settings).toMatchObject({
        format: 'png',
        scope: 'viewport',
        scale: 'css',
        caret: 'hide',
        animations: 'allow',
      });
      expect(env?.browserName).toBe('chromium');
      expect(env?.browserVersion).toMatch(/^\d+\./);
      expect(env?.playwrightVersion).toMatch(/^\d+\./);
      expect(env?.deviceScaleFactor).toBe(1);
      expect(env?.timezoneId).toBeTruthy();
      expect(env?.targetRevision).toBe('unknown');
      expect(summariseEvidence(run)).toEqual({
        status: 'complete',
        captured: 3,
        expected: 3,
      });
      // No base64 image data in the JSON store.
      expect(await readFile(path.join(dir, 'journeyledger.json'), 'utf8')).not.toContain(
        'iVBORw0KGgo',
      );
      expect(launched.every((b) => !b.isConnected())).toBe(true);
    },
    T,
  );

  it(
    'keeps desktop and mobile evidence in two separate runs with their own sizes',
    async () => {
      const runner = manager();
      const desktop = await runToEnd(runner, (await saveJourney(passingSteps)).id);
      const mobile = await runToEnd(
        runner,
        (await saveJourney(passingSteps, 'mobile')).id,
      );

      expect(desktop.id).not.toBe(mobile.id);
      const mobileShot = mobile.evidence!.screenshots[0]!;
      const bytes = await readFile(runner.artifacts.resolve(mobile.id, mobileShot.id));
      expect(readPngSize(bytes)).toEqual({ width: 390, height: 844 });
      expect(mobile.evidence?.environment.viewport.name).toBe('mobile');
      expect(desktop.evidence?.environment.viewport.name).toBe('desktop');
      expect(
        new Set(
          [...desktop.evidence!.screenshots, ...mobile.evidence!.screenshots].map(
            (s) => s.id,
          ),
        ).size,
      ).toBe(6);
      expect(await readdir(path.join(dir, 'artifacts'))).toHaveLength(2);
    },
    T,
  );

  it(
    'takes a failure screenshot of the failed step and none for skipped steps',
    async () => {
      const runner = manager();
      const run = await runToEnd(runner, (await saveJourney(failingSteps)).id);

      expect(run.status).toBe('failed');
      expect(run.steps.map((s) => s.status)).toEqual([
        'passed',
        'passed',
        'failed',
        'skipped',
      ]);
      const shots = run.evidence!.screenshots;
      expect(shots.map((s) => [s.position, s.kind, s.status])).toEqual([
        [1, 'after-step', 'captured'],
        [2, 'after-step', 'captured'],
        [3, 'failure', 'captured'],
      ]);
      // Exactly one image for the failing step (no duplicate), none for the skipped step 4.
      expect(shots.filter((s) => s.position === 3)).toHaveLength(1);
      expect(shots.some((s) => s.position === 4)).toBe(false);
      // The failure image is of the page as it was: it took the full 2 s wait first, then it
      // was captured at once without repeating the click.
      expect(run.steps[2]?.message).toContain('Task finished successfully');
      expect(summariseEvidence(run).status).toBe('complete');
    },
    T,
  );

  it(
    'keeps a passed step passed when its screenshot cannot be saved, and says evidence is incomplete',
    async () => {
      const runner = manager({
        artifacts: new BrokenArtifacts(path.join(dir, 'artifacts')),
      });
      const run = await runToEnd(runner, (await saveJourney(passingSteps)).id);

      expect(run.status).toBe('passed');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'passed', 'passed']);
      const shots = run.evidence!.screenshots;
      expect(shots).toHaveLength(3);
      expect(shots.every((s) => s.status === 'failed')).toBe(true);
      expect(shots[0]?.reason).toContain('no space left');
      expect(shots.every((s) => s.width === undefined)).toBe(true);
      expect(summariseEvidence(run)).toEqual({
        status: 'incomplete',
        captured: 0,
        expected: 3,
      });
      expect(summariseRun(run).status).toBe('passed'); // result and evidence stay separate
      expect(summariseRun(run).evidence.status).toBe('incomplete');
    },
    T,
  );

  it(
    'keeps the original assertion error when the failure screenshot also fails',
    async () => {
      const runner = manager({
        artifacts: new BrokenArtifacts(path.join(dir, 'artifacts')),
      });
      const run = await runToEnd(runner, (await saveJourney(failingSteps)).id);

      expect(run.status).toBe('failed');
      expect(run.error).toBeUndefined();
      expect(run.steps[2]?.status).toBe('failed');
      expect(run.steps[2]?.message).toContain(
        'Expected [data-testid="status"] to contain "Task finished successfully"',
      );
      expect(run.steps[2]?.message).not.toContain('ENOSPC');
      const failure = run.evidence!.screenshots.find((s) => s.kind === 'failure');
      expect(failure?.status).toBe('failed');
      expect(failure?.reason).toContain('Screenshot failed');
    },
    T,
  );

  it(
    'a run time limit still closes the browser, takes no late screenshot, and the next run works',
    async () => {
      const runner = manager({ limits: { ...FAST, navigationMs: 30_000, runMs: 2_500 } });
      const hanging = await saveJourney([
        { type: 'navigate', path: '/' },
        { type: 'navigate', path: '/hang' },
      ]);
      const started = Date.now();
      const run = await runToEnd(runner, hanging.id);

      expect(Date.now() - started).toBeLessThan(15_000);
      expect(run.status).toBe('error');
      expect(run.error?.code).toBe('run_timeout');
      expect(run.steps.map((s) => s.status)).toEqual(['passed', 'failed']);
      // Step 1 has its picture; the step that was cut off does not get one.
      expect(run.evidence!.screenshots.map((s) => s.position)).toEqual([1]);
      expect(summariseEvidence(run).status).toBe('incomplete');
      expect(launched[0]?.isConnected()).toBe(false);

      const next = await runToEnd(
        manager({ limits: FAST }),
        (await saveJourney(passingSteps)).id,
      );
      expect(next.status).toBe('passed');
      expect(next.evidence!.screenshots).toHaveLength(3);
    },
    T,
  );
});

describe('artifact retrieval API', () => {
  async function serve(runner: RunManager, theStore: JsonStore = store) {
    const server = createApiServer(theStore, runner);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  it(
    'serves a screenshot by id, as a download on request, and survives an app restart',
    async () => {
      const runner = manager();
      const run = await runToEnd(runner, (await saveJourney(passingSteps)).id);
      const shot = run.evidence!.screenshots[1]!;
      const onDisk = await readFile(runner.artifacts.resolve(run.id, shot.id));

      const base = await serve(runner);
      const response = await fetch(`${base}/api/artifacts/${shot.id}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('image/png');
      expect(response.headers.get('content-disposition')).toMatch(/^inline; filename="/);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await response.arrayBuffer()).equals(onDisk)).toBe(true);

      const download = await fetch(`${base}/api/artifacts/${shot.id}?download=1`);
      expect(download.headers.get('content-disposition')).toContain(
        `attachment; filename="journeyledger-run-${run.id.slice(0, 8)}-step-2-after-step.png"`,
      );

      // "Restart": a brand-new store, manager and server over the same folder.
      const store2 = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
      const base2 = await serve(manager({ store: store2 }), store2);
      const again = await fetch(`${base2}/api/artifacts/${shot.id}`);
      expect(again.status).toBe(200);
      expect(Buffer.from(await again.arrayBuffer()).equals(onDisk)).toBe(true);
      const reopened = await (await fetch(`${base2}/api/runs/${run.id}`)).json();
      expect(reopened.evidence.screenshots).toHaveLength(3);
    },
    T,
  );

  it(
    'answers unknown ids, traversal attempts and missing files clearly, without paths',
    async () => {
      const runner = manager();
      const run = await runToEnd(runner, (await saveJourney(passingSteps)).id);
      const shot = run.evidence!.screenshots[0]!;
      const base = await serve(runner);

      const unknown = await fetch(`${base}/api/artifacts/does-not-exist`);
      expect(unknown.status).toBe(404);

      for (const attempt of [
        '..',
        '..%2F..%2Fjourneyledger.json',
        '%2e%2e%2fjourneyledger.json',
        '..%5C..%5Cjourneyledger.json',
        `${run.id}%2F${shot.id}`,
        'C%3A%5CWindows%5Cwin.ini',
      ]) {
        const response = await fetch(`${base}/api/artifacts/${attempt}`);
        expect(response.status, attempt).toBe(404);
        expect(response.headers.get('content-type')).toContain('application/json');
      }
      expect(await fetch(`${base}/api/artifacts`).then((r) => r.status)).toBe(404);
      expect(
        await fetch(`${base}/api/artifacts/${shot.id}`, { method: 'POST' }).then(
          (r) => r.status,
        ),
      ).toBe(405);

      // File deleted behind the app's back: a clear 404 that does not leak the folder path.
      await unlink(runner.artifacts.resolve(run.id, shot.id));
      const missing = await fetch(`${base}/api/artifacts/${shot.id}`);
      expect(missing.status).toBe(404);
      const body = await missing.text();
      expect(body).toContain('image_missing');
      expect(body).not.toContain(dir);
      expect(body).not.toContain('artifacts');
    },
    T,
  );

  it(
    'has no image for a capture that failed',
    async () => {
      const runner = manager({
        artifacts: new BrokenArtifacts(path.join(dir, 'artifacts')),
      });
      const run = await runToEnd(runner, (await saveJourney(passingSteps)).id);
      const base = await serve(runner);
      const response = await fetch(
        `${base}/api/artifacts/${run.evidence!.screenshots[0]!.id}`,
      );
      expect(response.status).toBe(404);
    },
    T,
  );
});

describe('artifact store and older data', () => {
  it('rejects unsafe ids and writes atomically', async () => {
    const artifacts = new ArtifactStore(path.join(dir, 'art'));
    for (const bad of ['..', '../x', 'a/b', 'a\\b', 'a.b', '', 'C:', 'x'.repeat(65)]) {
      expect(() => artifacts.resolve(bad, 'ok')).toThrow(ArtifactIdError);
      expect(() => artifacts.resolve('ok', bad)).toThrow(ArtifactIdError);
    }
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
      'base64',
    );
    await artifacts.write('run1', 'shot1', png);
    expect(readPngSize(png)).toEqual({ width: 1, height: 1 });
    expect(await artifacts.sizeOf('run1', 'shot1')).toBe(png.length);
    expect(await readdir(path.join(dir, 'art', 'run1'))).toEqual(['shot1.png']); // no .tmp left
    expect(await artifacts.sizeOf('run1', 'nope')).toBeNull();
    expect(() => readPngSize(Buffer.from('not a png at all, definitely not'))).toThrow();
  });

  it('removes image folders of runs that are no longer stored', async () => {
    const artifacts = new ArtifactStore(path.join(dir, 'art'));
    const png = Buffer.from('x');
    await artifacts.write('keep-me', 'a', png);
    await artifacts.write('old-run', 'b', png);
    await artifacts.removeRunsExcept(new Set(['keep-me']));
    expect(await readdir(path.join(dir, 'art'))).toEqual(['keep-me']);
  });

  it('loads an older run without evidence and reports it as having none', async () => {
    const journey = await saveJourney(passingSteps);
    const project = await store.getProject(journey.projectId);
    const older: TestRun = {
      id: 'older-run',
      projectId: project.id,
      journeyId: journey.id,
      project,
      journey,
      viewport: 'desktop',
      viewportSize: { width: 1280, height: 800 },
      status: 'passed',
      startedAt: '2026-12-14T10:00:00.000Z',
      finishedAt: '2026-12-14T10:00:02.000Z',
      durationMs: 2000,
      steps: [],
      notes: [],
    };
    await store.createRun(older);
    const reread = await new JsonStore({ filePath: store.filePath }).getRun('older-run');
    expect(reread.evidence).toBeUndefined();
    expect(summariseRun(reread).evidence).toEqual({
      status: 'none',
      captured: 0,
      expected: 0,
    });
    await expect(store.findScreenshot('anything')).rejects.toThrow('not found');
  });

  it('refuses a data file whose evidence is malformed instead of overwriting it', async () => {
    const journey = await saveJourney(passingSteps);
    const project = await store.getProject(journey.projectId);
    await store.createRun({
      id: 'bad',
      projectId: project.id,
      journeyId: journey.id,
      project,
      journey,
      viewport: 'desktop',
      viewportSize: { width: 1280, height: 800 },
      status: 'passed',
      startedAt: '2026-12-14T10:00:00.000Z',
      steps: [],
      notes: [],
      evidence: { screenshots: 'nope' } as never,
    });
    await expect(
      new JsonStore({ filePath: store.filePath }).listRuns(),
    ).rejects.toBeInstanceOf(StoreCorruptError);
    expect((await stat(store.filePath)).size).toBeGreaterThan(0);
  });
});

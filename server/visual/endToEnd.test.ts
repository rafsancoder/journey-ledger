// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Browser } from 'playwright';
import { chromium } from 'playwright';
import pngjs from 'pngjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { StepInput, TestRun } from '../../shared/types.ts';
import type { ComparisonRecord } from '../../shared/visual.ts';
import { createDemoServer, DEFAULT_PAGE_HTML } from '../demo/demoServer.ts';
import { DEFAULT_LIMITS } from '../runner/config.ts';
import type { RunnerLimits } from '../runner/config.ts';
import { RunManager } from '../runner/runManager.ts';
import { COMPARISON_FOLDER, JsonStore } from '../store.ts';
import { VisualManager } from './visualManager.ts';

const { PNG } = pngjs;

/**
 * The Day 6 sequence A to G with REAL Chromium and the REAL demo site: capture, approve v1,
 * match, change the page's look on purpose, detect it, approve v2, compare again, and reopen
 * the old result. Temporary data only.
 *
 * Steps 1 and 3 are compared. Step 2 is a screenshot taken right after a click, while the
 * page's status text is still changing; such an image can legitimately differ between runs,
 * which is exactly the kind of variability the documentation warns about.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 2_000,
  navigationMs: 5_000,
  runMs: 30_000,
};
const T = 120_000;
const steps: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: '[data-testid="start-button"]' },
  {
    type: 'assert-text',
    selector: '[data-testid="status"]',
    expectedText: 'Task complete',
  },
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
let launched: Browser[] = [];
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-e2e-'));
  launched = [];
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const setTheme = async (theme: string) => {
  const response = await fetch(`${demoOrigin}/__fixture/theme`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme }),
  });
  expect(response.status).toBe(200);
};

describe('demo fixture theme', () => {
  it('serves the unchanged page by default and a changed look only on request', async () => {
    await setTheme('default');
    expect(await (await fetch(`${demoOrigin}/`)).text()).toBe(DEFAULT_PAGE_HTML);
    await setTheme('changed');
    const changed = await (await fetch(`${demoOrigin}/`)).text();
    expect(changed).not.toBe(DEFAULT_PAGE_HTML);
    expect(changed).toContain('#d9480f');
    // Same selectors and texts: the functional checks cannot tell the difference.
    for (const token of [
      'data-testid="start-button"',
      'data-testid="status"',
      'Task complete',
      'Idle',
    ]) {
      expect(changed).toContain(token);
    }
    await setTheme('default');
  });

  it('refuses unknown themes, non-JSON requests and other methods', async () => {
    const bad = await fetch(`${demoOrigin}/__fixture/theme`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: 'purple' }),
    });
    expect(bad.status).toBe(400);
    const form = await fetch(`${demoOrigin}/__fixture/theme`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'changed',
    });
    expect(form.status).toBe(405);
    expect((await fetch(`${demoOrigin}/__fixture/theme`)).status).toBe(405);
    expect(await (await fetch(`${demoOrigin}/`)).text()).toBe(DEFAULT_PAGE_HTML);
  });
});

describe('baseline, comparison and replacement with real browser captures', () => {
  it(
    'A to G: approve v1, match, detect a deliberate change, approve v2, compare, reopen v1 result',
    async () => {
      const store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
      const runner = new RunManager({
        store,
        approvedOrigins: [demoOrigin],
        limits: FAST,
        launchBrowser: async (timeout: number) => {
          const browser = await chromium.launch({ headless: true, timeout });
          launched.push(browser);
          return browser;
        },
      });
      const visual = new VisualManager({ store, artifacts: runner.artifacts });
      const project = await store.createProject({ name: 'Demo', baseUrl: demoOrigin });
      const journey = await store.createJourney({
        projectId: project.id,
        name: 'Start task',
        viewport: 'desktop',
        steps,
      });
      const [s1, , s3] = journey.steps;
      const run = async (): Promise<TestRun> => {
        const started = await runner.start(journey.id);
        await runner.idle();
        const finished = await store.getRun(started.id);
        expect(finished.status).toBe('passed');
        return finished;
      };
      const shotOf = (r: TestRun, stepId: string) =>
        r.evidence!.screenshots.find(
          (s) => s.stepId === stepId && s.kind === 'after-step',
        )!;
      const approve = (r: TestRun, stepId: string, expected: string | null) =>
        visual.approveBaseline({
          runId: r.id,
          stepId,
          artifactId: shotOf(r, stepId).id,
          expectedActiveVersionId: expected,
        });
      const compare = async (r: TestRun, stepId: string): Promise<ComparisonRecord> => {
        const [outcome] = await visual.compare({ runId: r.id, stepId });
        if (outcome?.kind !== 'compared') throw new Error('expected a comparison');
        return outcome.comparison;
      };

      await setTheme('default');

      // A. Capture a passing run, review it, approve baseline v1 for steps 1 and 3.
      const runA = await run();
      expect((await visual.runVisual(runA.id)).summary.overall).toBe('unreviewed');
      const v1Step1 = await approve(runA, s1!.id, null);
      const v1Step3 = await approve(runA, s3!.id, null);
      expect([v1Step1.version, v1Step3.version]).toEqual([1, 1]);
      expect(v1Step1.context.browserName).toBe('chromium');

      // B. An unchanged page matches (the real, independent second capture).
      const runB = await run();
      const b1 = await compare(runB, s1!.id);
      const b3 = await compare(runB, s3!.id);
      expect([b1.status, b3.status]).toEqual(['matched', 'matched']);
      expect(b1.differingPixels).toBe(0);
      expect(b1.totalPixels).toBe(1280 * 800);

      // C. Change the page's look on purpose. Selectors and texts are unchanged.
      await setTheme('changed');

      // D. The functional checks still pass; the visual change is detected.
      const runD = await run();
      expect(runD.status).toBe('passed');
      const d1 = await compare(runD, s1!.id);
      const d3 = await compare(runD, s3!.id);
      expect([d1.status, d3.status]).toEqual(['changed', 'changed']);
      expect(d1.differingPixels).toBeGreaterThan(0);
      expect(d1.baseline.version).toBe(1);
      expect((await store.getRun(runD.id)).status).toBe('passed'); // functional result untouched
      const diff = PNG.sync.read(
        await readFile(runner.artifacts.resolve(COMPARISON_FOLDER, d1.diffArtifactId!)),
      );
      expect([diff.width, diff.height]).toEqual([1280, 800]);
      const before = JSON.stringify(
        (await store.snapshot()).comparisons.find((c) => c.id === d1.id),
      );
      const diffBytes = await readFile(
        runner.artifacts.resolve(COMPARISON_FOLDER, d1.diffArtifactId!),
      );

      // E. Approve the intentional change as v2 (replacing v1, which is kept).
      const v2Step1 = await approve(runD, s1!.id, v1Step1.id);
      const v2Step3 = await approve(runD, s3!.id, v1Step3.id);
      expect([v2Step1.version, v2Step3.version]).toEqual([2, 2]);
      expect(v2Step1.replacesVersionId).toBe(v1Step1.id);

      // F. A new run compares against v2 and matches.
      const runF = await run();
      const f1 = await compare(runF, s1!.id);
      const f3 = await compare(runF, s3!.id);
      expect([f1.status, f3.status]).toEqual(['matched', 'matched']);
      expect(f1.baseline).toMatchObject({ versionId: v2Step1.id, version: 2 });

      // G. Reopen the earlier comparison: it still reports v1, unchanged, with the same diff.
      const reopened = await new VisualManager({
        store: new JsonStore({ filePath: store.filePath }),
        artifacts: runner.artifacts,
      }).comparisonDetail(d1.id);
      expect(reopened.baseline.id).toBe(v1Step1.id);
      expect(reopened.comparison.status).toBe('changed');
      expect(JSON.stringify(reopened.comparison)).toBe(before);
      expect(
        (
          await readFile(runner.artifacts.resolve(COMPARISON_FOLDER, d1.diffArtifactId!))
        ).equals(diffBytes),
      ).toBe(true);

      // Restore the fixture to its normal look.
      await setTheme('default');
      for (const browser of launched) expect(browser.isConnected()).toBe(false);
    },
    T,
  );
});

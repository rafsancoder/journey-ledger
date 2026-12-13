// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  CaptureEnvironment,
  ScreenshotRecord,
  StepResult,
  TestJourney,
  TestRun,
} from '../../shared/types.ts';
import { SCREENSHOT_PROFILE, VIEWPORT_SIZES } from '../../shared/types.ts';
import type { ComparisonRecord } from '../../shared/visual.ts';
import { createApiServer } from '../app.ts';
import { ArtifactStore } from '../artifacts.ts';
import { RunManager } from '../runner/runManager.ts';
import { DEFAULT_LIMITS } from '../runner/config.ts';
import {
  COMPARISON_FOLDER,
  ConflictError,
  JsonStore,
  MAX_STORED_RUNS,
} from '../store.ts';
import { makePng } from './fixtures.ts';
import { VisualError, VisualManager } from './visualManager.ts';

/**
 * The approval and comparison workflow on synthetic PNG files and hand-built run records: no
 * browser is involved, which is itself part of the contract (comparing recaptures nothing).
 * The real-browser sequence is covered separately by the end-to-end test.
 */

const W = VIEWPORT_SIZES.mobile.width;
const H = VIEWPORT_SIZES.mobile.height;
const WHITE = makePng(W, H);
/** A 40 × 20 red block: exactly 800 pixels differ from WHITE. */
const BLOCK = makePng(W, H, [255, 255, 255, 255], {
  x: 10,
  y: 10,
  w: 40,
  h: 20,
  color: [255, 0, 0, 255],
});
const BLOCK_PIXELS = 40 * 20;

let dir: string;
let store: JsonStore;
let artifacts: ArtifactStore;
let visual: VisualManager;
let journey: TestJourney;
let projectId: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-visual-'));
  store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
  artifacts = new ArtifactStore(path.join(dir, 'artifacts'));
  visual = new VisualManager({ store, artifacts });
  const project = await store.createProject({
    name: 'Demo site',
    baseUrl: 'http://127.0.0.1:4180',
  });
  projectId = project.id;
  journey = await store.createJourney({
    projectId,
    name: 'Start task',
    viewport: 'mobile',
    steps: [
      { type: 'navigate', path: '/' },
      { type: 'click', selector: '#go' },
      { type: 'assert-text', selector: '#status', expectedText: 'Done' },
    ],
  });
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const environment = (override: Partial<CaptureEnvironment> = {}): CaptureEnvironment => ({
  viewport: { name: 'mobile', ...VIEWPORT_SIZES.mobile },
  deviceScaleFactor: 1,
  settings: { ...SCREENSHOT_PROFILE },
  browserName: 'chromium',
  browserVersion: '160.0.8195.19',
  playwrightVersion: '1.66.0',
  os: 'Windows_NT 10.0.26300 (x64)',
  locale: 'en-US',
  timezoneId: 'UTC',
  colorScheme: 'light',
  targetRevision: 'unknown',
  ...override,
});

interface MakeRunOptions {
  /** Image for each of the journey's three steps. `null` = no file is written for that step. */
  images?: (Buffer | null)[];
  status?: TestRun['status'];
  journeyOverride?: TestJourney;
  env?: CaptureEnvironment | undefined;
  noEvidence?: boolean;
  startedAt?: string;
}

/** Save a finished run with screenshots on disk, the way Day 5 would have left it. */
async function makeRun(options: MakeRunOptions = {}) {
  const j = options.journeyOverride ?? journey;
  const project = await store.getProject(projectId);
  const id = randomUUID();
  const images = options.images ?? [WHITE, WHITE, WHITE];
  const steps: StepResult[] = j.steps.map((step, index) => ({
    stepId: step.id,
    position: index + 1,
    step,
    status: 'passed',
    durationMs: 100,
    message: 'ok',
  }));
  const screenshots: ScreenshotRecord[] = [];
  for (const [index, step] of steps.entries()) {
    const image = images[index];
    const shotId = randomUUID();
    if (image) await artifacts.write(id, shotId, image);
    screenshots.push({
      id: shotId,
      runId: id,
      stepId: step.stepId,
      position: step.position,
      kind: 'after-step',
      status: 'captured',
      capturedAt: '2026-12-14T10:00:01.000Z',
      width: W,
      height: H,
      byteSize: image?.length ?? 0,
      pageUrl: 'http://127.0.0.1:4180/',
    });
  }
  const run: TestRun = {
    id,
    projectId,
    journeyId: j.id,
    project: structuredClone(project),
    journey: structuredClone(j),
    viewport: j.viewport,
    viewportSize: { ...VIEWPORT_SIZES[j.viewport] },
    status: options.status ?? 'passed',
    startedAt: options.startedAt ?? new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: 1000,
    steps,
    notes: [],
    ...(options.noEvidence
      ? {}
      : {
          evidence: {
            environment:
              options.env === undefined && 'env' in options
                ? (undefined as never)
                : (options.env ?? environment()),
            screenshots,
          },
        }),
  };
  await store.createRun(run);
  return {
    run,
    shot: (position: number) => screenshots[position - 1] as ScreenshotRecord,
  };
}

const approve = (
  fixture: Awaited<ReturnType<typeof makeRun>>,
  position: number,
  expected: string | null,
  note?: string,
) =>
  visual.approveBaseline({
    runId: fixture.run.id,
    stepId: fixture.run.steps[position - 1]?.stepId,
    artifactId: fixture.shot(position).id,
    expectedActiveVersionId: expected,
    ...(note ? { note } : {}),
  });

const compareStep = async (
  fixture: Awaited<ReturnType<typeof makeRun>>,
  position: number,
) => {
  const [outcome] = await visual.compare({
    runId: fixture.run.id,
    stepId: fixture.run.steps[position - 1]?.stepId,
  });
  if (!outcome) throw new Error('no outcome');
  return outcome;
};

const asComparison = (
  outcome: Awaited<ReturnType<typeof compareStep>>,
): ComparisonRecord => {
  if (outcome.kind !== 'compared') throw new Error(`not compared: ${outcome.reason}`);
  return outcome.comparison;
};

const rejects = async (promise: Promise<unknown>, status: number, code: string) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(VisualError);
  expect((error as VisualError).status).toBe(status);
  expect((error as VisualError).code).toBe(code);
};

describe('the explicit approval workflow', () => {
  it('has no baseline until someone approves one: unreviewed is not a pass', async () => {
    const first = await makeRun();
    const state = await visual.runVisual(first.run.id);
    expect(state.steps.map((s) => s.state)).toEqual([
      'unreviewed',
      'unreviewed',
      'unreviewed',
    ]);
    expect(state.summary.overall).toBe('unreviewed');
    expect(state.steps.every((s) => s.canApprove && !s.canCompare)).toBe(true);

    const [outcome] = await visual.compare({
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
    });
    expect(outcome).toMatchObject({ kind: 'skipped', state: 'unreviewed' });
    // Nothing was stored, nothing was approved by passing a functional test.
    const data = await store.snapshot();
    expect(data.baselines).toEqual([]);
    expect(data.comparisons).toEqual([]);
  });

  it('approves baseline v1 with its scope, context, source and a private copy of the image', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 2, null, '  first look  ');

    expect(v1.version).toBe(1);
    expect(v1.replacesVersionId).toBeUndefined();
    expect(v1.note).toBe('first look');
    expect(v1.source).toEqual({
      runId: first.run.id,
      stepId: first.run.steps[1]?.stepId,
      artifactId: first.shot(2).id,
    });
    expect(v1.scope).toMatchObject({
      projectId,
      journeyId: journey.id,
      viewport: 'mobile',
    });
    expect(v1.scope.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(v1.context).toMatchObject({ browserName: 'chromium', timezoneId: 'UTC' });
    expect(v1.image).toMatchObject({ width: W, height: H });
    expect(v1.labels).toMatchObject({
      projectName: 'Demo site',
      journeyName: 'Start task',
      stepPosition: 2,
    });
    // The baseline owns its image, separate from the run's screenshot.
    expect(v1.imageArtifactId).not.toBe(first.shot(2).id);
    expect((await artifacts.read('baselines', v1.imageArtifactId)).equals(WHITE)).toBe(
      true,
    );
    // No reviewer identity is invented.
    expect(JSON.stringify(v1)).not.toMatch(/reviewer|approvedBy|user/i);
    const data = await store.snapshot();
    expect(data.activeBaselines[v1.scopeKey]).toBe(v1.id);
  });

  it('rejects ineligible candidates and leaves no baseline or stray file behind', async () => {
    const passed = await makeRun();
    const other = await makeRun();
    const body = (over: Record<string, unknown>) => ({
      runId: passed.run.id,
      stepId: passed.run.steps[0]?.stepId,
      artifactId: passed.shot(1).id,
      expectedActiveVersionId: null,
      ...over,
    });

    // A failure screenshot.
    const failureShot: ScreenshotRecord = {
      ...passed.shot(1),
      id: randomUUID(),
      kind: 'failure',
    };
    await store.updateRun(passed.run.id, () => undefined).catch(() => undefined);
    const data = JSON.parse(await readFile(store.filePath, 'utf8'));
    data.runs
      .find((r: TestRun) => r.id === passed.run.id)
      .evidence.screenshots.push(failureShot);
    await writeFile(store.filePath, JSON.stringify(data));
    await rejects(
      visual.approveBaseline(body({ artifactId: failureShot.id })),
      422,
      'not_eligible',
    );

    // An artifact that belongs to another run, or to another step.
    await rejects(
      visual.approveBaseline(body({ artifactId: other.shot(1).id })),
      422,
      'not_eligible',
    );
    await rejects(
      visual.approveBaseline(body({ artifactId: passed.shot(2).id })),
      422,
      'not_eligible',
    );
    // Unknown run / unknown artifact / unknown step.
    await rejects(
      visual.approveBaseline(body({ runId: 'no-such-run' })),
      404,
      'not_found',
    );
    await rejects(
      visual.approveBaseline(body({ artifactId: randomUUID() })),
      422,
      'not_eligible',
    );
    await rejects(
      visual.approveBaseline(body({ stepId: 'no-such-step' })),
      404,
      'not_found',
    );
    // Malformed input is a validation error with field messages, and a path is not an id.
    const invalid = await visual
      .approveBaseline(
        body({ artifactId: '../../etc/passwd', expectedActiveVersionId: 7 }),
      )
      .catch((e: unknown) => e as VisualError);
    expect(invalid).toBeInstanceOf(VisualError);
    expect((invalid as VisualError).fields).toHaveProperty('artifactId');
    expect((invalid as VisualError).fields).toHaveProperty('expectedActiveVersionId');

    expect((await store.snapshot()).baselines).toEqual([]);
    await expect(readdir(path.join(dir, 'artifacts', 'baselines'))).rejects.toThrow(); // no folder, no files
  });

  it('rejects a run that failed, a step that failed, and runs without usable evidence', async () => {
    const failedRun = await makeRun({ status: 'failed' });
    await rejects(approve(failedRun, 1, null), 422, 'not_eligible');

    const noEvidence = await makeRun({ noEvidence: true });
    await rejects(
      visual.approveBaseline({
        runId: noEvidence.run.id,
        stepId: noEvidence.run.steps[0]?.stepId,
        artifactId: randomUUID(),
        expectedActiveVersionId: null,
      }),
      422,
      'not_eligible',
    );

    const stepFailed = await makeRun();
    const data = JSON.parse(await readFile(store.filePath, 'utf8'));
    data.runs.find((r: TestRun) => r.id === stepFailed.run.id).steps[0].status = 'failed';
    await writeFile(store.filePath, JSON.stringify(data));
    await rejects(approve(stepFailed, 1, null), 422, 'not_eligible');
    expect((await store.snapshot()).baselines).toEqual([]);
  });

  it('rejects missing, corrupt and wrongly sized image files', async () => {
    const missing = await makeRun({ images: [null, WHITE, WHITE] });
    await rejects(approve(missing, 1, null), 422, 'image_missing');

    const corrupt = await makeRun({
      images: [Buffer.from('this is not a png'), WHITE, WHITE],
    });
    await rejects(approve(corrupt, 1, null), 422, 'image_invalid');

    const wrongSize = await makeRun({ images: [makePng(100, 100), WHITE, WHITE] });
    await rejects(approve(wrongSize, 1, null), 422, 'image_invalid');
    expect((await store.snapshot()).baselines).toEqual([]);
  });

  it('refuses when the capture conditions were not recorded, and says why', async () => {
    const run = await makeRun({
      env: environment({ browserVersion: undefined as never, locale: '' }),
    });
    const error = await approve(run, 1, null).catch((e: unknown) => e as VisualError);
    expect((error as VisualError).code).toBe('context_unknown');
    expect((error as VisualError).message).toMatch(
      /browser version.*locale|locale.*browser version/,
    );
    expect((error as VisualError).message).toMatch(
      /could not be established confidently/,
    );
    const state = await visual.runVisual(run.run.id);
    expect(state.steps[0]?.canApprove).toBe(false);
    expect(state.steps[0]?.approveBlockedReason).toMatch(/not fully recorded/);
  });
});

describe('comparison against the approved baseline', () => {
  it('matches an unchanged later capture, and never counts the baseline against itself', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);
    const baselineFileBefore = await readFile(
      artifacts.resolve('baselines', v1.imageArtifactId),
    );

    // The baseline's own source image is not independent validation.
    const self = await compareStep(first, 1);
    expect(self).toMatchObject({ kind: 'skipped', state: 'not-compared' });
    expect((self as { reason: string }).reason).toMatch(/itself/);

    const second = await makeRun();
    const candidateBefore = await readFile(
      artifacts.resolve(second.run.id, second.shot(1).id),
    );
    const comparison = asComparison(await compareStep(second, 1));

    expect(comparison.status).toBe('matched');
    expect(comparison.differingPixels).toBe(0);
    expect(comparison.totalPixels).toBe(W * H);
    expect(comparison.differencePercent).toBe(0);
    expect(comparison.baseline).toMatchObject({
      versionId: v1.id,
      version: 1,
      approvedAt: v1.approvedAt,
    });
    expect(comparison.settings).toMatchObject({
      comparator: 'pixelmatch',
      threshold: 0.1,
      includeAA: false,
      allowedDifferingPixels: 0,
    });
    expect(comparison.settings.comparatorVersion).toMatch(/^\d/);
    expect(comparison.diffArtifactId).toBeDefined();
    expect(comparison.compatibility.compatible).toBe(true);
    // A comparison changes no image and approves nothing.
    expect(
      (await readFile(artifacts.resolve(second.run.id, second.shot(1).id))).equals(
        candidateBefore,
      ),
    ).toBe(true);
    expect(
      (await readFile(artifacts.resolve('baselines', v1.imageArtifactId))).equals(
        baselineFileBefore,
      ),
    ).toBe(true);
    expect((await store.snapshot()).baselines).toHaveLength(1);
    // The functional outcome is untouched.
    expect((await store.getRun(second.run.id)).status).toBe('passed');
  });

  it('detects a changed region while the functional result stays passed', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const second = await makeRun({ images: [BLOCK, WHITE, WHITE] });
    const comparison = asComparison(await compareStep(second, 1));

    expect(comparison.status).toBe('changed');
    expect(comparison.differingPixels).toBe(BLOCK_PIXELS);
    expect(comparison.differencePercent).toBeCloseTo((BLOCK_PIXELS / (W * H)) * 100, 10);
    expect(await store.getRun(second.run.id)).toMatchObject({ status: 'passed' });

    const state = await visual.runVisual(second.run.id);
    expect(state.steps[0]?.state).toBe('changed');
    expect(state.summary.overall).toBe('changed');
    // Coverage: only the compared step changed; the others are unreviewed or not yet compared.
    expect(state.summary.counts.changed).toBe(1);
    expect(state.summary.counts.matched).toBe(0);
  });

  it('never calls a whole run matched while any screenshot is unreviewed or not compared', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const second = await makeRun();
    asComparison(await compareStep(second, 1)); // step 1 matched; steps 2 and 3 have no baseline
    const state = await visual.runVisual(second.run.id);
    expect(state.steps.map((s) => s.state)).toEqual([
      'matched',
      'unreviewed',
      'unreviewed',
    ]);
    expect(state.summary.overall).toBe('unreviewed');
    expect(state.summary.counts.matched).toBe(1);
  });

  it('compares every eligible step of a run in one request', async () => {
    const first = await makeRun();
    for (const position of [1, 2, 3]) await approve(first, position, null);
    const second = await makeRun();
    const results = await visual.compare({ runId: second.run.id });
    expect(
      results.map((r) => (r.kind === 'compared' ? r.comparison.status : r.state)),
    ).toEqual(['matched', 'matched', 'matched']);
    expect((await visual.runVisual(second.run.id)).summary.overall).toBe('matched');
  });

  it('reports incompatible, not matched, when image sizes differ', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const odd = await makeRun({ images: [makePng(W, H + 1), WHITE, WHITE] });
    const comparison = asComparison(await compareStep(odd, 1));
    expect(comparison.status).toBe('incompatible');
    expect(comparison.reason).toMatch(/different sizes/);
    expect(comparison.reason).toMatch(/never resized/);
    expect(comparison.diffArtifactId).toBeUndefined();
    expect(comparison.differingPixels).toBeUndefined();
    expect((await visual.runVisual(odd.run.id)).steps[0]?.state).toBe('incompatible');
  });

  it('reports incompatible when browser, scale or capture profile differ, and when context is missing', async () => {
    const first = await makeRun();
    await approve(first, 1, null);

    const newBrowser = await makeRun({ env: environment({ browserVersion: '161.0.1' }) });
    const major = asComparison(await compareStep(newBrowser, 1));
    expect(major.status).toBe('incompatible');
    expect(major.reason).toMatch(
      /Browser major version differs \(baseline 160, current 161\)/,
    );

    const profile = await makeRun({
      env: environment({
        settings: { ...SCREENSHOT_PROFILE, animations: 'disabled' as never },
      }),
    });
    expect(asComparison(await compareStep(profile, 1)).reason).toMatch(
      /Animation setting differs/,
    );

    const scale = await makeRun({ env: environment({ deviceScaleFactor: 2 }) });
    expect(asComparison(await compareStep(scale, 1)).reason).toMatch(
      /Device scale factor differs/,
    );

    const unknown = await makeRun({
      env: environment({ timezoneId: undefined as never }),
    });
    const noContext = asComparison(await compareStep(unknown, 1));
    expect(noContext.status).toBe('incompatible');
    expect(noContext.reason).toMatch(/could not be established confidently/);
    expect(noContext.reason).toMatch(/time zone/);

    // A minor browser build or OS release difference is allowed, and noted.
    const minor = await makeRun({
      env: environment({
        browserVersion: '160.0.9999.1',
        os: 'Windows_NT 10.0.99999 (x64)',
      }),
    });
    const ok = asComparison(await compareStep(minor, 1));
    expect(ok.status).toBe('matched');
    expect(ok.compatibility.notes.join(' ')).toMatch(/Browser build differs/);
    expect(ok.compatibility.notes.join(' ')).toMatch(/Operating system release differs/);
  });

  it('shows visible errors for missing, corrupt and tampered files', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);

    const gone = await makeRun({ images: [null, WHITE, WHITE] });
    expect(asComparison(await compareStep(gone, 1))).toMatchObject({
      status: 'error',
      reason: 'The current screenshot file is missing.',
    });

    const corrupt = await makeRun({
      images: [Buffer.from('garbage bytes, not an image'), WHITE, WHITE],
    });
    const bad = asComparison(await compareStep(corrupt, 1));
    expect(bad.status).toBe('error');
    expect(bad.reason).toMatch(/not a valid PNG/);

    // The baseline file changed on disk after approval: caught by its recorded hash.
    await writeFile(artifacts.resolve('baselines', v1.imageArtifactId), BLOCK);
    const fine = await makeRun();
    const tampered = asComparison(await compareStep(fine, 1));
    expect(tampered.status).toBe('error');
    expect(tampered.reason).toMatch(/contents changed on disk/);
    expect((await visual.runVisual(fine.run.id)).steps[0]?.state).toBe('error');
    expect((await visual.runVisual(fine.run.id)).summary.overall).toBe('error');

    // And a deleted baseline file.
    await rm(artifacts.resolve('baselines', v1.imageArtifactId));
    const again = asComparison(await compareStep(await makeRun(), 1));
    expect(again).toMatchObject({
      status: 'error',
      reason: 'The baseline image file is missing.',
    });
  });

  it('does not turn a failed difference-image write into a successful comparison', async () => {
    class NoDiffWrites extends ArtifactStore {
      override async write(folder: string, id: string, png: Buffer): Promise<void> {
        if (folder === COMPARISON_FOLDER) throw new Error('EACCES: permission denied');
        return super.write(folder, id, png);
      }
    }
    const brokenArtifacts = new NoDiffWrites(path.join(dir, 'artifacts'));
    const manager = new VisualManager({ store, artifacts: brokenArtifacts });
    const first = await makeRun();
    await manager.approveBaseline({
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
      artifactId: first.shot(1).id,
      expectedActiveVersionId: null,
    });
    const second = await makeRun();
    const [outcome] = await manager.compare({
      runId: second.run.id,
      stepId: second.run.steps[0]?.stepId,
    });
    const comparison = asComparison(outcome as never);
    expect(comparison.status).toBe('error');
    expect(comparison.diffArtifactId).toBeUndefined();
    expect(comparison.reason).toMatch(/difference image could not be saved/);
    const state = await manager.runVisual(second.run.id);
    expect(state.steps[0]?.state).toBe('error');
    expect(state.summary.overall).not.toBe('matched');
    await expect(
      readdir(path.join(dir, 'artifacts', COMPARISON_FOLDER)),
    ).rejects.toThrow();
  });

  it('processes one comparison request at a time', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const second = await makeRun();
    const request = { runId: second.run.id };
    const results = await Promise.allSettled([
      visual.compare(request),
      visual.compare(request),
    ]);
    const refused = results.filter((r) => r.status === 'rejected');
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(((refused[0] as PromiseRejectedResult).reason as VisualError).code).toBe(
      'compare_busy',
    );
  });
});

describe('versions, history and conflicts', () => {
  async function threeVersions() {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);
    const unchanged = await makeRun();
    const c1 = asComparison(await compareStep(unchanged, 1)); // matched against v1
    const changed = await makeRun({ images: [BLOCK, WHITE, WHITE] });
    const c2 = asComparison(await compareStep(changed, 1)); // changed vs v1
    return { first, v1, unchanged, c1, changed, c2 };
  }

  it('replaces a baseline with a new version and keeps v1, its image and old comparisons intact', async () => {
    const { v1, c1, c2, changed } = await threeVersions();
    const before = JSON.stringify((await store.snapshot()).comparisons);
    const v1Image = await readFile(artifacts.resolve('baselines', v1.imageArtifactId));
    const diffBefore = await readFile(
      artifacts.resolve(COMPARISON_FOLDER, c2.diffArtifactId as string),
    );

    const v2 = await approve(changed, 1, v1.id, 'intentional redesign');
    expect(v2.version).toBe(2);
    expect(v2.replacesVersionId).toBe(v1.id);
    expect(v2.scopeKey).toBe(v1.scopeKey);

    const data = await store.snapshot();
    expect(data.activeBaselines[v1.scopeKey]).toBe(v2.id); // the pointer moved ...
    expect(data.baselines.map((b) => b.version)).toEqual([1, 2]); // ... the history did not
    expect(data.baselines[0]).toEqual(v1); // v1 record unchanged
    expect(
      (await readFile(artifacts.resolve('baselines', v1.imageArtifactId))).equals(
        v1Image,
      ),
    ).toBe(true);
    expect(
      (await readFile(artifacts.resolve('baselines', v2.imageArtifactId))).equals(BLOCK),
    ).toBe(true);
    // Earlier comparisons are byte-for-byte what they were, with their diff image.
    expect(JSON.stringify(data.comparisons)).toBe(before);
    expect(
      (
        await readFile(artifacts.resolve(COMPARISON_FOLDER, c2.diffArtifactId as string))
      ).equals(diffBefore),
    ).toBe(true);

    // Reopening the old comparisons shows the baseline version each one used, not the active one.
    const old1 = await visual.comparisonDetail(c1.id);
    const old2 = await visual.comparisonDetail(c2.id);
    expect(old1.baseline.id).toBe(v1.id);
    expect(old2.baseline.id).toBe(v1.id);
    expect(old2.comparison).toEqual(c2);
    expect(old2.comparison.status).toBe('changed');
  });

  it('compares a later capture with v2 as a NEW record and leaves earlier ones alone', async () => {
    const { v1, c1, c2, changed } = await threeVersions();
    const v2 = await approve(changed, 1, v1.id);
    const later = await makeRun({ images: [BLOCK, WHITE, WHITE] });
    const c3 = asComparison(await compareStep(later, 1));

    expect(c3.status).toBe('matched');
    expect(c3.baseline).toMatchObject({ versionId: v2.id, version: 2 });
    expect(c3.id).not.toBe(c1.id);
    const data = await store.snapshot();
    expect(data.comparisons.map((c) => c.id)).toEqual([c1.id, c2.id, c3.id]);
    expect(data.comparisons[0]).toEqual(c1);
    expect(data.comparisons[1]).toEqual(c2);
    // Same screenshot compared again later: another record, not an overwrite.
    const again = asComparison(await compareStep(later, 1));
    expect(again.id).not.toBe(c3.id);
    expect((await store.snapshot()).comparisons).toHaveLength(4);
  });

  it('refuses a stale replacement instead of overwriting another approval', async () => {
    const { v1, changed } = await threeVersions();
    const v2 = await approve(changed, 1, v1.id);
    const stale = await makeRun();
    // Someone still looking at v1 tries to replace it.
    const error = await approve(stale, 1, v1.id).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).activeVersionId).toBe(v2.id);
    // "No baseline" claimed while one is active is also a conflict.
    await expect(approve(stale, 1, null)).rejects.toBeInstanceOf(ConflictError);
    const data = await store.snapshot();
    expect(data.baselines).toHaveLength(2);
    expect(data.activeBaselines[v1.scopeKey]).toBe(v2.id);
    // The rejected requests left no orphan image copies.
    expect(await readdir(path.join(dir, 'artifacts', 'baselines'))).toHaveLength(2);
  });

  it('lets only one of two overlapping first approvals win', async () => {
    const a = await makeRun();
    const b = await makeRun();
    const results = await Promise.allSettled([approve(a, 1, null), approve(b, 1, null)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason).toBeInstanceOf(ConflictError);
    const data = await store.snapshot();
    expect(data.baselines).toHaveLength(1);
    expect(await readdir(path.join(dir, 'artifacts', 'baselines'))).toHaveLength(1);
  });

  it('keeps a run that a comparison used, even when old runs are dropped', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const used = await makeRun();
    const comparison = asComparison(await compareStep(used, 1));
    // Fill the store past its cap with newer runs.
    // (Filler runs are copies without screenshots; only the cap behaviour matters here.)
    for (let i = 0; i < MAX_STORED_RUNS + 5; i += 1) {
      await store.createRun({
        ...structuredClone({ ...first.run, evidence: undefined }),
        id: randomUUID(),
      } as unknown as TestRun);
    }
    const data = await store.snapshot();
    expect(data.runs.some((r) => r.id === used.run.id)).toBe(true);
    expect((await visual.comparisonDetail(comparison.id)).comparison.id).toBe(
      comparison.id,
    );
    expect(await artifacts.sizeOf(used.run.id, used.shot(1).id)).not.toBeNull();
  }, 120_000);
});

describe('matching scope and the execution definition', () => {
  it('requires a fresh review when the executable journey changes, but not for display-only edits', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);

    // Display-only edits (names, description) keep the same scope: still comparable.
    const renamed = await store.updateJourney(journey.id, {
      projectId,
      name: 'Renamed journey',
      description: 'Only words changed',
      viewport: 'mobile',
      steps: journey.steps,
    });
    const renamedRun = await makeRun({ journeyOverride: renamed });
    expect(asComparison(await compareStep(renamedRun, 1)).baseline.versionId).toBe(v1.id);

    // An executable edit (a selector) changes the fingerprint: no baseline applies.
    const edited = await store.updateJourney(journey.id, {
      projectId,
      name: 'Renamed journey',
      viewport: 'mobile',
      steps: journey.steps.map((s) =>
        s.type === 'click' ? { ...s, selector: '#go-now' } : s,
      ),
    });
    const editedRun = await makeRun({ journeyOverride: edited });
    const state = await visual.runVisual(editedRun.run.id);
    // Even step 1 (unchanged) needs review: an earlier step can change what a later one shows.
    expect(state.steps.map((s) => s.state)).toEqual([
      'unreviewed',
      'unreviewed',
      'unreviewed',
    ]);
    expect(state.steps[0]?.reason).toMatch(/executable steps .* changed/);
    const [outcome] = await visual.compare({
      runId: editedRun.run.id,
      stepId: editedRun.run.steps[0]?.stepId,
    });
    expect(outcome).toMatchObject({ kind: 'skipped', state: 'unreviewed' });

    // Approving for the new definition starts a new line of versions (v1 again), and the old
    // baseline stays active for runs of the old definition.
    const fresh = await approve(editedRun, 1, null);
    expect(fresh.version).toBe(1);
    expect(fresh.scopeKey).not.toBe(v1.scopeKey);
    expect((await store.snapshot()).activeBaselines[v1.scopeKey]).toBe(v1.id);
  });

  it('uses the saved run snapshot, not the journey as it is edited now', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const run = await makeRun(); // snapshot of the current definition
    // Edit the journey afterwards: the stored run must still resolve to the old scope.
    await store.updateJourney(journey.id, {
      projectId,
      name: 'Start task',
      viewport: 'mobile',
      steps: journey.steps.slice(0, 2),
    });
    expect(asComparison(await compareStep(run, 1)).status).toBe('matched');
  });

  it('keeps baselines of different viewports and steps apart', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);
    const stepTwo = await approve(first, 2, null);
    expect(stepTwo.scopeKey).not.toBe(v1.scopeKey);
    expect(stepTwo.version).toBe(1);

    const desktopJourney = await store.createJourney({
      projectId,
      name: 'Start task',
      viewport: 'desktop',
      steps: journey.steps.map((s) => {
        const copy: Record<string, unknown> = { ...s };
        delete copy.id;
        return copy as never;
      }),
    });
    const desktopImage = makePng(1280, 800);
    const desktopRun = await (async () => {
      const made = await makeRun({
        journeyOverride: desktopJourney,
        images: [desktopImage, desktopImage, desktopImage],
      });
      return made;
    })();
    // The mobile baseline is never offered to a desktop run.
    expect((await visual.runVisual(desktopRun.run.id)).steps[0]?.state).toBe(
      'unreviewed',
    );
  });

  it('records the target revision as unknown and never uses it for matching', async () => {
    const first = await makeRun();
    const v1 = await approve(first, 1, null);
    expect(JSON.stringify(v1.scope)).not.toMatch(/revision/i);
    const second = await makeRun({
      env: environment({ journeyLedgerRevision: 'abc1234' }),
    });
    expect(asComparison(await compareStep(second, 1)).status).toBe('matched');
  });
});

describe('persistence and the HTTP surface', () => {
  const servers: http.Server[] = [];
  afterEach(async () => {
    for (const s of servers.splice(0)) await new Promise<void>((r) => s.close(() => r()));
  });

  async function serve(theStore: JsonStore, theArtifacts: ArtifactStore) {
    const runner = new RunManager({
      store: theStore,
      approvedOrigins: [],
      limits: DEFAULT_LIMITS,
      artifacts: theArtifacts,
    });
    const server = createApiServer(
      theStore,
      runner,
      new VisualManager({ store: theStore, artifacts: theArtifacts }),
    );
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  const post = (base: string, route: string, body: unknown) =>
    fetch(`${base}${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('does everything over HTTP, serves baseline and difference images, and survives a restart', async () => {
    const first = await makeRun();
    const base = await serve(store, artifacts);

    const approved = await post(base, '/api/baselines', {
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
      artifactId: first.shot(1).id,
      expectedActiveVersionId: null,
      note: 'via http',
      // Extra fields such as a path are simply ignored; there is no way to name a file.
      path: 'C:/Windows/win.ini',
    });
    expect(approved.status).toBe(201);
    const v1 = await approved.json();
    expect(v1.version).toBe(1);

    const second = await makeRun({ images: [BLOCK, WHITE, WHITE] });
    const compared = await post(base, '/api/comparisons', {
      runId: second.run.id,
      stepId: second.run.steps[0]?.stepId,
    });
    expect(compared.status).toBe(201);
    const { results } = await compared.json();
    const comparison = results[0].comparison as ComparisonRecord;
    expect(comparison.status).toBe('changed');

    // Images: the baseline's copy and the difference image, by id.
    const baseImage = await fetch(`${base}/api/artifacts/${v1.imageArtifactId}`);
    expect(baseImage.status).toBe(200);
    expect(baseImage.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await baseImage.arrayBuffer()).equals(WHITE)).toBe(true);
    const diffImage = await fetch(
      `${base}/api/artifacts/${comparison.diffArtifactId}?download=1`,
    );
    expect(diffImage.status).toBe(200);
    expect(diffImage.headers.get('content-disposition')).toMatch(
      /^attachment; filename="journeyledger-difference-/,
    );

    // "Restart": brand-new store, managers and server on the same files.
    const store2 = new JsonStore({ filePath: store.filePath });
    const artifacts2 = new ArtifactStore(path.join(dir, 'artifacts'));
    const base2 = await serve(store2, artifacts2);
    const detail = await (
      await fetch(`${base2}/api/comparisons/${comparison.id}`)
    ).json();
    expect(detail.comparison).toEqual(comparison);
    expect(detail.baseline.id).toBe(v1.id);
    const run = await (await fetch(`${base2}/api/visual/runs/${second.run.id}`)).json();
    expect(run.steps[0].state).toBe('changed');
    expect(run.steps[0].activeBaseline.id).toBe(v1.id);
    const overview = await (await fetch(`${base2}/api/visual`)).json();
    expect(overview.comparisons[0].comparison.id).toBe(comparison.id);
    expect(overview.baselines[0]).toMatchObject({ isActive: true });
    expect(
      (await fetch(`${base2}/api/artifacts/${comparison.diffArtifactId}`)).status,
    ).toBe(200);
  });

  it('answers bad requests with clear statuses and never exposes paths', async () => {
    const first = await makeRun();
    const base = await serve(store, artifacts);
    expect((await post(base, '/api/baselines', {})).status).toBe(400);
    expect((await post(base, '/api/comparisons', { runId: '../x' })).status).toBe(400);
    expect((await post(base, '/api/comparisons', { runId: 'nope' })).status).toBe(404);
    expect((await fetch(`${base}/api/baselines`)).status).toBe(405);
    expect((await fetch(`${base}/api/comparisons`)).status).toBe(405);
    expect((await fetch(`${base}/api/comparisons/unknown-id`)).status).toBe(404);
    expect((await fetch(`${base}/api/visual/runs/unknown-id`)).status).toBe(404);
    expect((await fetch(`${base}/api/visual/runs/..%2F..%2Fx`)).status).toBe(404);

    const conflict = await post(base, '/api/baselines', {
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
      artifactId: first.shot(1).id,
      expectedActiveVersionId: 'someone-elses-version',
    });
    expect(conflict.status).toBe(409);
    const body = await conflict.text();
    expect(body).toContain('baseline_conflict');
    expect(body).not.toContain(dir);

    const notEligible = await post(base, '/api/baselines', {
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
      artifactId: randomUUID(),
      expectedActiveVersionId: null,
    });
    expect(notEligible.status).toBe(422);
  });

  it('loads a Day 5 data file (no baselines) unchanged and upgrades it on the next write', async () => {
    const first = await makeRun();
    const raw = JSON.parse(await readFile(store.filePath, 'utf8'));
    delete raw.baselines;
    delete raw.activeBaselines;
    delete raw.comparisons;
    raw.schemaVersion = 2;
    await writeFile(store.filePath, JSON.stringify(raw));

    const reread = new JsonStore({ filePath: store.filePath });
    expect((await reread.snapshot()).baselines).toEqual([]);
    expect((await reread.getRun(first.run.id)).id).toBe(first.run.id);
    await new VisualManager({ store: reread, artifacts }).approveBaseline({
      runId: first.run.id,
      stepId: first.run.steps[0]?.stepId,
      artifactId: first.shot(1).id,
      expectedActiveVersionId: null,
    });
    const upgraded = JSON.parse(await readFile(store.filePath, 'utf8'));
    expect(upgraded.schemaVersion).toBe(3);
    expect(upgraded.baselines).toHaveLength(1);
    expect(upgraded.runs).toHaveLength(1);
    expect(await readFile(store.filePath, 'utf8')).not.toContain('iVBORw0KGgo');
  });

  it('reports a damaged baseline record as a damaged file and leaves it alone', async () => {
    const first = await makeRun();
    await approve(first, 1, null);
    const raw = JSON.parse(await readFile(store.filePath, 'utf8'));
    raw.activeBaselines['some|scope'] = 'no-such-version';
    const text = JSON.stringify(raw);
    await writeFile(store.filePath, text);
    await expect(new JsonStore({ filePath: store.filePath }).snapshot()).rejects.toThrow(
      /unknown version/,
    );
    expect(await readFile(store.filePath, 'utf8')).toBe(text);
  });
});

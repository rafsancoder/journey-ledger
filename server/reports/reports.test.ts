// @vitest-environment node
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ReportModel } from '../../shared/report.ts';
import type { StepInput, TestRun } from '../../shared/types.ts';
import { createApiServer } from '../app.ts';
import { createDemoServer } from '../demo/demoServer.ts';
import type { RunnerLimits } from '../runner/config.ts';
import { DEFAULT_LIMITS } from '../runner/config.ts';
import { RunManager } from '../runner/runManager.ts';
import { JsonStore } from '../store.ts';
import { VisualManager } from '../visual/visualManager.ts';
import { mdCode, mdFence, mdText, safeHttpsUrl } from './escape.ts';
import { summaryRows } from './labels.ts';
import { ReportError, ReportManager } from './reportManager.ts';

/**
 * Day 8 with REAL Chromium and the REAL demo site (loopback, random ports, temporary data).
 * Runs, screenshots, baselines, comparisons and accessibility scans are produced by the real
 * services; the report code only reads what they recorded. Where a test needs text that no real
 * page would produce (hostile names, snippets), it edits a COPY of a real stored run and says so.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 1_500,
  navigationMs: 5_000,
  runMs: 30_000,
};
const T = 120_000;
const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';
const passingSteps: StepInput[] = [
  { type: 'navigate', path: '/a11y' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];
const failingSteps: StepInput[] = [
  { type: 'navigate', path: '/a11y' },
  { type: 'click', selector: '[data-testid="no-such-button"]' },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];

let demoOrigin = '';
let demo: ReturnType<typeof createDemoServer>;
let dir: string;
let store: JsonStore;
let runner: RunManager;
let visual: VisualManager;
let reports: ReportManager;
let reportRoot: string;

const setA11y = async (state: string) => {
  const r = await fetch(`${demoOrigin}/__fixture/a11y`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
  expect(r.status).toBe(200);
};

const setTheme = async (theme: string) => {
  const r = await fetch(`${demoOrigin}/__fixture/theme`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme }),
  });
  expect(r.status).toBe(200);
};

beforeAll(async () => {
  demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await demo.close();
});

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-report-'));
  store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
  runner = new RunManager({
    store,
    approvedOrigins: [demoOrigin],
    limits: FAST,
    journeyLedgerRevision: 'abc1234',
  });
  visual = new VisualManager({ store, artifacts: runner.artifacts });
  reportRoot = path.join(dir, 'reports');
  reports = new ReportManager({
    store,
    artifacts: runner.artifacts,
    generatorRevision: 'gen5678',
  });
  await setA11y('broken');
  await setTheme('default');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function journey(name: string, steps: StepInput[]) {
  const project =
    (await store.listProjects())[0] ??
    (await store.createProject({ name: 'Demo project', baseUrl: demoOrigin }));
  return store.createJourney({ projectId: project.id, name, viewport: 'desktop', steps });
}
async function runIt(journeyId: string, accessibility = false): Promise<TestRun> {
  const started = await runner.start(journeyId, { accessibility });
  await runner.idle();
  return store.getRun(started.id);
}
const shotOf = (run: TestRun, position: number) => {
  const found = run.evidence?.screenshots.find(
    (s) => s.position === position && s.status === 'captured',
  );
  if (!found) throw new Error(`no screenshot for step ${position}`);
  return found;
};
async function approve(run: TestRun, position: number, expected: string | null = null) {
  const step = run.steps[position - 1]!;
  return visual.approveBaseline({
    runId: run.id,
    stepId: step.stepId,
    artifactId: shotOf(run, position).id,
    expectedActiveVersionId: expected,
  });
}
async function compareStep(run: TestRun, position: number) {
  const [outcome] = await visual.compare({
    runId: run.id,
    stepId: run.steps[position - 1]!.stepId,
  });
  return outcome;
}

async function readPackage(reportId: string) {
  const zip = await readFile(path.join(reportRoot, reportId, 'package.zip'));
  const entries = unzipSync(new Uint8Array(zip));
  const text = (name: string) => Buffer.from(entries[name]!).toString('utf8');
  return {
    names: Object.keys(entries).sort(),
    html: text('index.html'),
    md: text('report.md'),
    manifest: JSON.parse(text('manifest.json')) as Record<string, unknown>,
    entries,
  };
}
const modelOf = async (id: string) => (await reports.detail(id)).model as ReportModel;

/** Real scenario shared by several tests: baseline v1 from run A, run B matched, run C changed. */
async function scenario() {
  const j = await journey('Demo: accessibility page', passingSteps);
  const runA = await runIt(j.id, true);
  const v1s1 = await approve(runA, 1);
  const v1s3 = await approve(runA, 3);
  const runB = await runIt(j.id, true);
  const b1 = await compareStep(runB, 1);
  const b3 = await compareStep(runB, 3);
  const b2 = await compareStep(runB, 2); // no baseline for step 2: skipped, not stored
  await setTheme('changed'); // the page looks different now; the steps still pass
  const runC = await runIt(j.id, true);
  const c1 = await compareStep(runC, 1);
  const c3 = await compareStep(runC, 3);
  return { j, runA, runB, runC, v1s1, v1s3, outcomes: { b1, b2, b3, c1, c3 } };
}

describe('report generation from real recorded evidence', () => {
  it(
    'exports a matched run with screenshots, a real comparison and a real scan',
    async () => {
      const s = await scenario();
      expect(s.outcomes.b1?.kind).toBe('compared');
      expect(s.outcomes.b2?.kind).toBe('skipped');
      const record = await reports.generate({ runId: s.runB.id });

      expect(record.status).toBe('ready');
      expect(record.runId).toBe(s.runB.id);
      expect(record.runStatus).toBe('passed');
      expect(record.summary!.functional.status).toBe('passed');
      expect(record.summary!.accessibility.state).toBe('completed');
      expect(record.summary!.accessibility.violationRules).toBe(2);
      expect(record.summary!.visual.comparisonsIncluded).toBe(2);
      expect(record.evidenceCoverage).toBe('complete');

      const pkg = await readPackage(record.id);
      expect(pkg.names.filter((n) => !n.startsWith('assets/'))).toEqual([
        'index.html',
        'manifest.json',
        'report.md',
      ]);
      const assets = pkg.names.filter((n) => n.startsWith('assets/'));
      expect(assets.length).toBeGreaterThan(0);
      for (const a of assets) expect(a).toMatch(/^assets\/img-\d{3}-[0-9a-f]{8}\.png$/);
      // The image bytes in the ZIP are the exact files that were recorded.
      const original = await runner.artifacts.read(s.runB.id, shotOf(s.runB, 1).id);
      expect(assets.some((a) => Buffer.from(pkg.entries[a]!).equals(original))).toBe(
        true,
      );

      // The report is static: no script, no network resource, no API address.
      expect(pkg.html).not.toMatch(/<script/i);
      expect(pkg.html).not.toMatch(/\bsrc="(?:https?:|\/|file:)/i);
      expect(pkg.html).not.toContain('/api/');
      expect(pkg.html).not.toMatch(/<link\b/i);
      for (const m of pkg.html.matchAll(/\bhref="(https?:[^"]+)"/g)) {
        expect(m[1]).toMatch(/^https:\/\/dequeuniversity\.com\//);
      }

      // HTML and Markdown print the same four results and the same counts.
      const model = await modelOf(record.id);
      for (const row of summaryRows(model)) {
        expect(pkg.html).toContain(row.result.replace(/&/g, '&amp;'));
        expect(pkg.md).toContain(mdText(row.detail));
      }
      expect(pkg.html).toContain('<th scope="row">Rules with violations</th><td>2</td>');
      expect(pkg.md).toContain('| Rules with violations | 2 |');
      expect(pkg.html).toContain('<th scope="row">Violation node entries</th><td>2</td>');
      expect(pkg.md).toContain('| Violation node entries | 2 |');
      expect(pkg.md).toContain('label');
      expect(pkg.md).toContain('button-name');
      expect(pkg.html).toContain('button-name');

      // The exact baseline versions used are in the report.
      expect(
        model.comparisons.map((c) => [c.position, c.baseline.version, c.status]),
      ).toEqual([
        [1, 1, 'matched'],
        [3, 1, 'matched'],
      ]);
      expect(pkg.md).toContain(s.v1s1.id);
      expect(pkg.html).toContain(`v1 (id ${s.v1s1.id})`);
      expect(model.selection.baselineVersionIds.sort()).toEqual(
        [s.v1s1.id, s.v1s3.id].sort(),
      );
      // Step 2 had no baseline: said so, not "matched".
      expect(model.visualRows.find((r) => r.position === 2)?.state).toBe('unreviewed');

      // The manifest describes the frozen selection and asset mapping.
      expect(pkg.manifest).toMatchObject({
        reportId: record.id,
        runId: s.runB.id,
        reportSchemaVersion: 1,
        evidenceCoverage: 'complete',
      });
      const manifestAssets = pkg.manifest.assets as {
        path: string;
        references: string[];
      }[];
      expect(manifestAssets.map((a) => a.path).sort()).toEqual(assets.sort());
      expect(manifestAssets.every((a) => a.references.length > 0)).toBe(true);

      // Provenance: recorded revision at run time, generator revision at export time, target unknown.
      expect(model.provenance.journeyLedgerRevisionAtRun).toBe('abc1234');
      expect(model.provenance.reportGenerator.revision).toBe('gen5678');
      expect(model.provenance.targetRevision).toBeNull();
      expect(model.provenance.repositoryUrl).toBeNull();
      expect(pkg.md).toContain('Unknown');
    },
    T,
  );

  it(
    'shows a detected visual change with its pixels, and keeps deduplicated assets',
    async () => {
      const s = await scenario();
      const record = await reports.generate({ runId: s.runC.id });
      const model = await modelOf(record.id);
      const changed = model.comparisons.filter((c) => c.status === 'changed');
      expect(changed.length).toBeGreaterThan(0);
      const first = changed[0]!;
      expect(first.differingPixels).toBeGreaterThan(0);
      expect(first.difference.image.state).toBe('present');
      expect(first.baseline.version).toBe(1);
      const pkg = await readPackage(record.id);
      const px = first.differingPixels!.toLocaleString('en-US');
      expect(pkg.html).toContain(px);
      expect(pkg.md).toContain(px);
      expect(model.summary.visual.counts.changed).toBe(changed.length);
      // A repeated image is stored once: every asset hash is unique.
      const hashes = model.assets.map((a) => a.sha256);
      expect(new Set(hashes).size).toBe(hashes.length);
      expect(model.assets.length).toBeLessThan(
        model.screenshots.length + model.comparisons.length * 3,
      );
      // Functional result stays separate from the visual one.
      expect(model.summary.functional.status).toBe('passed');
      expect(model.summary.visual.overall).toBe('changed');
    },
    T,
  );

  it(
    'a failed run exports with its failure, skipped steps and a failure screenshot',
    async () => {
      const j = await journey('Failing journey', failingSteps);
      const run = await runIt(j.id, true);
      expect(run.status).toBe('failed');
      const record = await reports.generate({ runId: run.id });
      const model = await modelOf(record.id);
      expect(model.summary.functional).toMatchObject({ status: 'failed', failedStep: 2 });
      expect(model.steps.map((x) => x.status)).toEqual(['passed', 'failed', 'skipped']);
      // The scan was skipped because a step failed: that is stated, and is not "no violations".
      expect(model.summary.accessibility.state).toBe('skipped');
      expect(model.summary.accessibility.violationRules).toBeUndefined();
      const pkg = await readPackage(record.id);
      expect(pkg.html).not.toContain('No automated violations detected');
      expect(pkg.md).not.toContain('No automated violations detected');
      expect(pkg.md).toContain('Skipped');
      expect(model.limitations.join(' ')).toContain('did not complete');
      expect(model.steps[2]!.screenshotNote).toContain('did not run');
    },
    T,
  );

  it(
    'a run recorded without scanning says so and is not read as clean',
    async () => {
      const j = await journey('No scan', passingSteps);
      const run = await runIt(j.id, false);
      const record = await reports.generate({ runId: run.id });
      const model = await modelOf(record.id);
      expect(model.accessibility.requested).toBe(false);
      expect(model.summary.accessibility.state).toBe('not-requested');
      const pkg = await readPackage(record.id);
      expect(pkg.md).toContain('Accessibility was not scanned for this run.');
      expect(pkg.html).toContain('Accessibility was not scanned for this run.');
      expect(pkg.html).not.toContain('No automated violations detected');
      expect(model.summary.visual.overall).toBe('unreviewed');
    },
    T,
  );
});

describe('selection, freezing and history', () => {
  it(
    'later baseline approval, journey edits and new reports do not change an earlier report',
    async () => {
      const s = await scenario();
      const first = await reports.generate({ runId: s.runB.id });
      const zipBefore = await readFile(path.join(reportRoot, first.id, 'package.zip'));
      const htmlBefore = await readFile(
        path.join(reportRoot, first.id, 'index.html'),
        'utf8',
      );

      // Approve a NEW baseline (v2), edit the journey and project, run again.
      await approve(s.runC, 1, s.v1s1.id);
      await store.updateJourney(s.j.id, {
        projectId: s.j.projectId,
        name: 'Renamed journey',
        viewport: 'desktop',
        steps: failingSteps,
      });
      await store.updateProject(s.j.projectId, {
        name: 'Renamed project',
        baseUrl: demoOrigin,
      });

      const second = await reports.generate({ runId: s.runB.id });
      expect(second.id).not.toBe(first.id);
      const m1 = await modelOf(first.id);
      const m2 = await modelOf(second.id);
      // Snapshot names, not today's names.
      expect(m1.overview.journeyName).toBe('Demo: accessibility page');
      expect(m2.overview.journeyName).toBe('Demo: accessibility page');
      expect(m2.overview.projectName).toBe('Demo project');
      // The selected comparison keeps its recorded baseline: v1, though v2 is active now.
      expect(m2.comparisons.find((c) => c.position === 1)?.baseline.version).toBe(1);

      // The first report's files are byte-for-byte what they were.
      expect(await readFile(path.join(reportRoot, first.id, 'package.zip'))).toEqual(
        zipBefore,
      );
      expect(await readFile(path.join(reportRoot, first.id, 'index.html'), 'utf8')).toBe(
        htmlBefore,
      );
      const listed = await reports.list();
      expect(listed.map((r) => r.id).sort()).toEqual([first.id, second.id].sort());
      expect(listed.every((r) => r.packageAvailable)).toBe(true);
    },
    T,
  );

  it(
    'an explicitly chosen comparison is respected; a cross-run reference is a validation error',
    async () => {
      const s = await scenario();
      const b1 = s.outcomes.b1;
      const c1 = s.outcomes.c1;
      if (b1?.kind !== 'compared' || c1?.kind !== 'compared')
        throw new Error('need comparisons');
      const chosen = await reports.generate({
        runId: s.runB.id,
        comparisonIds: [b1.comparison.id],
      });
      const m = await modelOf(chosen.id);
      expect(m.comparisons.map((c) => c.id)).toEqual([b1.comparison.id]);
      expect(m.selection.comparisonSelection).toBe('explicit');

      await expect(
        reports.generate({ runId: s.runB.id, comparisonIds: [c1.comparison.id] }),
      ).rejects.toMatchObject({ status: 400, code: 'validation' });
      await expect(
        reports.generate({ runId: s.runB.id, comparisonIds: ['does-not-exist'] }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        reports.generate({
          runId: s.runB.id,
          comparisonIds: [b1.comparison.id, b1.comparison.id],
        }),
      ).rejects.toMatchObject({ status: 400 });
      // Nothing was published by the refusals.
      expect((await reports.list()).length).toBe(1);
    },
    T,
  );

  it(
    'rejects unknown runs, bad input and runs that are still active',
    async () => {
      await expect(reports.generate({ runId: 'nope' })).rejects.toMatchObject({
        status: 404,
      });
      await expect(reports.generate({})).rejects.toMatchObject({ status: 400 });
      await expect(reports.generate({ runId: '../x' })).rejects.toMatchObject({
        status: 400,
      });
      await expect(
        reports.generate({ runId: 'abc', path: 'C:/secrets' }),
      ).rejects.toMatchObject({ status: 400 });
      const j = await journey('Quick', passingSteps);
      const run = await runIt(j.id);
      const busy = new ReportManager({
        store,
        artifacts: runner.artifacts,
        isRunActive: (id) => id === run.id,
      });
      await expect(busy.generate({ runId: run.id })).rejects.toMatchObject({
        status: 409,
        code: 'run_active',
      });
    },
    T,
  );

  it(
    'refuses a stored scan or comparison that points at another run (invalid evidence)',
    async () => {
      const j = await journey('Bad refs', passingSteps);
      const run = await runIt(j.id, true);
      const raw = JSON.parse(await readFile(store.filePath, 'utf8'));
      raw.runs[0].accessibility.runId = 'some-other-run';
      await writeFile(store.filePath, JSON.stringify(raw));
      await expect(reports.generate({ runId: run.id })).rejects.toMatchObject({
        status: 422,
        code: 'invalid_evidence',
      });
      expect(await reports.list()).toEqual([]);
    },
    T,
  );
});

describe('missing evidence and failures', () => {
  it(
    'a recorded image whose file is gone is an explicit gap, never replaced',
    async () => {
      const s = await scenario();
      const gone = shotOf(s.runB, 1);
      await rm(runner.artifacts.resolve(s.runB.id, gone.id));
      const record = await reports.generate({ runId: s.runB.id });
      expect(record.evidenceCoverage).toBe('incomplete');
      const model = await modelOf(record.id);
      const entry = model.screenshots.find((x) => x.artifactId === gone.id)!;
      expect(entry.image.state).toBe('file-missing');
      expect(entry.image.asset).toBeUndefined();
      expect(model.summary.screenshots.imagesUnavailable).toBe(1);
      // The recorded result is preserved even though its image is gone.
      expect(model.comparisons.find((c) => c.position === 1)?.status).toBe('matched');
      expect(model.comparisons.find((c) => c.position === 1)?.current.image.state).toBe(
        'file-missing',
      );
      const pkg = await readPackage(record.id);
      expect(pkg.html).toContain('Image file unavailable at export time');
      expect(pkg.md).toContain('Image file unavailable at export time');
      expect(pkg.md).toContain('Incomplete');
      expect(model.limitations.join(' ')).toContain('could not be included');
      expect(record.warnings.length).toBeGreaterThan(0);
    },
    T,
  );

  it(
    'a damaged baseline file is reported as unusable, not shown as evidence',
    async () => {
      const s = await scenario();
      await writeFile(
        runner.artifacts.resolve('baselines', s.v1s1.imageArtifactId),
        'not a png',
      );
      const record = await reports.generate({ runId: s.runB.id });
      const model = await modelOf(record.id);
      expect(model.comparisons.find((c) => c.position === 1)?.baseline.image.state).toBe(
        'file-invalid',
      );
      expect(record.evidenceCoverage).toBe('incomplete');
    },
    T,
  );

  it(
    'a failed write publishes nothing and leaves no half-made export',
    async () => {
      const j = await journey('Write failure', passingSteps);
      const run = await runIt(j.id);
      let calls = 0;
      const failing = new ReportManager({
        store,
        artifacts: runner.artifacts,
        root: reportRoot,
        writeFile: async (file, data) => {
          calls += 1;
          if (calls === 3) throw new Error('disk full (simulated)');
          await writeFile(file, data);
        },
      });
      await expect(failing.generate({ runId: run.id })).rejects.toMatchObject({
        status: 500,
        code: 'report_write_failed',
      });
      expect(calls).toBeGreaterThanOrEqual(3);
      expect(await reports.list()).toEqual([]);
      expect(await readdir(reportRoot).catch(() => [])).toEqual([]);
      // A later attempt works.
      const ok = await reports.generate({ runId: run.id });
      expect(ok.status).toBe('ready');
    },
    T,
  );

  it(
    'a missing package is reported, the record and preview data remain, and cleanup keeps finished reports',
    async () => {
      const j = await journey('Package gone', passingSteps);
      const run = await runIt(j.id);
      const a = await reports.generate({ runId: run.id });
      const b = await reports.generate({ runId: run.id });
      await rm(path.join(reportRoot, a.id, 'package.zip'));
      const listed = await reports.list();
      expect(listed.find((r) => r.id === a.id)?.packageAvailable).toBe(false);
      expect(listed.find((r) => r.id === b.id)?.packageAvailable).toBe(true);
      await expect(reports.file(a.id, 'package.zip')).rejects.toMatchObject({
        status: 404,
        code: 'package_missing',
      });
      expect((await reports.detail(a.id)).model).not.toBeNull();
      // Unknown names are never path lookups.
      for (const name of [
        '../model.json',
        'model.json',
        'assets/../x',
        'assets/a.png',
        '',
      ]) {
        await expect(reports.file(b.id, name)).rejects.toThrow();
      }

      // Crash leftovers are removed; finished reports and their records are not.
      await mkdir(path.join(reportRoot, '.tmp-crashed-1234'), { recursive: true });
      await mkdir(path.join(reportRoot, 'orphan-unpublished'), { recursive: true });
      expect(await reports.reconcile()).toBe(2);
      const left = await readdir(reportRoot);
      expect(left.sort()).toEqual([a.id, b.id].sort());
    },
    T,
  );

  it(
    'reports survive a restart and refuse bad file names through the HTTP API',
    async () => {
      const j = await journey('Restart', passingSteps);
      const run = await runIt(j.id, true);
      const made = await reports.generate({ runId: run.id });

      // A fresh store, runner and manager over the same files: a restarted application.
      const store2 = new JsonStore({ filePath: store.filePath });
      const runner2 = new RunManager({
        store: store2,
        approvedOrigins: [demoOrigin],
        limits: FAST,
      });
      const server = createApiServer(store2, runner2);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      try {
        const list = (await (await fetch(`${base}/api/reports`)).json()) as {
          id: string;
        }[];
        expect(list.map((r) => r.id)).toEqual([made.id]);
        const detail = (await (await fetch(`${base}/api/reports/${made.id}`)).json()) as {
          model: ReportModel;
        };
        expect(detail.model.overview.reportId).toBe(made.id);
        const zip = await fetch(`${base}/api/reports/${made.id}/files/package.zip`);
        expect(zip.status).toBe(200);
        expect(zip.headers.get('content-type')).toBe('application/zip');
        expect(zip.headers.get('content-disposition')).toContain('attachment');
        expect(Buffer.from(await zip.arrayBuffer()).length).toBe(made.package.byteSize);
        const html = await fetch(`${base}/api/reports/${made.id}/files/index.html`);
        expect(html.headers.get('content-security-policy')).toContain(
          "default-src 'none'",
        );
        for (const bad of [
          'model.json',
          '..%2Fmodel.json',
          'assets/..%2F..%2Fx',
          'assets/img-1.png',
        ]) {
          const r = await fetch(`${base}/api/reports/${made.id}/files/${bad}`);
          expect(r.status).toBe(404);
        }
        // POST needs JSON and accepts only the documented fields.
        const posted = await fetch(`${base}/api/reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runId: run.id, outputPath: 'C:/x' }),
        });
        expect(posted.status).toBe(400);
        const unknown = await fetch(`${base}/api/reports/nope`);
        expect(unknown.status).toBe(404);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    },
    T,
  );
});

describe('hostile stored text stays data (edited COPY of a real run)', () => {
  it(
    'HTML and Markdown stay well-formed and inert',
    async () => {
      const j = await journey('Hostile', passingSteps);
      const real = await runIt(j.id, true);
      const nasty =
        '<script>alert(1)</script> "q" \'s\' `tick` | pipe\nnewline ``` fence';
      const raw = JSON.parse(await readFile(store.filePath, 'utf8'));
      const copy = structuredClone(
        raw.runs.find((r: { id: string }) => r.id === real.id),
      );
      copy.id = 'synthetic-hostile-run';
      copy.project.name = nasty;
      copy.journey.name = `<img src=x onerror=alert(1)> ${nasty}`;
      delete copy.evidence; // no images for this synthetic copy
      copy.steps[1].step.selector = nasty;
      copy.steps[1].message = nasty;
      copy.accessibility.runId = copy.id;
      delete copy.accessibility.nearbyScreenshotId;
      const violation = copy.accessibility.results.violations[0];
      violation.nodes[0].html = `${nasty} <a href="javascript:alert(1)">x</a>`;
      violation.nodes[0].failureSummary = `Fix:\n\`\`\`\n${nasty}`;
      violation.nodes[0].target = [nasty];
      violation.helpUrl = 'javascript:alert(1)';
      violation.help = nasty;
      copy.accessibility.results.violations[1].helpUrl =
        'https://dequeuniversity.com/rules/axe/4.14/label?application=axeAPI';
      raw.runs.push(copy);
      await writeFile(store.filePath, JSON.stringify(raw));

      const record = await reports.generate({ runId: copy.id });
      const pkg = await readPackage(record.id);

      // HTML: nothing stored became markup; no unsafe link was made.
      expect(pkg.html).not.toContain('<script>alert');
      expect(pkg.html).not.toMatch(/<img src=x/i);
      expect(pkg.html).not.toMatch(/href="javascript:/i);
      expect(pkg.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(pkg.html).toContain('&quot;q&quot;');
      expect(pkg.html).toContain('No safe documentation link is available');
      expect(pkg.html).toContain(
        'href="https://dequeuniversity.com/rules/axe/4.14/label',
      );
      // No real tag carries an event handler (the text "onerror=" appears only escaped).
      expect(pkg.html).not.toMatch(/<[a-z][^>]*\son[a-z]+\s*=/i);

      // Markdown: raw HTML is neutralised, fences cannot be closed by the snippet, tables hold.
      // Outside code blocks and code spans (where Markdown shows text literally) nothing is raw HTML.
      const prose = pkg.md
        .replace(/^(`{3,})[^\n]*\n[\s\S]*?\n\1$/gm, '')
        .replace(/(`+) [^\n]*? \1/g, '');
      expect(prose).not.toContain('<script>');
      expect(prose).not.toMatch(/<[a-z]/i);
      expect(pkg.md).not.toContain('](javascript:');
      expect(pkg.md).toContain('&lt;script&gt;');
      const fences = [...pkg.md.matchAll(/^(`{3,})text$/gm)];
      expect(fences.length).toBeGreaterThan(0);
      for (const f of fences) {
        const open = f[1]!;
        const start = f.index! + f[0].length;
        const end = pkg.md.indexOf(`\n${open}\n`, start);
        expect(end).toBeGreaterThan(start);
        // No line inside the block is a closing fence of the same or longer length.
        const body = pkg.md.slice(start, end);
        expect(body).not.toMatch(new RegExp(`^\`{${open.length},}\\s*$`, 'm'));
      }
      // Every table row has as many unescaped pipes as its header.
      const lines = pkg.md.split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]!;
        if (!line.startsWith('| ---')) continue;
        const columns = (line.match(/(?<!\\)\|/g) ?? []).length;
        for (let k = i - 1; k >= 0 && lines[k]!.startsWith('|'); k -= 1) {
          expect((lines[k]!.match(/(?<!\\)\|/g) ?? []).length).toBe(columns);
        }
        for (let k = i + 1; k < lines.length && lines[k]!.startsWith('|'); k += 1) {
          expect((lines[k]!.match(/(?<!\\)\|/g) ?? []).length).toBe(columns);
        }
      }
    },
    T,
  );
});

describe('portable export opened offline', () => {
  it(
    'index.html shows its images and content from a plain folder with the network blocked',
    async () => {
      const s = await scenario();
      const record = await reports.generate({ runId: s.runC.id });
      const pkg = await readPackage(record.id);

      // Extract into a separate directory.
      const out = await mkdtemp(path.join(os.tmpdir(), 'jl-extract-'));
      try {
        for (const [name, bytes] of Object.entries(pkg.entries)) {
          const target = path.join(out, ...name.split('/'));
          await mkdir(path.dirname(target), { recursive: true });
          await writeFile(target, bytes);
        }
        const assetCount = (await readdir(path.join(out, 'assets'))).length;
        expect(assetCount).toBeGreaterThan(0);

        // The service that made it is not involved: the page is a file, the network is off.
        const browser = await chromium.launch({ headless: true });
        try {
          const context = await browser.newContext();
          const requested: string[] = [];
          await context.route('**/*', async (route) => {
            const url = route.request().url();
            requested.push(url);
            if (url.startsWith('file:')) await route.continue();
            else await route.abort();
          });
          await context.setOffline(true);
          const page = await context.newPage();
          const problems: string[] = [];
          page.on('console', (m) => {
            if (m.type() === 'error') problems.push(m.text());
          });
          await page.goto(`file:///${path.join(out, 'index.html').replace(/\\/g, '/')}`);
          const images = await page.$$eval('img', (list) =>
            list.map((i) => ({
              ok: i.complete && i.naturalWidth > 0,
              alt: i.alt,
              src: i.src,
            })),
          );
          expect(images.length).toBe(assetCount === 0 ? 0 : images.length);
          expect(images.length).toBeGreaterThan(0);
          expect(
            images.filter((i) => !i.ok),
            JSON.stringify({ problems, requested }),
          ).toEqual([]);
          expect(images.every((i) => i.alt.length > 0)).toBe(true);
          expect(await page.locator('h1').innerText()).toContain('Evidence report');
          expect(await page.locator('#accessibility').count()).toBe(1);
          expect(requested.every((u) => u.startsWith('file:'))).toBe(true);
          expect(problems).toEqual([]);
          // The only scripts are none, and the page has keyboard-reachable navigation.
          expect(await page.locator('script').count()).toBe(0);
          await page.keyboard.press('Tab');
          expect(await page.evaluate(() => document.activeElement?.className)).toBe(
            'skip',
          );
          // On a phone-width window a wide table scrolls inside its own box; the page itself
          // must not become wider than the window (Day 9 regression: it used to).
          await page.setViewportSize({ width: 360, height: 800 });
          const narrow = await page.evaluate(() => ({
            pageWidth: document.documentElement.scrollWidth,
            windowWidth: window.innerWidth,
            tables: document.querySelectorAll('table').length,
            wrapped: document.querySelectorAll('.table-wrap > table').length,
          }));
          expect(narrow.tables).toBeGreaterThan(0);
          expect(narrow.wrapped).toBe(narrow.tables);
          expect(narrow.pageWidth).toBeLessThanOrEqual(narrow.windowWidth);
          await context.close();
        } finally {
          await browser.close();
        }
        // report.md links point only at files that exist in the package.
        for (const m of pkg.md.matchAll(/!\[[^\]]*\]\((assets\/[^)]+)\)/g)) {
          await stat(path.join(out, ...m[1]!.split('/')));
        }
      } finally {
        await rm(out, { recursive: true, force: true });
      }
    },
    T,
  );
});

describe('escaping helpers', () => {
  it('fences and code spans cannot be closed by their content', () => {
    for (const text of ['a ``` b', '````\nx', '`', 'x\n```\ny', 'plain']) {
      const block = mdFence(text, 'text');
      const fence = /^(`+)/.exec(block)![1]!;
      expect(fence.length).toBeGreaterThanOrEqual(3);
      expect(text).not.toContain(fence);
      const span = mdCode(text);
      const spanFence = /^(`+)/.exec(span)![1]!;
      expect(text.includes(spanFence)).toBe(false);
    }
  });
  it('inline text neutralises markup, pipes and newlines', () => {
    const out = mdText('<b>x</b> | [a](b) `c` *d* _e_\nnext # f');
    expect(out).not.toContain('<b>');
    expect(out).not.toMatch(/(?<!\\)\|/);
    expect(out).not.toContain('\n');
    expect(out).toContain('\\[a\\]');
  });
  it('only plain https addresses become links', () => {
    expect(safeHttpsUrl('https://dequeuniversity.com/rules/axe/4.14/label')).toBe(
      'https://dequeuniversity.com/rules/axe/4.14/label',
    );
    for (const bad of [
      'http://x.test/',
      'javascript:alert(1)',
      'data:text/html,<b>',
      'file:///etc/passwd',
      '//evil.test/',
      'https://u:p@evil.test/',
      '',
      null,
      undefined,
    ]) {
      expect(safeHttpsUrl(bad as string)).toBeNull();
    }
  });
  it('ReportError carries a status and code', () => {
    const e = new ReportError(409, 'x', 'm');
    expect([e.status, e.code]).toEqual([409, 'x']);
  });
});

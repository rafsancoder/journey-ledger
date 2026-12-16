// @vitest-environment node
import { mkdtemp, readFile, rm, rename, stat, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type {
  ComparisonManifest,
  ComparisonReportModel,
} from '../../shared/comparisonReport.ts';
import type { StepInput, TestRun } from '../../shared/types.ts';
import { createDemoServer } from '../demo/demoServer.ts';
import type { RunnerLimits } from '../runner/config.ts';
import { DEFAULT_LIMITS } from '../runner/config.ts';
import { RunManager } from '../runner/runManager.ts';
import { JsonStore } from '../store.ts';
import { ReportManager } from './reportManager.ts';

/**
 * Day 17 with REAL Chromium and the REAL demo site (loopback, random port, temporary data): real
 * runs, real screenshots, real scans. Where a test needs a state no honest run produces (a
 * reference to another run's image, an unusable file), it edits the STORED DATA of this temporary
 * store and says so, then restores it.
 */

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 1_500,
  navigationMs: 5_000,
  runMs: 30_000,
};
const T = 180_000;
const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';
const steps: StepInput[] = [
  { type: 'navigate', path: '/a11y' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];

let demo: ReturnType<typeof createDemoServer>;
let demoOrigin = '';
let dir: string;
let store: JsonStore;
let runner: RunManager;
let reports: ReportManager;
let activeIds = new Set<string>();
let runPass: TestRun; // scanned, passed
let runPass2: TestRun; // same definition, scanned, passed
let runFail: TestRun; // step 3 edited afterwards: failed, its scan skipped
let runOther: TestRun; // another journey
let reportRoot = '';

async function runIt(journeyId: string): Promise<TestRun> {
  const started = await runner.start(journeyId, { accessibility: true });
  await runner.idle();
  return store.getRun(started.id);
}

beforeAll(async () => {
  demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-cmp-report-'));
  store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
  runner = new RunManager({
    store,
    approvedOrigins: [demoOrigin],
    limits: FAST,
    journeyLedgerRevision: 'abc1234',
  });
  reportRoot = path.join(dir, 'reports');
  reports = new ReportManager({
    store,
    artifacts: runner.artifacts,
    generatorRevision: 'gen5678',
    isRunActive: (id) => activeIds.has(id),
  });
  const project = await store.createProject({
    name: 'Demo project',
    baseUrl: demoOrigin,
  });
  const j = await store.createJourney({
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps,
  });
  const other = await store.createJourney({
    projectId: project.id,
    name: 'Other journey',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/a11y' }],
  });
  runPass = await runIt(j.id);
  runPass2 = await runIt(j.id);
  // The controlled change: only step 3's expected text; the journey and step ids are kept.
  await store.updateJourney(j.id, {
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps: j.steps.map((s) =>
      s.type === 'assert-text' ? { ...s, expectedText: 'Task NOT complete' } : s,
    ),
  });
  runFail = await runIt(j.id);
  runOther = await runIt(other.id);
}, T);
afterAll(async () => {
  await demo.close();
  await rm(dir, { recursive: true, force: true });
});
afterEach(() => {
  activeIds = new Set();
});

async function readPackage(reportId: string) {
  const zip = await readFile(path.join(reportRoot, reportId, 'package.zip'));
  const entries = unzipSync(new Uint8Array(zip));
  const text = (name: string) => Buffer.from(entries[name]!).toString('utf8');
  return {
    names: Object.keys(entries).sort(),
    html: text('index.html'),
    md: text('report.md'),
    manifest: JSON.parse(text('manifest.json')) as ComparisonManifest,
    entries,
  };
}

/** Edit the stored data, run `fn`, and put the original file back. */
async function withEditedStore(
  edit: (raw: { runs: TestRun[] }) => void,
  fn: () => Promise<void>,
) {
  const original = await readFile(store.filePath, 'utf8');
  try {
    const raw = JSON.parse(original) as { runs: TestRun[] };
    edit(raw);
    await writeFile(store.filePath, JSON.stringify(raw));
    await fn();
  } finally {
    await writeFile(store.filePath, original);
  }
}

describe('comparison export of a real ordered pair', () => {
  it(
    'seeds real runs: the same journey and step ids, one controlled change',
    () => {
      expect(runPass.status).toBe('passed');
      expect(runPass2.status).toBe('passed');
      expect(runFail.status).toBe('failed');
      expect(runFail.journey.id).toBe(runPass.journey.id);
      expect(runFail.steps.map((s) => s.stepId)).toEqual(
        runPass.steps.map((s) => s.stepId),
      );
    },
    T,
  );

  it(
    'preserves both ids, in order, in the record, HTML, Markdown and manifest',
    async () => {
      const record = await reports.generateComparison({
        runA: runPass.id,
        runB: runFail.id,
      });
      expect(record.kind).toBe('comparison');
      expect(record.runIds).toEqual([runPass.id, runFail.id]);
      expect(record.comparison?.runB.status).toBe('failed');
      expect(record.summary).toBeUndefined();
      const pkg = await readPackage(record.id);
      expect(pkg.names).toContain('index.html');
      expect(pkg.names).toContain('report.md');
      expect(pkg.names).toContain('manifest.json');
      expect(pkg.manifest.kind).toBe('comparison');
      expect(pkg.manifest.runs.A.id).toBe(runPass.id);
      expect(pkg.manifest.runs.B.id).toBe(runFail.id);
      for (const text of [pkg.html, pkg.md]) {
        expect(text).toContain(runPass.id);
        expect(text).toContain(runFail.id);
        expect(text.indexOf(runPass.id)).toBeLessThan(text.indexOf(runFail.id));
      }
      const detail = await reports.detail(record.id);
      const model = detail.comparisonModel as ComparisonReportModel;
      expect(detail.model).toBeNull();
      expect(model.comparison.a.id).toBe(runPass.id);
      expect(model.comparison.b.id).toBe(runFail.id);
      // The step outcomes agree in all three outputs.
      expect(pkg.html).toContain('Passed in A; failed in B.');
      expect(pkg.md).toContain('Passed in A; failed in B.');
      // Swapping the order is a different report with the roles exchanged.
      const swapped = await reports.generateComparison({
        runA: runFail.id,
        runB: runPass.id,
      });
      expect(swapped.id).not.toBe(record.id);
      expect((await readPackage(swapped.id)).manifest.runs.A.id).toBe(runFail.id);
      expect((await readPackage(record.id)).manifest.runs.A.id).toBe(runPass.id);
    },
    T,
  );

  it(
    'namespaces images by run role and maps run, step, artifact, phase and path exactly',
    async () => {
      const record = await reports.generateComparison({
        runA: runPass.id,
        runB: runPass2.id,
      });
      const pkg = await readPackage(record.id);
      const assets = pkg.names.filter((n) => n.startsWith('assets/'));
      expect(assets.length).toBe(6); // 3 steps x 2 runs, even though step ids are identical
      expect(assets.filter((n) => n.startsWith('assets/a-')).length).toBe(3);
      expect(assets.filter((n) => n.startsWith('assets/b-')).length).toBe(3);
      const byPath = new Map(pkg.manifest.evidence.map((e) => [e.path, e]));
      for (const asset of assets) {
        const entry = byPath.get(asset)!;
        const run = entry.role === 'A' ? runPass : runPass2;
        expect(entry.runId).toBe(run.id);
        const source = run.evidence!.screenshots.find((s) => s.id === entry.artifactId)!;
        expect(source.stepId).toBe(entry.stepId);
        expect(source.kind).toBe(entry.kind);
        // The packaged bytes are exactly the stored image of THAT run.
        const stored = await runner.artifacts.read(run.id, entry.artifactId);
        expect(Buffer.from(pkg.entries[asset]!).equals(stored)).toBe(true);
        // The HTML refers to it by the generated relative path only.
        expect(pkg.html).toContain(`src="${asset}"`);
        expect(pkg.md).toContain(`](${asset})`);
      }
      // No internal storage path leaks into the bundle.
      for (const text of [pkg.html, pkg.md, JSON.stringify(pkg.manifest)]) {
        expect(text).not.toContain(dir);
        expect(text).not.toMatch(/journeyledger\.json/);
      }
    },
    T,
  );

  it(
    'keeps interpretation honest: skipped scan is not zero, unknown stays unknown, no claims',
    async () => {
      const record = await reports.generateComparison({
        runA: runPass.id,
        runB: runFail.id,
      });
      const pkg = await readPackage(record.id);
      for (const raw of [pkg.html, pkg.md]) {
        const text = raw.replace(/\\/g, ''); // Markdown escapes punctuation with backslashes

        expect(text).toContain('No result (this is not zero findings)');
        expect(text).toContain('Scan skipped');
        expect(text).toContain('Counts are shown separately and not compared');
        expect(text).not.toContain('Recorded counts, compared');
        expect(text).toMatch(/not recorded|Never recorded|Unknown/i);
        expect(text).toContain('Task NOT complete');
        expect(text).toContain('the step was defined differently');
        // No invented numbers or verdicts.
        expect(text.replace(/<style>[\s\S]*?<\/style>/, '')).not.toMatch(
          /\d+(\.\d+)?\s?%/,
        );
        expect(text).not.toMatch(
          /\b(improved|improvement|faster|slower|resolved|new issue)\b/i,
        );
      }
      expect(pkg.html).toContain(
        'not evidence of a regression, an accessibility fix or a change in speed',
      );
      expect(pkg.html).not.toContain('<script');
      expect(pkg.html).not.toMatch(/<a [^>]*href="https?:/i);
    },
    T,
  );

  it(
    'compares counts only for compatible completed scans, and keeps violations and review separate',
    async () => {
      const record = await reports.generateComparison({
        runA: runPass.id,
        runB: runPass2.id,
      });
      const pkg = await readPackage(record.id);
      for (const text of [pkg.html, pkg.md]) {
        expect(text).toContain('Recorded counts, compared');
        expect(text).toContain('Rules with reported violations');
        expect(text).toContain('Rules with checks that need review');
      }
      expect(pkg.html).toContain(
        'Both runs saved the same address, viewport and step actions.',
      );
    },
    T,
  );

  it(
    'turns a missing image file into an explicit evidence gap, never another image',
    async () => {
      const shot = runPass2.evidence!.screenshots.find((s) => s.position === 2)!;
      const located = path.resolve(runner.artifacts.root, runPass2.id, `${shot.id}.png`);
      expect(
        await stat(located).then(
          () => true,
          () => false,
        ),
      ).toBe(true);
      const hidden = `${located}.hidden`;
      await rename(located, hidden);
      try {
        const record = await reports.generateComparison({
          runA: runPass.id,
          runB: runPass2.id,
        });
        expect(record.evidenceCoverage).toBe('incomplete');
        expect(record.warnings.join(' ')).toContain('B-S2');
        const pkg = await readPackage(record.id);
        expect(pkg.names.filter((n) => n.startsWith('assets/b-')).length).toBe(2);
        expect(pkg.html).toContain('Image file unavailable at export time');
        expect(pkg.md).toContain('Image file unavailable at export time');
        const gap = pkg.manifest.evidence.find((e) => e.ref === 'B-S2')!;
        expect(gap.state).toBe('file-missing');
        expect(gap.path).toBeNull();
        // The recorded run outcomes are unchanged by the gap.
        expect(pkg.manifest.runs.B.status).toBe('passed');
      } finally {
        await rename(hidden, located);
      }
    },
    T,
  );

  it(
    'rejects a reference to another run’s artifact as an integrity error',
    async () => {
      await withEditedStore(
        (raw) => {
          const b = raw.runs.find((r) => r.id === runPass2.id)!;
          b.evidence!.screenshots[0]!.runId = runPass.id;
        },
        async () => {
          await expect(
            reports.generateComparison({ runA: runPass.id, runB: runPass2.id }),
          ).rejects.toMatchObject({ status: 422, code: 'invalid_evidence' });
        },
      );
      await withEditedStore(
        (raw) => {
          const b = raw.runs.find((r) => r.id === runPass2.id)!;
          const a = raw.runs.find((r) => r.id === runPass.id)!;
          b.evidence!.screenshots[0]!.id = a.evidence!.screenshots[0]!.id; // same artifact in both
        },
        async () => {
          await expect(
            reports.generateComparison({ runA: runPass.id, runB: runPass2.id }),
          ).rejects.toMatchObject({ status: 422, code: 'invalid_evidence' });
        },
      );
    },
    T,
  );

  it(
    'rejects invalid, identical, active, missing and cross-journey pairs; nothing is published',
    async () => {
      const before = (await reports.list()).length;
      const bad = async (input: unknown, status: number, code: string) =>
        expect(reports.generateComparison(input)).rejects.toMatchObject({ status, code });
      await bad(null, 400, 'validation');
      await bad({ runA: runPass.id }, 400, 'validation');
      await bad({ runA: '../x', runB: runPass.id }, 400, 'validation');
      await bad({ runA: runPass.id, runB: runFail.id, html: '<b>' }, 400, 'validation');
      await bad({ runA: runPass.id, runB: runPass.id }, 400, 'same_run');
      await bad({ runA: runPass.id, runB: 'no-such-run' }, 404, 'run_not_found');
      await bad({ runA: runPass.id, runB: runOther.id }, 409, 'not_comparable');
      activeIds = new Set([runFail.id]);
      await bad({ runA: runPass.id, runB: runFail.id }, 409, 'run_active');
      activeIds = new Set();
      expect((await reports.list()).length).toBe(before);
    },
    T,
  );

  it(
    'never yields a ready download when packaging fails, and leaves no half-made report',
    async () => {
      const broken = new ReportManager({
        store,
        artifacts: runner.artifacts,
        writeFile: async (file, data) => {
          if (file.endsWith('package.zip')) throw new Error('disk full');
          await writeFile(file, data);
        },
      });
      const before = (await store.listReports()).length;
      await expect(
        broken.generateComparison({ runA: runPass.id, runB: runPass2.id }),
      ).rejects.toMatchObject({ status: 500, code: 'report_write_failed' });
      expect((await store.listReports()).length).toBe(before);
      const { readdir } = await import('node:fs/promises');
      const left = await readdir(reportRoot).catch(() => [] as string[]);
      expect(left.filter((n) => n.startsWith('.tmp-'))).toEqual([]);
    },
    T,
  );

  it(
    'leaves a finished report unchanged after later edits, new runs and another export',
    async () => {
      const record = await reports.generateComparison({
        runA: runPass.id,
        runB: runFail.id,
      });
      const zipBefore = await readFile(path.join(reportRoot, record.id, 'package.zip'));
      const j = await store.getJourney(runPass.journey.id);
      await store.updateJourney(j.id, {
        projectId: j.projectId,
        name: 'Renamed later',
        viewport: 'desktop',
        steps: j.steps,
      });
      await reports.generateComparison({ runA: runPass.id, runB: runFail.id });
      const zipAfter = await readFile(path.join(reportRoot, record.id, 'package.zip'));
      expect(zipAfter.equals(zipBefore)).toBe(true);
      expect((await readPackage(record.id)).html).toContain('Start task');
    },
    T,
  );

  it(
    'single-run export and download still work, and list entries keep their kind',
    async () => {
      const single = await reports.generate({ runId: runPass.id });
      expect(single.kind).toBeUndefined();
      expect(single.summary?.functional.status).toBe('passed');
      const file = await reports.file(single.id, 'package.zip');
      expect(file.contentType).toBe('application/zip');
      const cmp = await reports.generateComparison({
        runA: runPass.id,
        runB: runPass2.id,
      });
      const served = await reports.file(cmp.id, 'package.zip');
      expect(served.fileName).toContain('comparison');
      const listed = await reports.list();
      expect(listed.find((r) => r.id === single.id)?.kind).toBeUndefined();
      expect(listed.find((r) => r.id === cmp.id)?.kind).toBe('comparison');
      // A generated asset name is served; an arbitrary one is not.
      const anyAsset = (await readPackage(cmp.id)).names.find((n) =>
        n.startsWith('assets/a-'),
      )!;
      expect((await reports.file(cmp.id, anyAsset)).contentType).toBe('image/png');
      await expect(reports.file(cmp.id, 'assets/../model.json')).rejects.toBeTruthy();
    },
    T,
  );
});

describe('hostile stored text stays data in a comparison (edited COPIES of real runs)', () => {
  it(
    'HTML stays inert and Markdown keeps selectors and expected text intact',
    async () => {
      const nasty =
        '<script>alert(1)</script> "q" \'s\' `tick` | pipe\nnewline ``` fence';
      await withEditedStore(
        (raw) => {
          const copy = (source: TestRun, id: string): TestRun => {
            const c = structuredClone(source);
            c.id = id;
            delete c.evidence; // no images for these synthetic copies
            c.accessibility = undefined as never;
            delete (c as { accessibility?: unknown }).accessibility;
            return c;
          };
          const a = copy(runPass, 'synthetic-a');
          const b = copy(runFail, 'synthetic-b');
          for (const c of [a, b]) {
            c.project.name = nasty;
            c.journey.name = `<img src=x onerror=alert(1)> ${nasty}`;
          }
          b.steps[1]!.step = { ...b.steps[1]!.step, selector: nasty } as never;
          b.steps[1]!.message = nasty;
          raw.runs.push(a, b);
        },
        async () => {
          const record = await reports.generateComparison({
            runA: 'synthetic-a',
            runB: 'synthetic-b',
          });
          const pkg = await readPackage(record.id);
          expect(pkg.html).not.toContain('<script>alert');
          expect(pkg.html).not.toMatch(/<img src=x/i);
          expect(pkg.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
          expect(pkg.html).not.toMatch(/<[a-z][^>]*\son[a-z]+\s*=/i);
          const prose = pkg.md
            .replace(/^(`{3,})[^\n]*\n[\s\S]*?\n\1$/gm, '')
            .replace(/(`+) [^\n]*? \1/g, '');
          expect(prose).not.toContain('<script>');
          expect(prose).not.toMatch(/<[a-z]/i);
          // Every table row keeps its column count: a pipe or newline in data did not split it.
          const rows = pkg.md.split('\n').filter((l) => l.startsWith('| '));
          expect(rows.length).toBeGreaterThan(5);
          for (const line of rows) {
            const unescapedPipes = line.replace(/\\\|/g, '').match(/\|/g)?.length ?? 0;
            expect(unescapedPipes).toBeGreaterThanOrEqual(3);
          }
          expect(pkg.manifest.runs.A.id).toBe('synthetic-a');
          // A run with no screenshot evidence says so instead of showing an image.
          expect(pkg.html).toContain('was recorded without screenshot evidence');
        },
      );
    },
    T,
  );
});

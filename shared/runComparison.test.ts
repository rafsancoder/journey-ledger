import { describe, expect, it } from 'vitest';
import type { AccessibilityScan, ScanCounts } from './accessibility.ts';
import { ACCESSIBILITY_PROFILE } from './accessibility.ts';
import {
  alignSteps,
  compareRuns,
  evidenceForStep,
  outcomeOf,
  outcomeSentence,
  pairProblem,
  type StepRow,
} from './runComparison.ts';
import type { JourneyStep, StepStatus, TestRun } from './types.ts';

type StepDef = JourneyStep extends infer S
  ? S extends unknown
    ? Omit<S, 'id'>
    : never
  : never;

const STEPS: StepDef[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: '#go' },
  { type: 'assert-text', selector: '#status', expectedText: 'Done' },
];

function makeRun(
  id: string,
  statuses: StepStatus[] = ['passed', 'passed', 'passed'],
  all: Partial<Omit<TestRun, 'steps'>> & { steps?: StepDef[]; stepIds?: string[] } = {},
): TestRun {
  const { steps: stepDefs, stepIds, ...overrides } = all;
  const steps = stepDefs ?? STEPS;
  const ids = stepIds ?? steps.map((_, i) => `s${i + 1}`);
  const status = overrides.status ?? (statuses.includes('failed') ? 'failed' : 'passed');
  const run: TestRun = {
    id,
    projectId: 'p1',
    journeyId: 'j1',
    project: {
      id: 'p1',
      name: 'Demo',
      baseUrl: 'http://127.0.0.1:4180',
      createdAt: 't',
      updatedAt: 't',
    },
    journey: {
      id: 'j1',
      projectId: 'p1',
      name: 'Start task',
      viewport: 'desktop',
      steps: steps.map((s, i) => ({ ...s, id: ids[i] as string })) as never,
      createdAt: 't',
      updatedAt: 't',
    },
    viewport: 'desktop',
    viewportSize: { width: 1280, height: 800 },
    status,
    startedAt: '2026-12-16T10:00:00.000Z',
    finishedAt: '2026-12-16T10:00:02.000Z',
    durationMs: 2000,
    steps: steps.map((s, i) => ({
      stepId: ids[i] as string,
      position: i + 1,
      step: { ...s, id: ids[i] as string } as JourneyStep,
      status: statuses[i] ?? 'pending',
    })),
    notes: [],
    ...overrides,
  } as TestRun;
  return run;
}

const counts = (over: Partial<ScanCounts> = {}): ScanCounts => ({
  violationRules: 1,
  violationNodeEntries: 2,
  violationUniqueTargets: 2,
  needsReviewRules: 0,
  needsReviewNodeEntries: 0,
  needsReviewUniqueTargets: 0,
  passedRules: 30,
  inapplicableRules: 20,
  omittedNodeEntries: 0,
  ...over,
});

function scan(
  runId: string,
  over: Partial<AccessibilityScan> = {},
  c: Partial<ScanCounts> = {},
): AccessibilityScan {
  return {
    id: `scan-${runId}`,
    runId,
    status: 'completed',
    engine: { name: 'axe-core', version: '4.14.1' },
    profile: {
      id: ACCESSIBILITY_PROFILE.id,
      label: ACCESSIBILITY_PROFILE.label,
      tags: [...ACCESSIBILITY_PROFILE.tags],
      unsupportedTags: [],
      scope: 'main-document',
      iframes: false,
      exclusions: [],
      timeBudgetMs: 10_000,
    },
    viewport: { name: 'desktop', width: 1280, height: 800 },
    checkpoint: { kind: 'final-step', stepId: 's3', position: 3 },
    results: {
      violations: [],
      needsReview: [],
      passes: [],
      inapplicable: [],
      counts: counts(c),
    },
    ...over,
  };
}

const rows = (a: TestRun, b: TestRun): StepRow[] => {
  const al = alignSteps(a, b);
  if (!al.reliable) throw new Error('not aligned');
  return al.rows;
};

describe('pairProblem', () => {
  const run = (id: string, over = {}) => ({
    id,
    status: 'passed' as const,
    projectId: 'p1',
    journeyId: 'j1',
    ...over,
  });
  it('accepts two distinct terminal runs of one journey, whatever their outcome', () => {
    for (const status of ['passed', 'failed', 'error', 'interrupted'] as const) {
      expect(pairProblem(run('a'), run('b', { status }))).toBeNull();
    }
  });
  it('names each reason it refuses', () => {
    expect(pairProblem(run('a'), run('a'))?.code).toBe('same-run');
    expect(pairProblem(run('a', { status: 'running' }), run('b'))?.message).toMatch(
      /Run A is still running/,
    );
    expect(pairProblem(run('a'), run('b', { status: 'running' }))?.message).toMatch(
      /Run B is still running/,
    );
    expect(pairProblem(run('a'), run('b', { projectId: 'p2' }))?.code).toBe(
      'different-project',
    );
    expect(pairProblem(run('a'), run('b', { journeyId: 'j2' }))?.code).toBe(
      'different-journey',
    );
  });
});

describe('step alignment', () => {
  it('matches steps by id and reports "passed in A; failed in B" without a cause', () => {
    const a = makeRun('a');
    const b = makeRun('b', ['passed', 'passed', 'failed']);
    const r = rows(a, b);
    expect(r.map((x) => x.kind)).toEqual(['matching', 'matching', 'matching']);
    expect(r[2]).toMatchObject({
      aOutcome: 'passed',
      bOutcome: 'failed',
      outcomesDiffer: true,
    });
    expect(outcomeSentence(r[2] as StepRow)).toBe('Passed in A; failed in B.');
    expect(outcomeSentence(r[0] as StepRow)).toBe('Passed in both runs.');
    expect(r[2]?.cautionDefinitionChanged).toBe(false);
  });

  it('a matching id does not prove the definition is unchanged', () => {
    const a = makeRun('a');
    const changed: StepDef[] = [
      STEPS[0]!,
      STEPS[1]!,
      { type: 'assert-text', selector: '#status', expectedText: 'Task complete' },
    ];
    const b = makeRun('b', ['passed', 'passed', 'failed'], { steps: changed });
    const r = rows(a, b);
    expect(r[2]?.kind).toBe('changed');
    expect(r[2]?.definitionChanges[0]).toMatch(
      /expected text changed from "Done" to "Task complete"/,
    );
    expect(r[2]?.cautionDefinitionChanged).toBe(true);
    const out = compareRuns(a, b);
    expect(out.definition.execution).toBe('different');
  });

  it("detects a reordered step, steps in only one run, and keeps each run's position", () => {
    const a = makeRun('a');
    // Run B: same ids, steps 2 and 3 swapped, plus an extra step that A does not have.
    const swapped: StepDef[] = [
      STEPS[0]!,
      STEPS[2]!,
      STEPS[1]!,
      { type: 'click', selector: '#extra' },
    ];
    const b = makeRun('b', ['passed', 'passed', 'passed', 'passed'], {
      steps: swapped,
      stepIds: ['s1', 's3', 's2', 's4'],
    });
    const r = rows(a, b);
    expect(r.map((x) => [x.stepId, x.kind])).toEqual([
      ['s1', 'matching'],
      ['s2', 'reordered'],
      ['s3', 'reordered'],
      ['s4', 'only-b'],
    ]);
    expect(r[1]).toMatchObject({ positionA: 2, positionB: 3 });
    expect(r[3]).toMatchObject({ aOutcome: 'absent', bOutcome: 'passed' });
    expect(outcomeSentence(r[3] as StepRow)).toBe('Only in Run B. Not present in Run A.');
    // A step removed in B is "only in A", not "skipped".
    const onlyA = rows(b, a).find((x) => x.stepId === 's4');
    expect(onlyA?.kind).toBe('only-a');
    expect(onlyA?.bOutcome).toBe('absent');
  });

  it('keeps absent, skipped, not-reached and unavailable apart', () => {
    const a = makeRun('a', ['passed', 'failed', 'skipped']);
    const b = makeRun('b', ['passed', 'pending', 'running']);
    const r = rows(a, b);
    expect(r[1]).toMatchObject({ aOutcome: 'failed', bOutcome: 'not-reached' });
    expect(r[2]).toMatchObject({ aOutcome: 'skipped', bOutcome: 'unavailable' });
    expect(outcomeOf(null)).toBe('absent');
    expect(new Set(['absent', 'skipped', 'not-reached', 'unavailable']).size).toBe(4);
  });

  it('refuses to align when step ids cannot be trusted', () => {
    const a = makeRun('a');
    const dup = makeRun('b', ['passed', 'passed', 'passed'], {
      stepIds: ['s1', 's1', 's3'],
    });
    const al = alignSteps(a, dup);
    expect(al.reliable).toBe(false);
    if (!al.reliable)
      expect(al.reason).toMatch(/In Run B the step id "s1" appears twice/);
    const empty = makeRun('c', ['passed', 'passed', 'passed'], {
      stepIds: ['s1', '', 's3'],
    });
    expect(alignSteps(a, empty).reliable).toBe(false);
  });
});

describe('screenshots and context', () => {
  it('reports exactly what is recorded for a step and never substitutes', () => {
    const old = makeRun('a');
    expect(evidenceForStep(old, 's1')).toEqual({ state: 'no-evidence-record' });
    const withEvidence = makeRun('b', undefined, {
      evidence: {
        environment: {} as never,
        screenshots: [
          {
            id: 'x1',
            runId: 'b',
            stepId: 's1',
            position: 1,
            kind: 'after-step',
            status: 'captured',
            capturedAt: 't',
          },
          {
            id: 'x2',
            runId: 'other',
            stepId: 's2',
            position: 2,
            kind: 'after-step',
            status: 'captured',
            capturedAt: 't',
          },
        ],
      },
    });
    expect(evidenceForStep(withEvidence, 's1')).toMatchObject({ state: 'records' });
    // A record that belongs to another run is not used, and a step without one says so.
    expect(evidenceForStep(withEvidence, 's2')).toEqual({ state: 'none-recorded' });
  });

  it('marks context unknown when a field is missing in either run, even if missing in both', () => {
    const a = makeRun('a');
    const b = makeRun('b');
    const c = compareRuns(a, b).context;
    expect(c.fields.find((f) => f.key === 'viewport')?.agreement).toBe('same');
    expect(c.fields.find((f) => f.key === 'browser')?.agreement).toBe('unknown');
    expect(c.fields.find((f) => f.key === 'targetRevision')?.agreement).toBe('unknown');
    expect(c.screenshots).toBe('unknown');
  });

  it('reports a different browser version as different and a different mobile viewport', () => {
    const env = (version: string) => ({
      viewport: { name: 'desktop' as const, width: 1280, height: 800 },
      deviceScaleFactor: 1,
      settings: {
        format: 'png',
        scope: 'viewport',
        scale: 'css',
        caret: 'hide',
        animations: 'allow',
        timeoutMs: 3000,
      } as never,
      browserName: 'chromium',
      browserVersion: version,
      playwrightVersion: '1.66.0',
      os: 'win32',
      locale: 'en-US',
      timezoneId: 'UTC',
      colorScheme: 'light',
      targetRevision: 'unknown' as const,
    });
    const a = makeRun('a', undefined, {
      evidence: { environment: env('160.0'), screenshots: [] },
    });
    const b = makeRun('b', undefined, {
      evidence: { environment: env('161.0'), screenshots: [] },
    });
    const c = compareRuns(a, b).context;
    expect(c.fields.find((f) => f.key === 'browser')).toMatchObject({
      agreement: 'different',
      a: 'chromium 160.0',
      b: 'chromium 161.0',
    });
    expect(c.screenshots).toBe('different');
    const same = compareRuns(
      a,
      makeRun('c', undefined, {
        evidence: { environment: env('160.0'), screenshots: [] },
      }),
    ).context;
    expect(same.screenshots).toBe('same');
  });

  it('shows durations as recorded numbers only', () => {
    const out = compareRuns(makeRun('a'), makeRun('b', undefined, { durationMs: 900 }));
    expect([out.a.durationMs, out.b.durationMs]).toEqual([2000, 900]);
    expect(JSON.stringify(out)).not.toMatch(/faster|slower|improv/i);
  });
});

describe('accessibility', () => {
  it('a run without a scan is "not scanned", never zero findings', () => {
    const out = compareRuns(
      makeRun('a'),
      makeRun('b', undefined, { accessibility: scan('b') }),
    ).accessibility;
    expect(out.a).toMatchObject({ state: 'not-scanned', counts: null });
    expect(out.b.counts?.violationRules).toBe(1);
    expect(out.comparable).toBe(false);
    expect(out.deltas).toEqual([]);
    expect(out.reasons.join(' ')).toMatch(/Run A was not scanned.*not zero findings/);
  });

  it('a scan that did not complete has no counts and blocks comparison', () => {
    const timedOut = scan('a', { status: 'timeout', reason: 'took too long' });
    delete (timedOut as { results?: unknown }).results;
    const out = compareRuns(
      makeRun('a', undefined, { accessibility: timedOut }),
      makeRun('b', undefined, { accessibility: scan('b') }),
    ).accessibility;
    expect(out.a).toMatchObject({
      state: 'not-completed',
      status: 'timeout',
      counts: null,
    });
    expect(out.comparable).toBe(false);
    expect(out.reasons[0]).toMatch(/did not complete \(timeout: took too long\)/);
  });

  it('derives differences only for compatible completed scans, without saying "fixed"', () => {
    const a = makeRun('a', undefined, {
      accessibility: scan('a', {}, { violationRules: 3, violationNodeEntries: 5 }),
    });
    const b = makeRun('b', undefined, {
      accessibility: scan('b', {}, { violationRules: 1, violationNodeEntries: 1 }),
    });
    const out = compareRuns(a, b).accessibility;
    expect(out.comparable).toBe(true);
    expect(out.deltas[0]).toEqual({
      label: 'Rules with reported violations',
      a: 3,
      b: 1,
      difference: -2,
    });
    expect(JSON.stringify(out)).not.toMatch(/fixed|resolved|new issue/i);
  });

  it.each([
    ['engine version', { engine: { name: 'axe-core' as const, version: '4.15.0' } }],
    [
      'rule profile',
      { profile: { ...scan('x').profile, id: 'other', tags: ['wcag2a'] } },
    ],
    ['viewport', { viewport: { name: 'mobile' as const, width: 390, height: 844 } }],
    [
      'checkpoint step',
      { checkpoint: { kind: 'final-step' as const, stepId: 's2', position: 2 } },
    ],
  ])('suppresses derived counts when the %s differs', (_label, over) => {
    const a = makeRun('a', undefined, { accessibility: scan('a') });
    const b = makeRun('b', undefined, { accessibility: scan('b', over) });
    const out = compareRuns(a, b).accessibility;
    expect(out.comparable).toBe(false);
    expect(out.deltas).toEqual([]);
    expect(out.a.counts).not.toBeNull(); // each recorded summary is still shown independently
    expect(out.b.counts).not.toBeNull();
  });

  it('suppresses derived counts when the journey definitions differ', () => {
    const changed: StepDef[] = [
      STEPS[0]!,
      STEPS[1]!,
      { type: 'assert-text', selector: '#status', expectedText: 'X' },
    ];
    const a = makeRun('a', undefined, { accessibility: scan('a') });
    const b = makeRun('b', undefined, { steps: changed, accessibility: scan('b') });
    expect(compareRuns(a, b).accessibility.comparable).toBe(false);
  });

  it('does not derive entry-count differences from truncated findings, only rule counts', () => {
    const a = makeRun('a', undefined, {
      accessibility: scan('a', {}, { omittedNodeEntries: 4 }),
    });
    const b = makeRun('b', undefined, { accessibility: scan('b') });
    const out = compareRuns(a, b).accessibility;
    expect(out.comparable).toBe(true);
    expect(out.deltas.map((d) => d.label)).toEqual([
      'Rules with reported violations',
      'Rules with checks that need review',
    ]);
    expect(out.reasons.join(' ')).toMatch(/did not keep every finding entry/);
  });
});

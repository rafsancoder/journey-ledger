/**
 * Comparing two saved runs of one journey (Day 16). Pure functions only: no network, no storage,
 * no clock. Everything here reads the two runs' own SAVED records (their journey and project
 * snapshots, step results, screenshot records and scan records) and nothing else. It never uses
 * the journey as it is edited now, an active baseline, current settings or the repository.
 *
 * What this can establish: which recorded outcomes differ, and whether the recorded definitions and
 * contexts were the same, different, or unknown. What it cannot: why something differs. A difference
 * between two runs is not by itself a regression, a fix or a performance change.
 *
 * Kept free of runtime-only constructs (no enums, no parameter properties) so the server could run
 * it with Node's type stripping too.
 */
import type { AccessibilityScan, ScanCounts, ScanStatus } from './accessibility.ts';
import type {
  JourneyStep,
  RunError,
  RunStatus,
  RunSummary,
  ScreenshotRecord,
  StepResult,
  StepStatus,
  TestRun,
} from './types.ts';
import { canonicalDefinition } from './visual.ts';

// ------------------------------------------------------------------------------ eligibility

type PairRun = Pick<RunSummary, 'id' | 'status' | 'projectId' | 'journeyId'>;

/** A run that has finished in some way. Only `running` is not terminal. */
export const isTerminalRun = (status: RunStatus): boolean => status !== 'running';

export type PairProblemCode =
  'same-run' | 'not-terminal' | 'different-project' | 'different-journey';

export interface PairProblem {
  code: PairProblemCode;
  message: string;
}

/**
 * Why two runs cannot be compared, or `null` when they can: two distinct runs of the same
 * project and the same saved journey, both with a terminal state. An imported copy has a new
 * journey id, so it is never in the same journey as its source.
 */
export function pairProblem(a: PairRun, b: PairRun): PairProblem | null {
  if (a.id === b.id) {
    return {
      code: 'same-run',
      message: 'Run A and Run B are the same run. Choose two different runs.',
    };
  }
  for (const [label, run] of [
    ['A', a],
    ['B', b],
  ] as const) {
    if (!isTerminalRun(run.status)) {
      return {
        code: 'not-terminal',
        message: `Run ${label} is still running. Compare it after it has finished.`,
      };
    }
  }
  if (a.projectId !== b.projectId) {
    return {
      code: 'different-project',
      message:
        'These runs belong to different projects. Only runs of one project can be compared.',
    };
  }
  if (a.journeyId !== b.journeyId) {
    return {
      code: 'different-journey',
      message:
        'These runs belong to different saved journeys. A journey imported from a file is a new journey, so it is not compared with its source.',
    };
  }
  return null;
}

// -------------------------------------------------------------------------------- vocabulary

/** What happened to one step in one run, including "was not there" and "cannot tell". */
export type StepOutcome =
  'passed' | 'failed' | 'skipped' | 'not-reached' | 'unavailable' | 'absent';

export const OUTCOME_LABELS: Record<StepOutcome, string> = {
  passed: 'Passed',
  failed: 'Failed',
  skipped: 'Skipped',
  'not-reached': 'Not reached',
  unavailable: 'Outcome unavailable',
  absent: 'Not present in this run',
};

export function outcomeOf(step: StepResult | null): StepOutcome {
  if (step === null) return 'absent';
  const status: StepStatus = step.status;
  switch (status) {
    case 'passed':
      return 'passed';
    case 'failed':
      return 'failed';
    case 'skipped':
      return 'skipped';
    case 'pending':
      return 'not-reached'; // in a finished run: the run ended before this step
    default:
      return 'unavailable'; // `running` cannot be a final outcome
  }
}

/** A readable one-line label for a step's recorded action. Plain text. */
export function describeStep(step: JourneyStep): string {
  switch (step.type) {
    case 'navigate':
      return `Go to ${step.path}`;
    case 'click':
      return `Click ${step.selector}`;
    case 'assert-text':
      return `Check ${step.selector} contains "${step.expectedText}"`;
  }
}

/** Unknown stays unknown: two missing values are not "the same". */
export type Agreement = 'same' | 'different' | 'unknown';

function agree(a: string | null, b: string | null): Agreement {
  if (a === null || b === null) return 'unknown';
  return a === b ? 'same' : 'different';
}

// ------------------------------------------------------------------------------ run summary

export interface RunFacts {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  /** A recorded observation of this one run. */
  durationMs: number | null;
  viewport: string;
  viewportSize: { width: number; height: number };
  stepCount: number;
  passedSteps: number;
  failedSteps: number;
  skippedSteps: number;
  notReachedSteps: number;
  failedStepPosition: number | null;
  error: RunError | null;
  journeyName: string;
  projectName: string;
  baseUrl: string;
}

function factsOf(run: TestRun): RunFacts {
  const count = (s: StepStatus) => run.steps.filter((x) => x.status === s).length;
  const failed = run.steps.find((s) => s.status === 'failed');
  return {
    id: run.id,
    status: run.status,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt ?? null,
    durationMs: run.durationMs ?? null,
    viewport: run.viewport,
    viewportSize: run.viewportSize,
    stepCount: run.steps.length,
    passedSteps: count('passed'),
    failedSteps: count('failed'),
    skippedSteps: count('skipped'),
    notReachedSteps: count('pending'),
    failedStepPosition: failed ? failed.position : null,
    error: run.error ?? null,
    journeyName: run.journey.name,
    projectName: run.project.name,
    baseUrl: run.project.baseUrl,
  };
}

// ------------------------------------------------------------------------------- definition

export interface DefinitionComparison {
  /** Whether the saved EXECUTABLE definitions (address, viewport, step actions in order) are equal. */
  execution: 'same' | 'different';
  /** Readable differences that are part of what the browser is told to do. */
  differences: string[];
  /** Differences that do not change what the browser does (names, descriptions). */
  informational: string[];
  /** The same canonical text the visual-baseline matching uses (see shared/visual.ts). */
  canonicalA: string;
  canonicalB: string;
}

function compareDefinitions(a: TestRun, b: TestRun): DefinitionComparison {
  const canonicalA = canonicalDefinition(a.project, a.journey);
  const canonicalB = canonicalDefinition(b.project, b.journey);
  const differences: string[] = [];
  if (a.project.baseUrl !== b.project.baseUrl) {
    differences.push(
      `The project's address was "${a.project.baseUrl}" in Run A and "${b.project.baseUrl}" in Run B.`,
    );
  }
  if (a.journey.viewport !== b.journey.viewport) {
    differences.push(
      `The journey's viewport was ${a.journey.viewport} in Run A and ${b.journey.viewport} in Run B.`,
    );
  }
  if (a.journey.steps.length !== b.journey.steps.length) {
    differences.push(
      `The journey had ${a.journey.steps.length} steps in Run A and ${b.journey.steps.length} in Run B.`,
    );
  }
  const informational: string[] = [];
  if (a.journey.name !== b.journey.name) {
    informational.push(
      `The journey name was "${a.journey.name}" in Run A and "${b.journey.name}" in Run B.`,
    );
  }
  if ((a.journey.description ?? '') !== (b.journey.description ?? '')) {
    informational.push('The journey description differs.');
  }
  return {
    execution: canonicalA === canonicalB ? 'same' : 'different',
    differences,
    informational,
    canonicalA,
    canonicalB,
  };
}

// ---------------------------------------------------------------------------------- context

export interface ContextField {
  key: string;
  label: string;
  a: string | null;
  b: string | null;
  agreement: Agreement;
  /** Whether a difference here can change how screenshots look. Provenance fields do not decide it. */
  affectsScreenshots: boolean;
}

export interface ContextComparison {
  fields: ContextField[];
  /** Overall for fields that can affect how screenshots look. */
  screenshots: Agreement;
}

const text = (value: string | number | undefined): string | null =>
  value === undefined || value === '' ? null : String(value);

function contextOf(run: TestRun) {
  const env = run.evidence?.environment;
  const s = env?.settings;
  return {
    viewport: `${run.viewport} ${run.viewportSize.width}×${run.viewportSize.height}`,
    deviceScaleFactor: text(env?.deviceScaleFactor),
    settings: s
      ? `${s.format}, ${s.scope}, scale ${s.scale}, caret ${s.caret}, animations ${s.animations}`
      : null,
    browser: env
      ? env.browserVersion
        ? `${env.browserName} ${env.browserVersion}`
        : null // a name without a version is not enough to call two browsers the same
      : null,
    playwright: text(env?.playwrightVersion),
    os: text(env?.os),
    locale: text(env?.locale),
    timezone: text(env?.timezoneId),
    colorScheme: text(env?.colorScheme),
    journeyLedgerRevision: text(env?.journeyLedgerRevision),
  };
}

function compareContext(a: TestRun, b: TestRun): ContextComparison {
  const ca = contextOf(a);
  const cb = contextOf(b);
  const defs: { key: keyof typeof ca; label: string; affects: boolean }[] = [
    { key: 'viewport', label: 'Viewport', affects: true },
    { key: 'deviceScaleFactor', label: 'Device scale factor', affects: true },
    { key: 'settings', label: 'Screenshot settings', affects: true },
    { key: 'browser', label: 'Browser and version', affects: true },
    { key: 'playwright', label: 'Playwright version', affects: true },
    { key: 'os', label: 'Operating system', affects: true },
    { key: 'locale', label: 'Locale', affects: true },
    { key: 'timezone', label: 'Time zone', affects: true },
    { key: 'colorScheme', label: 'Colour scheme', affects: true },
    { key: 'journeyLedgerRevision', label: 'JourneyLedger revision', affects: false },
  ];
  const fields: ContextField[] = defs.map((d) => ({
    key: d.key,
    label: d.label,
    a: ca[d.key],
    b: cb[d.key],
    agreement: agree(ca[d.key], cb[d.key]),
    affectsScreenshots: d.affects,
  }));
  // The tested application's revision is never recorded (see CaptureEnvironment.targetRevision),
  // so it is always unknown here. A change in the application is the usual reason to compare.
  fields.push({
    key: 'targetRevision',
    label: 'Tested application version',
    a: null,
    b: null,
    agreement: 'unknown',
    affectsScreenshots: false,
  });
  const deciding = fields.filter((f) => f.affectsScreenshots);
  const screenshots: Agreement = deciding.some((f) => f.agreement === 'different')
    ? 'different'
    : deciding.some((f) => f.agreement === 'unknown')
      ? 'unknown'
      : 'same';
  return { fields, screenshots };
}

// ------------------------------------------------------------------------------------- steps

export type StepKind = 'matching' | 'changed' | 'reordered' | 'only-a' | 'only-b';

export interface StepRow {
  stepId: string;
  kind: StepKind;
  a: StepResult | null;
  b: StepResult | null;
  aOutcome: StepOutcome;
  bOutcome: StepOutcome;
  /** True when both runs have the step and the recorded outcomes are not the same. */
  outcomesDiffer: boolean;
  /** The recorded action, from Run B when present, else Run A. */
  label: string;
  /** What changed in the step's definition (empty when the same or when only one run has it). */
  definitionChanges: string[];
  positionA: number | null;
  positionB: number | null;
  /** Outcomes differ AND the definition differs: the outcomes are not like for like. */
  cautionDefinitionChanged: boolean;
}

export type Alignment =
  { reliable: true; rows: StepRow[] } | { reliable: false; reason: string };

function diffStep(a: JourneyStep, b: JourneyStep): string[] {
  if (a.type !== b.type) return [`The action changed from "${a.type}" to "${b.type}".`];
  const out: string[] = [];
  if (a.type === 'navigate' && b.type === 'navigate' && a.path !== b.path) {
    out.push(`The path changed from "${a.path}" to "${b.path}".`);
  }
  if (a.type !== 'navigate' && b.type !== 'navigate' && a.selector !== b.selector) {
    out.push(`The selector changed from "${a.selector}" to "${b.selector}".`);
  }
  if (
    a.type === 'assert-text' &&
    b.type === 'assert-text' &&
    a.expectedText !== b.expectedText
  ) {
    out.push(
      `The expected text changed from "${a.expectedText}" to "${b.expectedText}".`,
    );
  }
  return out;
}

function duplicateOrEmptyIds(run: TestRun): string | null {
  const seen = new Set<string>();
  for (const step of run.steps) {
    if (typeof step.stepId !== 'string' || step.stepId === '') return 'a step has no id';
    if (seen.has(step.stepId)) return `the step id "${step.stepId}" appears twice`;
    seen.add(step.stepId);
  }
  return null;
}

/**
 * Align steps by their stable ids from the two saved snapshots, never by array position or name.
 * A matching id is not taken as proof that the step is unchanged: the recorded action and its
 * execution fields are compared too. If ids cannot be trusted the lists are not aligned at all.
 */
export function alignSteps(a: TestRun, b: TestRun): Alignment {
  const problemA = duplicateOrEmptyIds(a);
  const problemB = duplicateOrEmptyIds(b);
  if (problemA !== null || problemB !== null) {
    const reason = [
      problemA === null ? null : `In Run A ${problemA}.`,
      problemB === null ? null : `In Run B ${problemB}.`,
    ]
      .filter((x) => x !== null)
      .join(' ');
    return {
      reliable: false,
      reason: `Steps cannot be matched reliably between the runs: ${reason}`,
    };
  }
  const byIdA = new Map(a.steps.map((s) => [s.stepId, s]));
  const byIdB = new Map(b.steps.map((s) => [s.stepId, s]));
  const order: string[] = [...a.steps.map((s) => s.stepId)];
  for (const s of b.steps) if (!byIdA.has(s.stepId)) order.push(s.stepId);

  const rows: StepRow[] = order.map((stepId) => {
    const sa = byIdA.get(stepId) ?? null;
    const sb = byIdB.get(stepId) ?? null;
    const aOutcome = outcomeOf(sa);
    const bOutcome = outcomeOf(sb);
    const definitionChanges = sa && sb ? diffStep(sa.step, sb.step) : [];
    const positionChanged = sa !== null && sb !== null && sa.position !== sb.position;
    const kind: StepKind = !sb
      ? 'only-a'
      : !sa
        ? 'only-b'
        : definitionChanges.length > 0
          ? 'changed'
          : positionChanged
            ? 'reordered'
            : 'matching';
    const outcomesDiffer = sa !== null && sb !== null && aOutcome !== bOutcome;
    return {
      stepId,
      kind,
      a: sa,
      b: sb,
      aOutcome,
      bOutcome,
      outcomesDiffer,
      label: describeStep((sb ?? (sa as StepResult)).step),
      definitionChanges,
      positionA: sa ? sa.position : null,
      positionB: sb ? sb.position : null,
      cautionDefinitionChanged: outcomesDiffer && definitionChanges.length > 0,
    };
  });
  return { reliable: true, rows };
}

/** "Passed in A; failed in B" without saying why. */
export function outcomeSentence(row: StepRow): string {
  const word = (o: StepOutcome) => OUTCOME_LABELS[o].toLowerCase();
  if (row.kind === 'only-a') return 'Only in Run A. Not present in Run B.';
  if (row.kind === 'only-b') return 'Only in Run B. Not present in Run A.';
  if (row.aOutcome === row.bOutcome)
    return `${OUTCOME_LABELS[row.aOutcome]} in both runs.`;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(word(row.aOutcome))} in A; ${word(row.bOutcome)} in B.`;
}

// -------------------------------------------------------------------------------- screenshots

export type StepEvidenceView =
  | { state: 'no-evidence-record' } // an older run, never meant to have screenshots
  | { state: 'none-recorded' } // the run has evidence, but nothing was recorded for this step
  | { state: 'records'; records: ScreenshotRecord[] };

export function evidenceForStep(run: TestRun, stepId: string): StepEvidenceView {
  if (!run.evidence) return { state: 'no-evidence-record' };
  const records = run.evidence.screenshots.filter(
    (s) => s.stepId === stepId && s.runId === run.id,
  );
  return records.length === 0
    ? { state: 'none-recorded' }
    : { state: 'records', records };
}

// ------------------------------------------------------------------------------ accessibility

export interface ScanFacts {
  /** `not-scanned`: no scan record at all. Never "zero findings". */
  state: 'not-scanned' | 'in-progress' | 'completed' | 'not-completed';
  status: ScanStatus | null;
  reason: string | null;
  counts: ScanCounts | null;
  engine: string | null;
  profileId: string | null;
  checkpointPosition: number | null;
}

function scanFacts(scan: AccessibilityScan | undefined): ScanFacts {
  if (!scan) {
    return {
      state: 'not-scanned',
      status: null,
      reason: null,
      counts: null,
      engine: null,
      profileId: null,
      checkpointPosition: null,
    };
  }
  const state: ScanFacts['state'] =
    scan.status === 'completed' && scan.results
      ? 'completed'
      : scan.status === 'pending' || scan.status === 'running'
        ? 'in-progress'
        : 'not-completed';
  return {
    state,
    status: scan.status,
    reason: scan.reason ?? null,
    counts: scan.results?.counts ?? null,
    engine: `${scan.engine.name} ${scan.engine.version}`,
    profileId: scan.profile.id,
    checkpointPosition: scan.checkpoint?.position ?? null,
  };
}

export interface CountDelta {
  label: string;
  a: number;
  b: number;
  /** b - a. Reported as a difference between two recorded numbers, nothing more. */
  difference: number;
}

export interface AccessibilityComparison {
  a: ScanFacts;
  b: ScanFacts;
  /** Whether the two recorded summaries may be set side by side as numbers. */
  comparable: boolean;
  /** Why not (when `comparable` is false), or caveats that apply (when true). */
  reasons: string[];
  /** Only present when `comparable`. */
  deltas: CountDelta[];
}

const sameSet = (x: readonly string[], y: readonly string[]) =>
  JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());

function compareAccessibility(
  a: TestRun,
  b: TestRun,
  definition: DefinitionComparison,
): AccessibilityComparison {
  const fa = scanFacts(a.accessibility);
  const fb = scanFacts(b.accessibility);
  const base = { a: fa, b: fb, deltas: [] as CountDelta[] };
  const reasons: string[] = [];

  for (const [label, f] of [
    ['A', fa],
    ['B', fb],
  ] as const) {
    if (f.state === 'not-scanned') {
      reasons.push(
        `Run ${label} was not scanned, so it has no accessibility result (this is not zero findings).`,
      );
    } else if (f.state === 'in-progress') {
      reasons.push(`Run ${label}'s scan has no final result.`);
    } else if (f.state === 'not-completed') {
      reasons.push(
        `Run ${label}'s scan did not complete (${f.status}${f.reason ? `: ${f.reason}` : ''}), so no counts are available.`,
      );
    }
  }
  const sa = a.accessibility;
  const sb = b.accessibility;
  if (fa.state !== 'completed' || fb.state !== 'completed' || !sa || !sb) {
    return { ...base, comparable: false, reasons };
  }

  if (sa.engine.name !== sb.engine.name || sa.engine.version !== sb.engine.version) {
    reasons.push(
      `The scan engine differs (${fa.engine} and ${fb.engine}); rule sets and results can differ between engine versions.`,
    );
  }
  const pa = sa.profile;
  const pb = sb.profile;
  if (
    pa.id !== pb.id ||
    !sameSet(pa.tags, pb.tags) ||
    !sameSet(pa.unsupportedTags, pb.unsupportedTags) ||
    pa.scope !== pb.scope ||
    pa.iframes !== pb.iframes ||
    !sameSet(pa.exclusions, pb.exclusions)
  ) {
    reasons.push('The rule profile or scan scope differs between the two scans.');
  }
  if (
    sa.viewport.name !== sb.viewport.name ||
    sa.viewport.width !== sb.viewport.width ||
    sa.viewport.height !== sb.viewport.height
  ) {
    reasons.push('The scans used different viewports.');
  }
  if (!sa.checkpoint || !sb.checkpoint) {
    reasons.push('Which journey step each scan belongs to is not recorded.');
  } else if (sa.checkpoint.stepId !== sb.checkpoint.stepId) {
    reasons.push('The scans were taken after different journey steps.');
  }
  if (definition.execution === 'different') {
    reasons.push(
      'The journeys were defined differently in the two runs, so the scanned page state may not be the same.',
    );
  }
  if (reasons.length > 0) return { ...base, comparable: false, reasons };

  const ra = sa.results as NonNullable<typeof sa.results>;
  const rb = sb.results as NonNullable<typeof sb.results>;
  const deltas: CountDelta[] = [
    {
      label: 'Rules with reported violations',
      a: ra.counts.violationRules,
      b: rb.counts.violationRules,
      difference: rb.counts.violationRules - ra.counts.violationRules,
    },
    {
      label: 'Rules with checks that need review',
      a: ra.counts.needsReviewRules,
      b: rb.counts.needsReviewRules,
      difference: rb.counts.needsReviewRules - ra.counts.needsReviewRules,
    },
  ];
  // Node-entry and element counts depend on the findings that were kept. If either scan omitted
  // entries (size cap) the true totals are unknown, so no difference is derived for them.
  if (ra.counts.omittedNodeEntries === 0 && rb.counts.omittedNodeEntries === 0) {
    deltas.push(
      {
        label: 'Recorded violation entries (elements per rule)',
        a: ra.counts.violationNodeEntries,
        b: rb.counts.violationNodeEntries,
        difference: rb.counts.violationNodeEntries - ra.counts.violationNodeEntries,
      },
      {
        label: 'Recorded needs-review entries',
        a: ra.counts.needsReviewNodeEntries,
        b: rb.counts.needsReviewNodeEntries,
        difference: rb.counts.needsReviewNodeEntries - ra.counts.needsReviewNodeEntries,
      },
    );
  } else {
    reasons.push(
      'At least one scan did not keep every finding entry, so entry counts are shown separately and no difference is calculated for them.',
    );
  }
  return { ...base, comparable: true, reasons, deltas };
}

// ---------------------------------------------------------------------------------- the whole

export interface RunComparison {
  a: RunFacts;
  b: RunFacts;
  definition: DefinitionComparison;
  context: ContextComparison;
  steps: Alignment;
  accessibility: AccessibilityComparison;
}

/** Compare two runs. Call `pairProblem` first: this assumes the pair is eligible. */
export function compareRuns(a: TestRun, b: TestRun): RunComparison {
  const definition = compareDefinitions(a, b);
  return {
    a: factsOf(a),
    b: factsOf(b),
    definition,
    context: compareContext(a, b),
    steps: alignSteps(a, b),
    accessibility: compareAccessibility(a, b, definition),
  };
}

/** Run ids taken from a link's query. Same pattern the router uses for record ids. */
export const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

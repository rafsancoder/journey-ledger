import type {
  CaptureEnvironment,
  JourneyStep,
  Project,
  TestJourney,
  Viewport,
} from './types.ts';

/**
 * Visual baselines and comparisons (Day 6). Pure types and helpers shared by the browser and
 * the service. Hashing and image decoding live on the service side only.
 *
 * Three things are always kept apart:
 *   1. the functional outcome of a run (passed / failed ...),
 *   2. whether screenshots exist (Day 5 evidence), and
 *   3. the visual comparison state defined here.
 */

/**
 * The documented initial policy. Two different knobs:
 * - `threshold`: PER-PIXEL colour sensitivity (0 to 1). How different two pixels must be before
 *   that pixel counts as different. It is not a share of the image.
 * - `allowedDifferingPixels`: how many COUNTED pixels may differ for the result to still be a
 *   match. Zero means any counted difference is a change.
 * These are starting values for this project, not universal optimum values.
 */
export const COMPARISON_POLICY = {
  comparator: 'pixelmatch',
  threshold: 0.1,
  includeAA: false,
  allowedDifferingPixels: 0,
} as const;

/** Policy plus the library versions that actually ran, recorded with every result. */
export interface ComparisonSettings {
  comparator: 'pixelmatch';
  comparatorVersion: string;
  pngLibrary: 'pngjs';
  pngLibraryVersion: string;
  threshold: number;
  includeAA: boolean;
  allowedDifferingPixels: number;
}

/** Bump when the definition below changes, so old baselines are not silently reinterpreted. */
export const FINGERPRINT_VERSION = 'fp1';

/**
 * The execution definition of a journey: what the browser is told to do, in order. It uses the
 * values from a run's SAVED snapshot, never the journey as currently edited. It deliberately
 * leaves out everything that changes between otherwise comparable runs or does not change
 * what the browser does: ids, names, descriptions, timestamps, screenshot contents and the
 * tested application's own revision (a change in the application is what we want to detect).
 * Step ids are left out too: order and inputs are what matter, and a reordered step has to
 * look different even though its id is unchanged.
 */
export function canonicalDefinition(
  project: Pick<Project, 'baseUrl'>,
  journey: Pick<TestJourney, 'viewport' | 'steps'>,
): string {
  let baseUrl = project.baseUrl;
  try {
    baseUrl = new URL(project.baseUrl).href; // so "http://x:1" and "http://x:1/" are one thing
  } catch {
    // keep the text as saved; it will simply not match a normalised one
  }
  const steps = journey.steps.map((step: JourneyStep) => {
    switch (step.type) {
      case 'navigate':
        return ['navigate', step.path];
      case 'click':
        return ['click', step.selector];
      case 'assert-text':
        return ['assert-text', step.selector, step.expectedText];
    }
  });
  return JSON.stringify([FINGERPRINT_VERSION, baseUrl, journey.viewport, steps]);
}

/** Everything that decides which screenshots belong together. */
export interface MatchScope {
  projectId: string;
  journeyId: string;
  stepId: string;
  viewport: Viewport;
  /** Hash of `canonicalDefinition` (see the service). */
  fingerprint: string;
}

export const scopeKeyOf = (scope: MatchScope): string =>
  [
    scope.projectId,
    scope.journeyId,
    scope.stepId,
    scope.viewport,
    scope.fingerprint,
  ].join('|');

/**
 * The capture conditions two screenshots must share to be comparable. Taken from the run's
 * recorded environment (what actually happened), not from what was requested.
 */
export interface CaptureContext {
  viewport: { name: Viewport; width: number; height: number };
  deviceScaleFactor: number;
  format: string;
  scope: string;
  scale: string;
  caret: string;
  animations: string;
  browserName: string;
  browserVersion: string;
  os: string;
  locale: string;
  timezoneId: string;
  colorScheme: string;
}

export type ContextResult =
  { ok: true; context: CaptureContext } | { ok: false; missing: string[] };

/** Read the comparison-relevant context. Anything not recorded is listed, never guessed. */
export function captureContextOf(env: CaptureEnvironment | undefined): ContextResult {
  if (!env) return { ok: false, missing: ['capture environment'] };
  const missing: string[] = [];
  const need = (name: string, value: unknown) => {
    if (value === undefined || value === null || value === '') missing.push(name);
  };
  need('viewport', env.viewport?.width);
  need('device scale factor', env.deviceScaleFactor);
  need('capture settings', env.settings?.format);
  need('browser', env.browserName);
  need('browser version', env.browserVersion);
  need('operating system', env.os);
  need('locale', env.locale);
  need('time zone', env.timezoneId);
  need('colour scheme', env.colorScheme);
  if (missing.length > 0) return { ok: false, missing };
  return {
    ok: true,
    context: {
      viewport: { ...env.viewport },
      deviceScaleFactor: env.deviceScaleFactor,
      format: env.settings.format,
      scope: env.settings.scope,
      scale: env.settings.scale,
      caret: env.settings.caret,
      animations: env.settings.animations,
      browserName: env.browserName,
      browserVersion: env.browserVersion as string,
      os: env.os as string,
      locale: env.locale as string,
      timezoneId: env.timezoneId as string,
      colorScheme: env.colorScheme as string,
    },
  };
}

const majorOf = (version: string): string => version.split('.')[0] ?? version;

/** "Windows_NT 10.0.26300 (x64)" -> "Windows_NT x64": the release number may change on update. */
const osFamilyOf = (os: string): string => {
  const match = /^(\S+)\s.*\((\S+)\)$/.exec(os);
  return match ? `${match[1]} ${match[2]}` : os;
};

export interface Compatibility {
  compatible: boolean;
  /** Plain-language reasons the images cannot be compared. Empty when compatible. */
  reasons: string[];
  /** Differences that are allowed but worth knowing about (e.g. a minor browser update). */
  notes: string[];
}

/** Conservative: any difference in these conditions makes the comparison unsafe. */
export function compareContexts(
  base: CaptureContext,
  now: CaptureContext,
): Compatibility {
  const reasons: string[] = [];
  const notes: string[] = [];
  const check = (label: string, a: string | number, b: string | number) => {
    if (a !== b) reasons.push(`${label} differs (baseline ${a}, current ${b}).`);
  };
  check('Viewport width', base.viewport.width, now.viewport.width);
  check('Viewport height', base.viewport.height, now.viewport.height);
  check('Device scale factor', base.deviceScaleFactor, now.deviceScaleFactor);
  check('Image format', base.format, now.format);
  check('Capture area', base.scope, now.scope);
  check('Image scale', base.scale, now.scale);
  check('Caret setting', base.caret, now.caret);
  check('Animation setting', base.animations, now.animations);
  check('Browser', base.browserName, now.browserName);
  check(
    'Browser major version',
    majorOf(base.browserVersion),
    majorOf(now.browserVersion),
  );
  check('Operating system', osFamilyOf(base.os), osFamilyOf(now.os));
  check('Locale', base.locale, now.locale);
  check('Time zone', base.timezoneId, now.timezoneId);
  check('Colour scheme', base.colorScheme, now.colorScheme);
  if (
    base.browserVersion !== now.browserVersion &&
    majorOf(base.browserVersion) === majorOf(now.browserVersion)
  ) {
    notes.push(
      `Browser build differs (baseline ${base.browserVersion}, current ${now.browserVersion}).`,
    );
  }
  if (base.os !== now.os && osFamilyOf(base.os) === osFamilyOf(now.os)) {
    notes.push(
      `Operating system release differs (baseline ${base.os}, current ${now.os}).`,
    );
  }
  return { compatible: reasons.length === 0, reasons, notes };
}

/** One approved reference image. Immutable once written; never edited or deleted. */
export interface BaselineVersion {
  id: string;
  /** Same scope => same line of versions. */
  scopeKey: string;
  scope: MatchScope;
  /** 1 for the first approval in this scope, then 2, 3 ... */
  version: number;
  /** The version this one replaced, if any. */
  replacesVersionId?: string;
  approvedAt: string;
  /** Optional free text from the person approving. There is no reviewer identity. */
  note?: string;
  source: { runId: string; stepId: string; artifactId: string };
  /** The baseline's own copy of the image (so it survives run clean-up). */
  imageArtifactId: string;
  image: { width: number; height: number; byteSize: number; sha256: string };
  context: CaptureContext;
  /** Display copies, so history stays readable if records are renamed later. */
  labels: {
    projectName: string;
    journeyName: string;
    stepPosition: number;
    stepType: string;
  };
}

export type ComparisonStatus = 'matched' | 'changed' | 'incompatible' | 'error';

/** One finished comparison. Never rewritten; a later comparison is a new record. */
export interface ComparisonRecord {
  id: string;
  createdAt: string;
  durationMs: number;
  status: ComparisonStatus;
  candidate: {
    runId: string;
    stepId: string;
    stepPosition: number;
    artifactId: string;
    scopeKey: string;
  };
  /** The exact baseline version used, pinned before processing began. */
  baseline: {
    versionId: string;
    version: number;
    artifactId: string;
    approvedAt: string;
  };
  compatibility: Compatibility;
  settings: ComparisonSettings;
  width?: number;
  height?: number;
  totalPixels?: number;
  differingPixels?: number;
  differencePercent?: number;
  /** Set only when the difference image was really saved. */
  diffArtifactId?: string;
  /** Why the status is `incompatible` or `error`. */
  reason?: string;
}

/**
 * - unreviewed: no approved baseline exists for this exact scope.
 * - matched / changed: compared, within / beyond the allowed count.
 * - incompatible: compared nothing, because the images or capture conditions do not fit.
 * - error: an image is missing or corrupt, or processing failed.
 * - not-compared: ineligible, or a baseline exists but no comparison was requested yet.
 */
export type VisualState =
  'unreviewed' | 'matched' | 'changed' | 'incompatible' | 'error' | 'not-compared';

export const VISUAL_STATES: readonly VisualState[] = [
  'unreviewed',
  'matched',
  'changed',
  'incompatible',
  'error',
  'not-compared',
];

/** What the viewer needs to know about one screenshot of a run. */
export interface StepVisual {
  stepId: string;
  position: number;
  stepType: string;
  /** The after-step screenshot this row is about. Absent when the step has none. */
  artifactId?: string;
  scopeKey?: string;
  state: VisualState;
  /** Why the state is what it is, in plain words. */
  reason?: string;
  /** Can this image be approved as a baseline (checked again by the service on approval)? */
  canApprove: boolean;
  approveBlockedReason?: string;
  /** Can a comparison be requested for it? */
  canCompare: boolean;
  activeBaseline?: BaselineVersion;
  latestComparison?: ComparisonRecord;
}

export interface VisualSummary {
  /** `matched` only when EVERY eligible screenshot matched. */
  overall: VisualState;
  counts: Record<VisualState, number>;
  /** Screenshots that could take part (after-step, captured, step passed). */
  total: number;
}

export interface RunVisual {
  runId: string;
  steps: StepVisual[];
  summary: VisualSummary;
}

export function summariseVisual(steps: readonly StepVisual[]): VisualSummary {
  const counts = Object.fromEntries(VISUAL_STATES.map((s) => [s, 0])) as Record<
    VisualState,
    number
  >;
  for (const step of steps) counts[step.state] += 1;
  const total = steps.length;
  let overall: VisualState;
  if (total === 0) overall = 'not-compared';
  else if (counts.changed > 0) overall = 'changed';
  else if (counts.error > 0) overall = 'error';
  else if (counts.incompatible > 0) overall = 'incompatible';
  else if (counts.unreviewed > 0) overall = 'unreviewed';
  else if (counts['not-compared'] > 0) overall = 'not-compared';
  else overall = 'matched';
  return { overall, counts, total };
}

/** Body of POST /api/baselines. */
export interface ApproveBaselineInput {
  runId: string;
  stepId: string;
  artifactId: string;
  /**
   * The baseline version the person saw as active, or null when they saw none. If another
   * approval happened since, the request is refused with a conflict instead of overwriting it.
   */
  expectedActiveVersionId: string | null;
  note?: string;
}

/** One entry of the answer to POST /api/comparisons. */
export type CompareOutcome =
  | { stepId: string; position: number; kind: 'compared'; comparison: ComparisonRecord }
  | {
      stepId: string;
      position: number;
      kind: 'skipped';
      state: VisualState;
      reason: string;
    };

/** One run in the Visual Changes list, with its visual coverage. */
export interface VisualRunEntry {
  runId: string;
  journeyId: string;
  journeyName: string;
  projectName: string;
  viewport: Viewport;
  /** The functional outcome, unchanged by anything visual. */
  runStatus: string;
  startedAt: string;
  summary: VisualSummary;
  /**
   * The saved after-step screenshots of this run, in step order, each with its own visual state. Only the
   * ids of images that already exist; nothing is captured or regenerated to fill this.
   */
  shots: { stepPosition: number; artifactId: string; state: VisualState }[];
}

export interface ComparisonListItem {
  comparison: ComparisonRecord;
  journeyName: string;
  projectName: string;
  viewport: Viewport;
  runStartedAt: string;
}

export interface BaselineListItem {
  baseline: BaselineVersion;
  /** Active now (the newest approval for its scope). Older versions stay listed as history. */
  isActive: boolean;
}

export interface VisualOverview {
  runs: VisualRunEntry[];
  comparisons: ComparisonListItem[];
  baselines: BaselineListItem[];
}

/** Detail of one stored comparison, with the exact baseline version it was pinned to. */
export interface ComparisonDetail {
  comparison: ComparisonRecord;
  baseline: BaselineVersion;
  run: {
    id: string;
    startedAt: string;
    status: string;
    viewport: Viewport;
    journeyName: string;
    projectName: string;
    journeyId: string;
  };
}

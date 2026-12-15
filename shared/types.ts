/**
 * Types shared by the browser and the local Node service.
 *
 * This file must stay free of runtime-only constructs (no enums, no parameter properties):
 * the server runs it directly with Node's built-in TypeScript type stripping.
 */

import type { AccessibilityScan, ScanSummary } from './accessibility.ts';
import { summariseScan } from './accessibility.ts';
import type { ReportRecord } from './report.ts';
import type { BaselineVersion, ComparisonRecord } from './visual.ts';

export type Viewport = 'desktop' | 'mobile';

export const VIEWPORTS: readonly Viewport[] = ['desktop', 'mobile'];

/**
 * Steps are declarative data. There is deliberately no step type that carries JavaScript, a
 * shell command or a regular expression. Each variant has exactly the fields it needs.
 */
export interface NavigateStep {
  id: string;
  type: 'navigate';
  /** Path relative to the project's base URL, e.g. `/checkout`. Starts with a single `/`. */
  path: string;
}

export interface ClickStep {
  id: string;
  type: 'click';
  /** CSS selector for the element to click. */
  selector: string;
}

export interface AssertTextStep {
  id: string;
  type: 'assert-text';
  /** CSS selector for the element to inspect. */
  selector: string;
  /** Literal text. The check passes when the element's text CONTAINS this value. */
  expectedText: string;
}

export type JourneyStep = NavigateStep | ClickStep | AssertTextStep;

export type StepType = JourneyStep['type'];

export const STEP_TYPES: readonly StepType[] = ['navigate', 'click', 'assert-text'];

export interface Project {
  id: string;
  name: string;
  description?: string;
  /** Always an http(s) URL on a loopback host (see shared/validation.ts). */
  baseUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestJourney {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  viewport: Viewport;
  steps: JourneyStep[];
  createdAt: string;
  updatedAt: string;
}

/** What a client may send to create or update a project. */
export interface ProjectInput {
  name: string;
  description?: string;
  baseUrl: string;
}

/** A step as sent by a client: the id is optional and the server fills it in. */
export type StepInput =
  | { id?: string; type: 'navigate'; path: string }
  | { id?: string; type: 'click'; selector: string }
  | { id?: string; type: 'assert-text'; selector: string; expectedText: string };

/** What a client may send to create or update a journey. */
export interface JourneyInput {
  projectId: string;
  name: string;
  description?: string;
  viewport: Viewport;
  steps: StepInput[];
}

/**
 * 2 added `runs`. Version 1 files (Day 3, no runs) are still read: `runs` is then empty and the
 * next save writes version 2.
 */
export const SCHEMA_VERSION = 3;
/** Older files that are still read (and upgraded on the next write). */
export const READABLE_SCHEMA_VERSIONS: readonly number[] = [1, 2, 3];

/** The whole contents of the JSON file. */
export interface StoreData {
  schemaVersion: typeof SCHEMA_VERSION;
  projects: Project[];
  journeys: TestJourney[];
  runs: TestRun[];
  /** Every approved baseline version ever made. Append-only. */
  baselines: BaselineVersion[];
  /** Scope key -> id of the version that is active now. Kept apart from the history above. */
  activeBaselines: Record<string, string>;
  /** Every finished comparison. Append-only. */
  comparisons: ComparisonRecord[];
  /** Ready evidence reports (Day 8). Only records of finished, published packages. */
  reports: ReportRecord[];
}

/**
 * Viewport-based checks only: Chromium with a window of this size. This is NOT device
 * emulation (no touch, no mobile user agent) and says nothing about real phones.
 */
export const VIEWPORT_SIZES: Record<Viewport, { width: number; height: number }> = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
};

/**
 * - running: the browser is working on it.
 * - passed: every step succeeded.
 * - failed: a journey step did not succeed (assertion, missing element, bad page...).
 * - error: the run could not be completed for a reason outside the steps (browser would not
 *   start, the run time limit was reached, an internal problem).
 * - interrupted: the application stopped while the run was in progress.
 */
export type RunStatus = 'running' | 'passed' | 'failed' | 'error' | 'interrupted';

export const RUN_STATUSES: readonly RunStatus[] = [
  'running',
  'passed',
  'failed',
  'error',
  'interrupted',
];

/** `pending` = not reached yet; `skipped` = never executed because an earlier step failed or the run ended. */
export type StepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

export const STEP_STATUSES: readonly StepStatus[] = [
  'pending',
  'running',
  'passed',
  'failed',
  'skipped',
];

export type RunErrorCode =
  | 'browser_launch_failed'
  | 'setup_failed'
  | 'run_timeout'
  | 'internal_error'
  | 'interrupted';

export const RUN_ERROR_CODES: readonly RunErrorCode[] = [
  'browser_launch_failed',
  'setup_failed',
  'run_timeout',
  'internal_error',
  'interrupted',
];

export interface RunError {
  code: RunErrorCode;
  message: string;
}

export interface StepResult {
  stepId: string;
  /** 1-based position in the journey. */
  position: number;
  /** Copy of the step as it was when the run started. */
  step: JourneyStep;
  status: StepStatus;
  /** Only for steps that were executed. */
  durationMs?: number;
  /** What happened: why it failed or was skipped, or a short note for a pass. Plain text. */
  message?: string;
}

/**
 * One execution of one journey. `project` and `journey` are copies taken when the run started,
 * so later edits never rewrite history.
 */
export interface TestRun {
  id: string;
  projectId: string;
  journeyId: string;
  project: Project;
  journey: TestJourney;
  viewport: Viewport;
  viewportSize: { width: number; height: number };
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  steps: StepResult[];
  /** Present for `error` and `interrupted` runs. */
  error?: RunError;
  /** Non-fatal observations, e.g. requests blocked because they left the approved origin. */
  notes: string[];
  /**
   * Screenshot evidence and how it was captured. Absent on runs made before Day 5: those were
   * never meant to have screenshots and are not damaged.
   */
  evidence?: RunEvidence;
  /**
   * The accessibility scan this run was started with. Present ONLY when scanning was enabled
   * when the run started (Day 7); absent means "not scanned" and is never read as "no problems".
   * It is its own record, separate from `status` (the journey result), `evidence` (screenshots)
   * and the visual comparisons.
   */
  accessibility?: AccessibilityScan;
}

/** `after-step`: taken after a step succeeded. `failure`: best-effort, taken after a step failed. */
export type CaptureKind = 'after-step' | 'failure';

/** `captured` has an image on disk. `failed` and `skipped` have no image and say why. */
export type CaptureStatus = 'captured' | 'failed' | 'skipped';

export const CAPTURE_KINDS: readonly CaptureKind[] = ['after-step', 'failure'];
export const CAPTURE_STATUSES: readonly CaptureStatus[] = [
  'captured',
  'failed',
  'skipped',
];

/**
 * The documented screenshot profile. Kept explicit so a result says exactly how its images were
 * made. Verified against Playwright 1.66's `page.screenshot` options.
 */
export const SCREENSHOT_PROFILE = {
  format: 'png',
  /** Only what is visible in the viewport, never the whole scrollable page. */
  scope: 'viewport',
  /** One image pixel per CSS pixel. */
  scale: 'css',
  /** The text caret is hidden so a blinking caret cannot randomly appear in evidence. */
  caret: 'hide',
  /** Animations keep running; nothing is fast-forwarded. */
  animations: 'allow',
  /** Upper bound for one capture; also limited by the run's remaining time. */
  timeoutMs: 3000,
} as const;

export interface ScreenshotSettings {
  format: 'png';
  scope: 'viewport';
  scale: 'css';
  caret: 'hide' | 'initial';
  animations: 'allow' | 'disabled';
  timeoutMs: number;
}

/** One capture attempt for one step. A record exists for every attempt, successful or not. */
export interface ScreenshotRecord {
  /** Server-generated. The only thing used to find the image; never a path or a name. */
  id: string;
  runId: string;
  stepId: string;
  /** 1-based position of the step in the journey. */
  position: number;
  kind: CaptureKind;
  status: CaptureStatus;
  capturedAt: string;
  durationMs?: number;
  /** Actual pixel size of the PNG, read from the file. Only when captured. */
  width?: number;
  height?: number;
  byteSize?: number;
  /** Address of the page at that moment. */
  pageUrl?: string;
  /** Why there is no image (failed or skipped captures). */
  reason?: string;
}

/** How the run was captured. Everything beyond the settings is optional. */
export interface CaptureEnvironment {
  viewport: { name: Viewport; width: number; height: number };
  deviceScaleFactor: number;
  settings: ScreenshotSettings;
  browserName: string;
  /** Known only once the browser has started. */
  browserVersion?: string;
  playwrightVersion?: string;
  os?: string;
  locale?: string;
  timezoneId?: string;
  colorScheme?: string;
  /** Revision of JourneyLedger itself, if it could be read. NOT the revision of the tested site. */
  journeyLedgerRevision?: string;
  /** The tested application's revision is unknown: nothing reliable provides it. */
  targetRevision: 'unknown';
}

export interface RunEvidence {
  environment: CaptureEnvironment;
  screenshots: ScreenshotRecord[];
}

/**
 * Completeness of the screenshots, kept apart from the journey result.
 * - `complete`: every executed step has its image (after-step, or the failure image).
 * - `incomplete`: at least one expected image is missing or failed.
 * - `none`: the run has no evidence record (an older run).
 */
export type EvidenceStatus = 'complete' | 'incomplete' | 'none';

export interface EvidenceSummary {
  status: EvidenceStatus;
  /** Images that exist. */
  captured: number;
  /** Images expected: one per executed step (passed or failed). */
  expected: number;
}

/** The part of a run that evidence completeness depends on (so the CLI can use it on a validated subset). */
export interface EvidenceSource {
  status: RunStatus;
  steps: readonly { stepId: string; status: StepStatus }[];
  evidence?:
    { screenshots: readonly { stepId: string; status: CaptureStatus }[] } | undefined;
}

export function summariseEvidence(run: EvidenceSource): EvidenceSummary {
  if (!run.evidence) return { status: 'none', captured: 0, expected: 0 };
  const have = new Set(
    run.evidence.screenshots.filter((s) => s.status === 'captured').map((s) => s.stepId),
  );
  // Only steps that actually ran (passed or failed) should have an image.
  const executed = run.steps.filter(
    (s) => s.status === 'passed' || s.status === 'failed',
  );
  const captured = executed.filter((s) => have.has(s.stepId)).length;
  // A run still in progress is not "incomplete" yet; its current step has no image yet.
  const pending = run.status === 'running';
  const expected = executed.length;
  return {
    status: captured === expected || pending ? 'complete' : 'incomplete',
    captured,
    expected,
  };
}

/** Compact form for lists. */
export interface RunSummary {
  id: string;
  projectId: string;
  journeyId: string;
  projectName: string;
  journeyName: string;
  viewport: Viewport;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  stepCount: number;
  passedSteps: number;
  /** 1-based position of the first failed step, if any. */
  failedStep?: number;
  error?: RunError;
  /** Screenshot completeness, separate from `status`. */
  evidence: EvidenceSummary;
  /** Accessibility scan outcome, separate from `status`. Absent when the run was not scanned. */
  accessibility?: ScanSummary;
}

export function summariseRun(run: TestRun): RunSummary {
  const failed = run.steps.find((s) => s.status === 'failed');
  return {
    id: run.id,
    projectId: run.projectId,
    journeyId: run.journeyId,
    projectName: run.project.name,
    journeyName: run.journey.name,
    viewport: run.viewport,
    status: run.status,
    startedAt: run.startedAt,
    ...(run.finishedAt === undefined ? {} : { finishedAt: run.finishedAt }),
    ...(run.durationMs === undefined ? {} : { durationMs: run.durationMs }),
    stepCount: run.steps.length,
    passedSteps: run.steps.filter((s) => s.status === 'passed').length,
    ...(failed ? { failedStep: failed.position } : {}),
    ...(run.error ? { error: run.error } : {}),
    evidence: summariseEvidence(run),
    ...(run.accessibility ? { accessibility: summariseScan(run.accessibility) } : {}),
  };
}

/** What the runner is configured to do; shown in the UI so a disabled button can explain itself. */
export interface RunnerInfo {
  /** Id of the run in progress, or null. */
  activeRunId: string | null;
  approvedOrigins: string[];
  limits: {
    launchMs: number;
    navigationMs: number;
    actionMs: number;
    runMs: number;
    maxSteps: number;
    /** Time allowed for one accessibility scan (also limited by the run's remaining time). */
    accessibilityMs: number;
  };
}

/** Error body returned by the local API. `fields` maps a field path to a message. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

/**
 * Types shared by the browser and the local Node service.
 *
 * This file must stay free of runtime-only constructs (no enums, no parameter properties):
 * the server runs it directly with Node's built-in TypeScript type stripping.
 */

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
export const SCHEMA_VERSION = 2;

/** The whole contents of the JSON file. */
export interface StoreData {
  schemaVersion: typeof SCHEMA_VERSION;
  projects: Project[];
  journeys: TestJourney[];
  runs: TestRun[];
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

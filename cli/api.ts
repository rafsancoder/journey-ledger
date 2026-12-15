import type {
  EvidenceSummary,
  RunError,
  RunStatus,
  StepStatus,
  Viewport,
} from '../shared/types.ts';
import { RUN_STATUSES, STEP_STATUSES, summariseEvidence } from '../shared/types.ts';
import type { VisualState } from '../shared/visual.ts';
import { VISUAL_STATES } from '../shared/visual.ts';
import { isLoopbackHostname } from '../shared/validation.ts';

/**
 * The CLI's client for the local JourneyLedger API. It validates every response at run time:
 * a body that does not have the expected shape is never treated as a result.
 * It does not import the server, the store or the runner, so importing it starts nothing.
 */

export const DEFAULT_API_URL = 'http://127.0.0.1:8787';
export const MAX_BODY_BYTES = 8 * 1024 * 1024;

export type ApiUrlCheck = { ok: true; url: string } | { ok: false; message: string };

/** Only a bare http(s) origin on a loopback host. The CLI never talks to anything else. */
export function checkApiUrl(text: string): ApiUrlCheck {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, message: `The API address "${text}" is not a valid URL.` };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, message: 'The API address must start with http:// or https://.' };
  }
  if (!isLoopbackHostname(url.hostname)) {
    return {
      ok: false,
      message:
        'The API address must be localhost, 127.0.0.1 or [::1]: the CLI only talks to a service on this computer.',
    };
  }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, message: 'The API address must not contain credentials.' };
  }
  if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    return {
      ok: false,
      message: 'The API address must be an origin only, such as http://127.0.0.1:8787.',
    };
  }
  return { ok: true, url: url.origin };
}

export type FailureReason =
  'aborted' | 'timeout' | 'unreachable' | 'redirect' | 'too-large';

export type ApiResult =
  | { kind: 'response'; status: number; json: unknown }
  | { kind: 'failed'; reason: FailureReason };

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs: number;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * One HTTP request, bounded by `timeoutMs` and by `signal`. Never follows a redirect, never
 * throws, and never reads more than MAX_BODY_BYTES. `json` is undefined when the body is not JSON.
 */
export async function request(
  base: string,
  path: string,
  options: RequestOptions,
): Promise<ApiResult> {
  const timeout = AbortSignal.timeout(Math.max(1, Math.floor(options.timeoutMs)));
  const signal = AbortSignal.any([options.signal, timeout]);
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const response = await doFetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      redirect: 'manual',
      signal,
      headers:
        options.body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
    if (response.status >= 300 && response.status < 400) {
      void response.body?.cancel().catch(() => {});
      return { kind: 'failed', reason: 'redirect' };
    }
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > MAX_BODY_BYTES) {
      void response.body?.cancel().catch(() => {});
      return { kind: 'failed', reason: 'too-large' };
    }
    const text = await response.text();
    if (text.length > MAX_BODY_BYTES) return { kind: 'failed', reason: 'too-large' };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { kind: 'response', status: response.status, json };
  } catch {
    if (options.signal.aborted) return { kind: 'failed', reason: 'aborted' };
    if (timeout.aborted) return { kind: 'failed', reason: 'timeout' };
    return { kind: 'failed', reason: 'unreachable' };
  }
}

// ---------------------------------------------------------------- runtime validation

type Dict = Record<string, unknown>;
const isDict = (value: unknown): value is Dict =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export function parseErrorBody(json: unknown): ApiError | undefined {
  if (!isDict(json) || !isDict(json.error)) return undefined;
  const { code, message, fields } = json.error;
  if (!isString(code) || !isString(message)) return undefined;
  const clean: Record<string, string> = {};
  if (isDict(fields)) {
    for (const [key, value] of Object.entries(fields)) {
      if (isString(value)) clean[key] = value;
    }
  }
  return { code, message, ...(Object.keys(clean).length > 0 ? { fields: clean } : {}) };
}

export interface ProjectInfo {
  id: string;
  name: string;
  baseUrl: string;
}

export interface JourneyInfo {
  id: string;
  projectId: string;
  name: string;
  viewport: Viewport;
  stepCount: number;
}

function projectOf(value: unknown): ProjectInfo | undefined {
  if (!isDict(value)) return undefined;
  const { id, name, baseUrl } = value;
  if (!isString(id) || !isString(name) || !isString(baseUrl)) return undefined;
  return { id, name, baseUrl };
}

function journeyOf(value: unknown): JourneyInfo | undefined {
  if (!isDict(value)) return undefined;
  const { id, projectId, name, viewport, steps } = value;
  if (!isString(id) || !isString(projectId) || !isString(name)) return undefined;
  if (viewport !== 'desktop' && viewport !== 'mobile') return undefined;
  if (!Array.isArray(steps)) return undefined;
  return { id, projectId, name, viewport, stepCount: steps.length };
}

function listOf<T>(
  json: unknown,
  one: (value: unknown) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(json)) return undefined;
  const out: T[] = [];
  for (const item of json) {
    const parsed = one(item);
    if (parsed === undefined) return undefined;
    out.push(parsed);
  }
  return out;
}

export const parseProject = projectOf;
export const parseJourney = journeyOf;
export const parseProjects = (json: unknown) => listOf(json, projectOf);
export const parseJourneys = (json: unknown) => listOf(json, journeyOf);

export interface RunnerSummary {
  activeRunId: string | null;
  runMs: number;
}

export function parseRunnerInfo(json: unknown): RunnerSummary | undefined {
  if (!isDict(json) || !isDict(json.limits)) return undefined;
  const { activeRunId } = json;
  const { runMs } = json.limits;
  if (activeRunId !== null && !isString(activeRunId)) return undefined;
  if (!isCount(runMs) || runMs < 1) return undefined;
  return { activeRunId, runMs };
}

export interface StepCounts {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  pending: number;
  running: number;
}

export interface ScanView {
  status: string;
  reason?: string;
  violationRules?: number;
  needsReviewRules?: number;
}

export interface RunView {
  id: string;
  status: RunStatus;
  projectId: string;
  projectName: string;
  journeyId: string;
  journeyName: string;
  viewport: Viewport;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  steps: StepCounts;
  /** 1-based position of the first failed step. */
  failedStep?: number;
  error?: RunError;
  evidence: EvidenceSummary;
  /** Absent when the run was started without an accessibility scan. */
  accessibility?: ScanView;
}

const isRunStatus = (value: unknown): value is RunStatus =>
  RUN_STATUSES.some((status) => status === value);
const isStepStatus = (value: unknown): value is StepStatus =>
  STEP_STATUSES.some((status) => status === value);

/** Reads a full run record (as returned by the service) into the small view the CLI prints. */
export function parseRun(json: unknown): RunView | undefined {
  if (!isDict(json)) return undefined;
  const { id, status, projectId, journeyId, viewport, startedAt, steps } = json;
  if (!isString(id) || !isRunStatus(status)) return undefined;
  if (!isString(projectId) || !isString(journeyId) || !isString(startedAt))
    return undefined;
  if (viewport !== 'desktop' && viewport !== 'mobile') return undefined;
  if (!isDict(json.project) || !isString(json.project.name)) return undefined;
  if (!isDict(json.journey) || !isString(json.journey.name)) return undefined;
  if (!Array.isArray(steps)) return undefined;

  const stepList: { stepId: string; position: number; status: StepStatus }[] = [];
  for (const step of steps) {
    if (!isDict(step) || !isString(step.stepId) || !isStepStatus(step.status))
      return undefined;
    if (!isCount(step.position)) return undefined;
    stepList.push({ stepId: step.stepId, position: step.position, status: step.status });
  }

  let screenshots:
    { stepId: string; status: 'captured' | 'failed' | 'skipped' }[] | undefined;
  if (json.evidence !== undefined) {
    if (!isDict(json.evidence) || !Array.isArray(json.evidence.screenshots))
      return undefined;
    screenshots = [];
    for (const shot of json.evidence.screenshots) {
      if (!isDict(shot) || !isString(shot.stepId)) return undefined;
      const state = shot.status;
      if (state !== 'captured' && state !== 'failed' && state !== 'skipped')
        return undefined;
      screenshots.push({ stepId: shot.stepId, status: state });
    }
  }

  let error: RunError | undefined;
  if (json.error !== undefined) {
    if (
      !isDict(json.error) ||
      !isString(json.error.code) ||
      !isString(json.error.message)
    ) {
      return undefined;
    }
    error = { code: json.error.code as RunError['code'], message: json.error.message };
  }

  let accessibility: ScanView | undefined;
  if (json.accessibility !== undefined) {
    const scan = json.accessibility;
    if (!isDict(scan) || !isString(scan.status)) return undefined;
    accessibility = { status: scan.status };
    if (isString(scan.reason)) accessibility.reason = scan.reason;
    if (isDict(scan.results) && isDict(scan.results.counts)) {
      const { violationRules, needsReviewRules } = scan.results.counts;
      if (isCount(violationRules)) accessibility.violationRules = violationRules;
      if (isCount(needsReviewRules)) accessibility.needsReviewRules = needsReviewRules;
    }
  }

  const count = (wanted: StepStatus) =>
    stepList.filter((s) => s.status === wanted).length;
  const failed = stepList.find((s) => s.status === 'failed');
  const evidence = summariseEvidence({
    status,
    steps: stepList,
    ...(screenshots === undefined ? {} : { evidence: { screenshots } }),
  });

  const view: RunView = {
    id,
    status,
    projectId,
    projectName: json.project.name,
    journeyId,
    journeyName: json.journey.name,
    viewport,
    startedAt,
    steps: {
      total: stepList.length,
      passed: count('passed'),
      failed: count('failed'),
      skipped: count('skipped'),
      pending: count('pending'),
      running: count('running'),
    },
    evidence,
  };
  if (isString(json.finishedAt)) view.finishedAt = json.finishedAt;
  if (isCount(json.durationMs)) view.durationMs = json.durationMs;
  if (failed) view.failedStep = failed.position;
  if (error) view.error = error;
  if (accessibility) view.accessibility = accessibility;
  return view;
}

export interface VisualView {
  overall: VisualState;
  total: number;
  counts: Record<VisualState, number>;
}

/** The summary of GET /api/visual/runs/:id. */
export function parseVisual(json: unknown): VisualView | undefined {
  if (!isDict(json) || !isDict(json.summary)) return undefined;
  const { overall, total, counts } = json.summary;
  if (!VISUAL_STATES.some((state) => state === overall)) return undefined;
  if (!isCount(total) || !isDict(counts)) return undefined;
  const clean = {} as Record<VisualState, number>;
  for (const state of VISUAL_STATES) {
    const value = counts[state];
    if (!isCount(value)) return undefined;
    clean[state] = value;
  }
  return { overall: overall as VisualState, total, counts: clean };
}

export const isTerminal = (status: RunStatus): boolean => status !== 'running';

// ------------------------------------------------------------------ journey import (Day 14)

export interface ImportStepView {
  position: number;
  type: string;
  path?: string;
  resolvedUrl?: string | null;
  selector?: string;
  expectedText?: string;
}

export interface ImportView {
  mode: 'preview' | 'apply';
  created: boolean;
  destination: {
    projectId: string;
    projectName: string;
    baseUrl: string;
    origin: string;
    approvedForRuns: boolean;
  };
  journey: {
    name: string;
    description: string | null;
    viewport: Viewport;
    stepCount: number;
    id?: string;
    createdAt?: string;
  };
  steps: ImportStepView[];
  sameNameJourneys: { id: string; name: string }[];
  warnings: { code: string; message: string }[];
}

/** The service's answer to a preview (`expect` = 'preview') or an apply ('apply'). */
export function parseImport(
  json: unknown,
  expect: 'preview' | 'apply',
): ImportView | undefined {
  if (!isDict(json) || json.mode !== expect || json.created !== (expect === 'apply')) {
    return undefined;
  }
  const { destination, journey, steps, sameNameJourneys, warnings } = json;
  if (!isDict(destination) || !isDict(journey)) return undefined;
  const { projectId, projectName, baseUrl, origin, approvedForRuns } = destination;
  if (!isString(projectId) || !isString(projectName) || !isString(baseUrl))
    return undefined;
  if (!isString(origin) || typeof approvedForRuns !== 'boolean') return undefined;
  if (!isString(journey.name) || !isCount(journey.stepCount)) return undefined;
  if (journey.viewport !== 'desktop' && journey.viewport !== 'mobile') return undefined;
  if (journey.description !== null && !isString(journey.description)) return undefined;
  if (
    !Array.isArray(steps) ||
    !Array.isArray(sameNameJourneys) ||
    !Array.isArray(warnings)
  ) {
    return undefined;
  }
  const stepViews: ImportStepView[] = [];
  for (const step of steps) {
    if (!isDict(step) || !isCount(step.position) || !isString(step.type))
      return undefined;
    const view: ImportStepView = { position: step.position, type: step.type };
    if (isString(step.path)) view.path = step.path;
    if (isString(step.resolvedUrl) || step.resolvedUrl === null)
      view.resolvedUrl = step.resolvedUrl;
    if (isString(step.selector)) view.selector = step.selector;
    if (isString(step.expectedText)) view.expectedText = step.expectedText;
    stepViews.push(view);
  }
  const same: { id: string; name: string }[] = [];
  for (const item of sameNameJourneys) {
    if (!isDict(item) || !isString(item.id) || !isString(item.name)) return undefined;
    same.push({ id: item.id, name: item.name });
  }
  const notes: { code: string; message: string }[] = [];
  for (const item of warnings) {
    if (!isDict(item) || !isString(item.code) || !isString(item.message))
      return undefined;
    notes.push({ code: item.code, message: item.message });
  }
  const view: ImportView = {
    mode: expect,
    created: expect === 'apply',
    destination: { projectId, projectName, baseUrl, origin, approvedForRuns },
    journey: {
      name: journey.name,
      description: journey.description,
      viewport: journey.viewport,
      stepCount: journey.stepCount,
    },
    steps: stepViews,
    sameNameJourneys: same,
    warnings: notes,
  };
  if (expect === 'apply') {
    if (!isString(journey.id) || !isString(journey.createdAt)) return undefined;
    if (journey.projectId !== projectId) return undefined;
    view.journey.id = journey.id;
    view.journey.createdAt = journey.createdAt;
  }
  return view;
}

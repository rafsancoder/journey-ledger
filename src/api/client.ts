import type {
  ApiErrorBody,
  JourneyInput,
  Project,
  ProjectInput,
  RunnerInfo,
  RunSummary,
  TestJourney,
  TestRun,
} from '../../shared/types.ts';
import type { GenerateComparisonReportInput } from '../../shared/comparisonReport.ts';
import type {
  GenerateReportInput,
  ReportDetail,
  ReportListItem,
  ReportRecord,
} from '../../shared/report.ts';
import type {
  ApproveBaselineInput,
  BaselineVersion,
  CompareOutcome,
  ComparisonDetail,
  RunVisual,
  VisualOverview,
} from '../../shared/visual.ts';

/**
 * Thin typed client for the local service. All paths are relative (`/api/...`), so the
 * browser only ever talks to its own origin; Vite proxies them to 127.0.0.1 in development.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Field path -> message, present for validation errors. */
  readonly fields: Record<string, string>;
  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const UNREACHABLE =
  'Cannot reach the JourneyLedger local service. Start it with "npm run dev" (or "npm run server") and try again.';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, 'unreachable', UNREACHABLE);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const error = (payload as Partial<ApiErrorBody> | undefined)?.error;
    if (error?.code && error.message) {
      throw new ApiError(response.status, error.code, error.message, error.fields ?? {});
    }
    // No JSON body: typically the dev proxy failing because the service is not running.
    throw new ApiError(response.status, 'unreachable', UNREACHABLE);
  }
  return payload as T;
}

export const listProjects = () => request<Project[]>('GET', '/projects');
export const getProject = (id: string) =>
  request<Project>('GET', `/projects/${encodeURIComponent(id)}`);
export const createProject = (input: ProjectInput) =>
  request<Project>('POST', '/projects', input);
export const updateProject = (id: string, input: ProjectInput) =>
  request<Project>('PUT', `/projects/${encodeURIComponent(id)}`, input);

export const listJourneys = () => request<TestJourney[]>('GET', '/journeys');
export const getJourney = (id: string) =>
  request<TestJourney>('GET', `/journeys/${encodeURIComponent(id)}`);
export const createJourney = (input: JourneyInput) =>
  request<TestJourney>('POST', '/journeys', input);
export const updateJourney = (id: string, input: JourneyInput) =>
  request<TestJourney>('PUT', `/journeys/${encodeURIComponent(id)}`, input);

/** Start a run of a saved journey. Resolves as soon as the run is saved as `running`. */
export const startRun = (journeyId: string, options: { accessibility?: boolean } = {}) =>
  request<TestRun>(
    'POST',
    '/runs',
    // The scan option is sent only when it is on, so a plain run is exactly what it was before.
    options.accessibility === true ? { journeyId, accessibility: true } : { journeyId },
  );
export const listRuns = () => request<RunSummary[]>('GET', '/runs');
export const getRun = (id: string) =>
  request<TestRun>('GET', `/runs/${encodeURIComponent(id)}`);
/** URL of a stored screenshot. Only a server-made id is used; the service finds the file. */
export const artifactUrl = (id: string, download = false) =>
  `/api/artifacts/${encodeURIComponent(id)}${download ? '?download=1' : ''}`;
export const getRunnerInfo = () => request<RunnerInfo>('GET', '/runner');

/** Visual review. Baselines are approved explicitly; comparing only measures existing images. */
export const getRunVisual = (runId: string) =>
  request<RunVisual>('GET', `/visual/runs/${encodeURIComponent(runId)}`);
export const getVisualOverview = () => request<VisualOverview>('GET', '/visual');
export const approveBaseline = (input: ApproveBaselineInput) =>
  request<BaselineVersion>('POST', '/baselines', input);
export const compareRun = (runId: string, stepId?: string) =>
  request<{ results: CompareOutcome[] }>(
    'POST',
    '/comparisons',
    stepId === undefined ? { runId } : { runId, stepId },
  );
export const getComparison = (id: string) =>
  request<ComparisonDetail>('GET', `/comparisons/${encodeURIComponent(id)}`);

/**
 * Evidence reports. Generating reads recorded evidence only: it never runs a journey, captures,
 * compares, scans or approves anything. Files are addressed by a server-made report id and a
 * fixed file name, never by a path.
 */
export const listReports = () => request<ReportListItem[]>('GET', '/reports');
export const getReport = (id: string) =>
  request<ReportDetail>('GET', `/reports/${encodeURIComponent(id)}`);
export const generateReport = (input: GenerateReportInput) =>
  request<ReportRecord>('POST', '/reports', input);
export const generateComparisonReport = (input: GenerateComparisonReportInput) =>
  request<ReportRecord>('POST', '/reports/comparison', input);
export const reportFileUrl = (id: string, name: string) =>
  `/api/reports/${encodeURIComponent(id)}/files/${name}`;

/** Projects and journeys together: what the list pages and the overview need. */
export async function loadWorkspace(): Promise<{
  projects: Project[];
  journeys: TestJourney[];
}> {
  const [projects, journeys] = await Promise.all([listProjects(), listJourneys()]);
  return { projects, journeys };
}

/** Everything the journey list and the overview need, including saved run results. */
export async function loadWorkspaceWithRuns(): Promise<{
  projects: Project[];
  journeys: TestJourney[];
  runs: RunSummary[];
  runner: RunnerInfo;
  visual: VisualOverview;
}> {
  const [projects, journeys, runs, runner, visual] = await Promise.all([
    listProjects(),
    listJourneys(),
    listRuns(),
    getRunnerInfo(),
    getVisualOverview(),
  ]);
  return { projects, journeys, runs, runner, visual };
}

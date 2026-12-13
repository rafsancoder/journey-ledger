import type {
  ApiErrorBody,
  JourneyInput,
  Project,
  ProjectInput,
  TestJourney,
} from '../../shared/types.ts';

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

/** Projects and journeys together: what the list pages and the overview need. */
export async function loadWorkspace(): Promise<{
  projects: Project[];
  journeys: TestJourney[];
}> {
  const [projects, journeys] = await Promise.all([listProjects(), listJourneys()]);
  return { projects, journeys };
}

import {
  checkApiUrl,
  DEFAULT_API_URL,
  isTerminal,
  parseErrorBody,
  parseJourney,
  parseJourneys,
  parseProject,
  parseProjects,
  parseRun,
  parseRunnerInfo,
  parseVisual,
  request,
} from './api.ts';
import type { ApiError, ApiResult, RunView, VisualView } from './api.ts';
import { parseCli } from './args.ts';
import type { CommandName } from './args.ts';
import { helpText } from './help.ts';
import { CLI_COMMAND, plain, runHeadline, runSummaryLines, table } from './format.ts';

/**
 * The CLI as a function: `runCli(argv, ...)` returns the process exit code and writes through
 * `io`. Nothing here starts a server, opens a browser or touches the data file; every fact comes
 * from the local service's API. Exit codes (documented in the README):
 *   0 success   1 run finished but did not pass   2 invalid use, rejection or failed read
 *   3 run acceptance or completion not confirmed   130 interrupted
 */

export const SCHEMA_VERSION = 1;
export const START_HINT =
  'npm run dev   (or npm run server, with npm run demo for the demo site)';
/** Allowed on top of the service's own whole-run limit before the CLI stops waiting. */
export const WAIT_MARGIN_MS = 30_000;
export const POLL_MS = 1_000;
export const REQUEST_TIMEOUT_MS = 10_000;
export const MAX_POLL_FAILURES = 5;

export interface Io {
  out(text: string): void;
  err(text: string): void;
}

export interface CliTuning {
  /** Test seams; the defaults are the documented behaviour. */
  pollMs?: number;
  requestTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  version?: string;
}

type Outcome =
  | 'ok'
  | 'passed'
  | 'not-passed'
  | 'rejected'
  | 'not-started'
  | 'unconfirmed'
  | 'interrupted'
  | 'usage-error'
  | 'query-failed';

interface Outcome3 {
  command: string;
  outcome: Outcome;
  exitCode: 0 | 1 | 2 | 3 | 130;
  apiUrl: string | null;
  error?: ApiError | undefined;
  nextAction?: string | undefined;
  /** Extra JSON fields for this command. */
  data?: Record<string, unknown>;
  /** Human text for stdout and stderr. */
  out?: string[];
  err?: string[];
}

function emit(result: Outcome3, json: boolean, io: Io): number {
  if (json) {
    const envelope = {
      schemaVersion: SCHEMA_VERSION,
      command: result.command,
      outcome: result.outcome,
      exitCode: result.exitCode,
      apiUrl: result.apiUrl,
      error: result.error ?? null,
      nextAction: result.nextAction ?? null,
      ...result.data,
    };
    io.out(`${JSON.stringify(envelope, null, 2)}\n`);
    // Diagnostics go to stderr so stdout stays one JSON document.
    for (const line of result.err ?? []) io.err(`${line}\n`);
    return result.exitCode;
  }
  for (const line of result.out ?? []) io.out(`${line}\n`);
  for (const line of result.err ?? []) io.err(`${line}\n`);
  if (result.nextAction) io.err(`Next: ${result.nextAction}\n`);
  return result.exitCode;
}

// ------------------------------------------------------------------------------- entry

export async function runCli(
  argv: readonly string[],
  env: NodeJS.ProcessEnv,
  io: Io,
  signal: AbortSignal,
  tuning: CliTuning = {},
): Promise<number> {
  const parsed = parseCli(argv);

  if (parsed.kind === 'help') {
    io.out(helpText(parsed.topic));
    return 0;
  }
  if (parsed.kind === 'version') {
    io.out(`${tuning.version ?? 'unknown'}\n`);
    return 0;
  }
  if (parsed.kind === 'error') {
    return emit(
      {
        command: 'unknown',
        outcome: 'usage-error',
        exitCode: 2,
        apiUrl: null,
        error: { code: 'usage', message: parsed.message },
        err: [`Error: ${parsed.message}`, `Try: ${CLI_COMMAND} --help`],
      },
      parsed.json,
      io,
    );
  }

  const apiText = parsed.api ?? env.JOURNEYLEDGER_API_URL ?? DEFAULT_API_URL;
  const api = checkApiUrl(apiText);
  if (!api.ok) {
    return emit(
      {
        command: parsed.command,
        outcome: 'usage-error',
        exitCode: 2,
        apiUrl: null,
        error: { code: 'bad_api_address', message: api.message },
        err: [`Error: ${api.message}`],
      },
      parsed.json,
      io,
    );
  }

  const ctx: Context = {
    api: api.url,
    io,
    signal,
    json: parsed.json,
    pollMs: tuning.pollMs ?? POLL_MS,
    requestTimeoutMs: tuning.requestTimeoutMs ?? REQUEST_TIMEOUT_MS,
    ...(tuning.fetchImpl ? { fetchImpl: tuning.fetchImpl } : {}),
  };

  let result: Outcome3;
  switch (parsed.command) {
    case 'projects list':
      result = await projectsList(ctx);
      break;
    case 'journeys list':
      result = await journeysList(ctx, parsed.project ?? '');
      break;
    case 'status':
      result = await statusCommand(ctx, parsed.run ?? '');
      break;
    case 'run':
      result = await runCommand(
        ctx,
        parsed.project ?? '',
        parsed.journey ?? '',
        parsed.waitSeconds,
      );
      break;
  }
  return emit(result, parsed.json, io);
}

interface Context {
  api: string;
  io: Io;
  signal: AbortSignal;
  json: boolean;
  pollMs: number;
  requestTimeoutMs: number;
  fetchImpl?: typeof fetch;
}

function call(
  ctx: Context,
  path: string,
  timeoutMs: number,
  extra: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<ApiResult> {
  return request(ctx.api, path, {
    timeoutMs: Math.min(timeoutMs, ctx.requestTimeoutMs),
    signal: ctx.signal,
    ...(ctx.fetchImpl ? { fetchImpl: ctx.fetchImpl } : {}),
    ...(extra.method ? { method: extra.method } : {}),
    ...(extra.body === undefined ? {} : { body: extra.body }),
  });
}

function progress(ctx: Context, text: string): void {
  // Progress is a diagnostic: always stderr, so --json output on stdout stays one document.
  ctx.io.err(`${text}\n`);
}

// ----------------------------------------------------------------------- read helpers

/** Result of a read-only request that must give a JSON body of the expected shape. */
type Read<T> = { ok: true; value: T } | { ok: false; result: Outcome3 };

function readFailure(
  ctx: Context,
  command: string,
  res: ApiResult,
  what: string,
  failedOutcome: 'query-failed' | 'not-started',
): Outcome3 {
  const base = { command, apiUrl: ctx.api };
  if (res.kind === 'failed') {
    if (res.reason === 'aborted') return interruptedBeforeStart(ctx, command);
    const messages: Record<string, [string, string]> = {
      unreachable: [
        'service_unavailable',
        `Could not reach the JourneyLedger service at ${ctx.api}. Start it with: ${START_HINT}`,
      ],
      timeout: [
        'service_timeout',
        `The service at ${ctx.api} did not answer in time while ${what}.`,
      ],
      redirect: [
        'unexpected_redirect',
        `The service at ${ctx.api} answered with a redirect while ${what}. The CLI does not follow redirects.`,
      ],
      'too-large': [
        'response_too_large',
        `The service at ${ctx.api} sent an unexpectedly large answer while ${what}.`,
      ],
    };
    const [code, message] = messages[res.reason] ?? [
      'service_unavailable',
      'Request failed.',
    ];
    return {
      ...base,
      outcome: failedOutcome,
      exitCode: 2,
      error: {
        code: code ?? 'service_unavailable',
        message: message ?? 'Request failed.',
      },
      err: [`Error: ${message}`],
    };
  }
  const apiError = parseErrorBody(res.json);
  if (apiError && res.status >= 400) {
    return {
      ...base,
      outcome: failedOutcome,
      exitCode: 2,
      error: apiError,
      err: [`Error: ${plain(apiError.message)} [${plain(apiError.code)}]`],
    };
  }
  const message = `The service answered with something unexpected (HTTP ${res.status}) while ${what}. Is ${ctx.api} a JourneyLedger service?`;
  return {
    ...base,
    outcome: failedOutcome,
    exitCode: 2,
    error: { code: 'unexpected_response', message },
    err: [`Error: ${message}`],
  };
}

async function read<T>(
  ctx: Context,
  command: string,
  path: string,
  what: string,
  parse: (json: unknown) => T | undefined,
  failedOutcome: 'query-failed' | 'not-started',
  timeoutMs: number = ctx.requestTimeoutMs,
): Promise<Read<T>> {
  const res = await call(ctx, path, timeoutMs);
  if (res.kind === 'response' && res.status === 200) {
    const value = parse(res.json);
    if (value !== undefined) return { ok: true, value };
  }
  return { ok: false, result: readFailure(ctx, command, res, what, failedOutcome) };
}

function interruptedBeforeStart(ctx: Context, command: string): Outcome3 {
  return {
    command,
    outcome: 'interrupted',
    exitCode: 130,
    apiUrl: ctx.api,
    error: { code: 'interrupted', message: 'Interrupted before anything was started.' },
    err: ['Interrupted. Nothing was started.'],
  };
}

// ------------------------------------------------------------------------ list commands

async function projectsList(ctx: Context): Promise<Outcome3> {
  const res = await read(
    ctx,
    'projects list',
    '/api/projects',
    'listing projects',
    parseProjects,
    'query-failed',
  );
  if (!res.ok) return res.result;
  const projects = res.value;
  const out =
    projects.length === 0
      ? ['No projects yet. Create one in the web interface, or run: npm run demo:seed']
      : table(
          ['ID', 'NAME', 'BASE URL'],
          projects.map((p) => [p.id, plain(p.name, 60), plain(p.baseUrl, 80)]),
        );
  return {
    command: 'projects list',
    outcome: 'ok',
    exitCode: 0,
    apiUrl: ctx.api,
    data: { projects },
    out,
  };
}

async function journeysList(ctx: Context, projectId: string): Promise<Outcome3> {
  const command = 'journeys list';
  const project = await read(
    ctx,
    command,
    `/api/projects/${projectId}`,
    'reading the project',
    parseProject,
    'query-failed',
  );
  if (!project.ok) return project.result;
  const res = await read(
    ctx,
    command,
    `/api/journeys?projectId=${encodeURIComponent(projectId)}`,
    'listing journeys',
    parseJourneys,
    'query-failed',
  );
  if (!res.ok) return res.result;
  const journeys = res.value.filter((j) => j.projectId === projectId);
  if (journeys.length !== res.value.length) {
    return readFailure(
      ctx,
      command,
      { kind: 'response', status: 200, json: undefined },
      'listing journeys (journeys of another project were returned)',
      'query-failed',
    );
  }
  const out = [
    `Project: ${plain(project.value.name)} (${project.value.id})`,
    ...(journeys.length === 0
      ? ['No journeys in this project yet.']
      : table(
          ['ID', 'NAME', 'VIEWPORT', 'STEPS'],
          journeys.map((j) => [j.id, plain(j.name, 60), j.viewport, String(j.stepCount)]),
        )),
  ];
  return {
    command,
    outcome: 'ok',
    exitCode: 0,
    apiUrl: ctx.api,
    data: { project: project.value, journeys },
    out,
  };
}

// --------------------------------------------------------------------- run description

function visualJson(visual: VisualView | { reason: string }) {
  return 'reason' in visual
    ? { available: false, reason: visual.reason }
    : {
        available: true,
        overall: visual.overall,
        total: visual.total,
        counts: visual.counts,
      };
}

/** The `run` object of the JSON envelope. Unknown things are null, never omitted or guessed. */
function runJson(
  id: string | null,
  run: RunView | undefined,
  confirmedTerminal: boolean,
  visual: VisualView | { reason: string } | undefined,
) {
  return {
    id,
    state: run?.status ?? 'unknown',
    confirmedTerminal,
    project: run ? { id: run.projectId, name: run.projectName } : null,
    journey: run ? { id: run.journeyId, name: run.journeyName } : null,
    viewport: run?.viewport ?? null,
    startedAt: run?.startedAt ?? null,
    finishedAt: run?.finishedAt ?? null,
    durationMs: run?.durationMs ?? null,
    steps: run?.steps ?? null,
    failedStep: run?.failedStep ?? null,
    serverError: run?.error ?? null,
    evidence: run?.evidence ?? null,
    visual: visual ? visualJson(visual) : null,
    accessibility: run
      ? run.accessibility === undefined
        ? { requested: false }
        : {
            requested: true,
            status: run.accessibility.status,
            reason: run.accessibility.reason ?? null,
            violationRules: run.accessibility.violationRules ?? null,
            needsReviewRules: run.accessibility.needsReviewRules ?? null,
          }
      : null,
  };
}

async function readVisual(
  ctx: Context,
  runId: string,
  remainingMs: number,
): Promise<VisualView | { reason: string }> {
  if (remainingMs <= 0) return { reason: 'not read: the waiting time was used up' };
  const res = await call(ctx, `/api/visual/runs/${runId}`, remainingMs);
  if (res.kind === 'response' && res.status === 200) {
    const visual = parseVisual(res.json);
    if (visual) return visual;
    return { reason: 'the service sent an unexpected answer' };
  }
  if (res.kind === 'failed') return { reason: `the read failed (${res.reason})` };
  const error = parseErrorBody(res.json);
  return { reason: error ? error.message : `HTTP ${res.status}` };
}

const inspectHint = (runId: string) => `${CLI_COMMAND} status --run ${runId}`;

// ------------------------------------------------------------------------ status command

async function statusCommand(ctx: Context, runId: string): Promise<Outcome3> {
  const command = 'status';
  const res = await call(ctx, `/api/runs/${runId}`, ctx.requestTimeoutMs);
  if (res.kind === 'response' && res.status === 200) {
    const run = parseRun(res.json);
    if (run && run.id === runId) {
      const terminal = isTerminal(run.status);
      const visual = terminal
        ? await readVisual(ctx, run.id, ctx.requestTimeoutMs)
        : { reason: 'the run has not finished' };
      const out = [
        ...runSummaryLines(run, visual, terminal),
        terminal
          ? 'The command succeeded (exit 0); the run state above is the journey result.'
          : 'The run is still in progress. Check again later.',
      ];
      return {
        command,
        outcome: 'ok',
        exitCode: 0,
        apiUrl: ctx.api,
        nextAction: terminal ? undefined : inspectHint(run.id),
        data: { run: runJson(run.id, run, terminal, visual) },
        out,
      };
    }
  }
  return readFailure(ctx, command, res, 'reading the run', 'query-failed');
}

// -------------------------------------------------------------------------- run command

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });

async function runCommand(
  ctx: Context,
  projectId: string,
  journeyId: string,
  waitSeconds: number | undefined,
): Promise<Outcome3> {
  const command = 'run';

  // 1. Read-only checks first. Nothing has been started if any of these fail.
  const info = await read(
    ctx,
    command,
    '/api/runner',
    'reading the service settings',
    parseRunnerInfo,
    'not-started',
  );
  if (!info.ok) return info.result;
  const project = await read(
    ctx,
    command,
    `/api/projects/${projectId}`,
    'reading the project',
    parseProject,
    'not-started',
  );
  if (!project.ok) return project.result;
  const journey = await read(
    ctx,
    command,
    `/api/journeys/${journeyId}`,
    'reading the journey',
    parseJourney,
    'not-started',
  );
  if (!journey.ok) return journey.result;
  if (journey.value.projectId !== project.value.id) {
    const message = `Journey ${journeyId} does not belong to project ${projectId}. List its journeys with: ${CLI_COMMAND} journeys list --project ${projectId}`;
    return {
      command,
      outcome: 'not-started',
      exitCode: 2,
      apiUrl: ctx.api,
      error: { code: 'journey_not_in_project', message },
      err: [`Error: ${message}`],
    };
  }

  // 2. The waiting budget starts here, just before the single start request.
  const waitMs =
    (waitSeconds ?? Math.ceil(info.value.runMs / 1000) + WAIT_MARGIN_MS / 1000) * 1000;
  const deadline = Date.now() + waitMs;
  const remaining = () => deadline - Date.now();
  progress(
    ctx,
    `Starting ${plain(journey.value.name)} (${journey.value.id}) in ${plain(project.value.name)}; waiting at most ${Math.round(waitMs / 1000)} s.`,
  );

  // 3. One start request. It is never repeated.
  const start = await call(ctx, '/api/runs', remaining(), {
    method: 'POST',
    body: { journeyId },
  });

  let accepted: RunView | undefined;
  if (start.kind === 'response') {
    const error = parseErrorBody(start.json);
    if (start.status >= 400 && start.status < 500 && error) {
      const lines = [
        `The service did not start the run: ${plain(error.message)} [${plain(error.code)}]`,
      ];
      if (error.code === 'run_busy') {
        lines.push(
          'Only one run can be active at a time. Wait for it to finish and try again.',
        );
      }
      return {
        command,
        outcome: 'rejected',
        exitCode: 2,
        apiUrl: ctx.api,
        error,
        data: { run: runJson(null, undefined, false, undefined) },
        err: lines,
      };
    }
    if (start.status === 202) {
      const run = parseRun(start.json);
      if (run && run.journeyId === journeyId) accepted = run;
    }
  } else if (start.reason === 'aborted') {
    return {
      command,
      outcome: 'interrupted',
      exitCode: 130,
      apiUrl: ctx.api,
      error: {
        code: 'interrupted',
        message: 'Interrupted while the start request was in flight.',
      },
      nextAction: `The service may or may not have accepted the run. Check the Runs page of the web interface; do not assume it did not start.`,
      data: { run: runJson(null, undefined, false, undefined) },
      err: [
        'Interrupted while the start request was in flight: it is NOT known whether the service accepted the run.',
      ],
    };
  }

  if (!accepted) {
    const message =
      start.kind === 'failed'
        ? `The start request got no usable answer (${start.reason}). The service may or may not have started the run.`
        : `The service answered the start request with something unexpected (HTTP ${start.status}). It may or may not have started the run.`;
    return {
      command,
      outcome: 'unconfirmed',
      exitCode: 3,
      apiUrl: ctx.api,
      error: { code: 'start_unconfirmed', message },
      nextAction:
        'Do not start it again yet. Check the Runs page of the web interface (or run `status` if you know the run id) to see whether a run exists.',
      data: { run: runJson(null, undefined, false, undefined) },
      err: [`Error: ${message}`],
    };
  }

  // 4. Accepted: the run id is known from now on and is shown at once.
  const runId = accepted.id;
  progress(ctx, `Run accepted: ${runId}. Check it any time with: ${inspectHint(runId)}`);

  let last: RunView = accepted;
  let failures = 0;
  let announced = -1;
  for (;;) {
    if (ctx.signal.aborted) return interruptedAfterAccept(ctx, runId, last);
    const left = remaining();
    if (left <= 0)
      return unconfirmedAfterAccept(ctx, runId, last, 'wait_deadline', waitMs);
    const res = await call(ctx, `/api/runs/${runId}`, left);
    if (res.kind === 'failed' && res.reason === 'aborted') {
      return interruptedAfterAccept(ctx, runId, last);
    }
    let reason: string | undefined;
    if (res.kind === 'response' && res.status === 200) {
      const run = parseRun(res.json);
      if (run && run.id === runId) {
        failures = 0;
        last = run;
        if (isTerminal(run.status)) return finish(ctx, run, remaining());
        const done = run.steps.passed + run.steps.failed;
        if (done !== announced) {
          announced = done;
          progress(ctx, `  running: ${done} of ${run.steps.total} steps finished`);
        }
      } else {
        reason = 'an unexpected answer';
      }
    } else if (res.kind === 'response' && res.status === 404) {
      return unconfirmedAfterAccept(ctx, runId, last, 'run_not_found', waitMs);
    } else {
      reason = res.kind === 'failed' ? res.reason : `HTTP ${res.status}`;
    }
    if (reason !== undefined) {
      failures += 1;
      progress(
        ctx,
        `  could not read the run (${reason}); attempt ${failures} of ${MAX_POLL_FAILURES}`,
      );
      if (failures >= MAX_POLL_FAILURES) {
        return unconfirmedAfterAccept(ctx, runId, last, 'access_lost', waitMs);
      }
    }
    await sleep(Math.min(ctx.pollMs, Math.max(0, remaining())), ctx.signal);
  }
}

async function finish(
  ctx: Context,
  run: RunView,
  remainingMs: number,
): Promise<Outcome3> {
  const visual = await readVisual(ctx, run.id, remainingMs);
  const passed = run.status === 'passed';
  const lines = runSummaryLines(run, visual, true);
  if (passed) {
    lines.push(
      'Exit code 0 means the journey passed. Visual and accessibility results are separate: see the lines above.',
    );
  }
  return {
    command: 'run',
    outcome: passed ? 'passed' : 'not-passed',
    exitCode: passed ? 0 : 1,
    apiUrl: ctx.api,
    nextAction: passed
      ? undefined
      : `Open the Runs page of the web interface for the failed step and its screenshot, or run: ${inspectHint(run.id)}`,
    data: { run: runJson(run.id, run, true, visual) },
    out: lines,
  };
}

function unconfirmedAfterAccept(
  ctx: Context,
  runId: string,
  last: RunView,
  code: 'wait_deadline' | 'run_not_found' | 'access_lost',
  waitMs: number,
): Outcome3 {
  const message = {
    wait_deadline: `The run was accepted (${runId}) but had not finished within ${Math.round(waitMs / 1000)} s. The service keeps ownership of the run; it may still be running.`,
    run_not_found: `The run was accepted (${runId}) but the service now says it does not exist.`,
    access_lost: `The run was accepted (${runId}) but the service could not be read ${MAX_POLL_FAILURES} times in a row.`,
  }[code];
  return {
    command: 'run',
    outcome: 'unconfirmed',
    exitCode: 3,
    apiUrl: ctx.api,
    error: { code, message },
    nextAction: `Look again later with: ${inspectHint(runId)}`,
    data: { run: runJson(runId, last, false, undefined) },
    out: [
      runHeadline(last).replace(/: .*/, ': OUTCOME NOT CONFIRMED'),
      `Last state seen: ${last.status}`,
    ],
    err: [`Warning: ${message}`],
  };
}

function interruptedAfterAccept(ctx: Context, runId: string, last: RunView): Outcome3 {
  return {
    command: 'run',
    outcome: 'interrupted',
    exitCode: 130,
    apiUrl: ctx.api,
    error: { code: 'interrupted', message: `Stopped waiting for run ${runId}.` },
    nextAction: `Stopping the CLI does not cancel the run: the service keeps it. Look at it with: ${inspectHint(runId)}`,
    data: { run: runJson(runId, last, false, undefined) },
    err: [
      `Interrupted. Run ${runId} was accepted; the CLI stopped waiting. This does not cancel it and does not change its saved record.`,
      `Last state seen: ${last.status}`,
    ],
  };
}

export type { CommandName };

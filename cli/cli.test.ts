// @vitest-environment node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server/app.ts';
import { createDemoServer } from '../server/demo/demoServer.ts';
import { DEFAULT_LIMITS } from '../server/runner/config.ts';
import type { RunnerLimits } from '../server/runner/config.ts';
import { RunManager } from '../server/runner/runManager.ts';
import { JsonStore } from '../server/store.ts';
import type { StepInput } from '../shared/types.ts';
import { parseCli } from './args.ts';
import { runCli } from './commands.ts';
import { plain } from './format.ts';

/**
 * Day 13: the command-line client.
 *
 * Three kinds of test, kept apart on purpose:
 *  1. Pure parsing.
 *  2. SIMULATED transport: a scripted fake HTTP service, to force lost answers, redirects, malformed
 *     bodies and endless runs that the real service would not produce on demand.
 *  3. INTEGRATED: the real API, real run manager and real Chromium against the demo site,
 *     both in-process and through real child processes (`node cli/main.ts` and `npm run`).
 * A journey that is meant to fail passes its test only when the CLI reports that failure.
 */

const ROOT = path.resolve(import.meta.dirname, '..');
const T = 90_000;

interface Captured {
  code: number;
  out: string;
  err: string;
}

async function invoke(
  args: string[],
  options: {
    signal?: AbortSignal;
    env?: NodeJS.ProcessEnv;
    pollMs?: number;
    requestTimeoutMs?: number;
    onErr?: (text: string) => void;
  } = {},
): Promise<Captured> {
  let out = '';
  let err = '';
  const code = await runCli(
    args,
    options.env ?? {},
    {
      out: (text) => void (out += text),
      err: (text) => {
        err += text;
        options.onErr?.(text);
      },
    },
    options.signal ?? new AbortController().signal,
    {
      pollMs: options.pollMs ?? 20,
      requestTimeoutMs: options.requestTimeoutMs ?? 2_000,
      version: '0.0.0-test',
    },
  );
  return { code, out, err };
}

const json = (captured: Captured): Record<string, any> => JSON.parse(captured.out); // eslint-disable-line @typescript-eslint/no-explicit-any

// ------------------------------------------------------------------------------------ 1. parsing

describe('argument parsing', () => {
  const error = (argv: string[]) => {
    const parsed = parseCli(argv);
    expect(parsed.kind).toBe('error');
    return parsed.kind === 'error' ? parsed.message : '';
  };

  it('accepts the four commands with their required options', () => {
    expect(parseCli(['projects', 'list']).kind).toBe('command');
    expect(parseCli(['journeys', 'list', '--project', 'p-1']).kind).toBe('command');
    expect(
      parseCli(['run', '--project', 'p1', '--journey', 'j1', '--json']),
    ).toMatchObject({
      kind: 'command',
      command: 'run',
      json: true,
      project: 'p1',
      journey: 'j1',
    });
    expect(parseCli(['status', '--run=r_9'])).toMatchObject({ run: 'r_9' });
  });

  it('rejects unknown options, unknown commands and missing arguments with guidance', () => {
    expect(error(['projects', 'list', '--bogus'])).toMatch(/--bogus/);
    expect(error(['frobnicate'])).toMatch(/Unknown command "frobnicate"/);
    expect(error([])).toMatch(/No command/);
    expect(error(['run', '--project', 'p1'])).toMatch(/needs --journey/);
    expect(error(['status'])).toMatch(/needs --run/);
    expect(error(['journeys', 'list'])).toMatch(/needs --project/);
    expect(error(['run', '--project', '--journey', 'j1'])).toBeTruthy();
    expect(error(['projects', 'list', '--project', 'p1'])).toMatch(
      /not valid for "projects list"/,
    );
    expect(error(['status', '--run', 'a/b'])).toMatch(/must be an id/);
    expect(error(['status', '--run', ''])).toMatch(/needs a value/);
  });

  it('never starts anything from a name: only ids are accepted, one journey at a time', () => {
    expect(error(['run', '--project', 'p1', '--journey', 'Start task'])).toMatch(
      /must be an id/,
    );
    expect(error(['run', '--project', 'p1', 'j1'])).toMatch(/Unknown command/);
  });

  it('validates --wait-seconds as whole seconds in a documented range', () => {
    const base = ['run', '--project', 'p', '--journey', 'j'];
    expect(parseCli([...base, '--wait-seconds', '90'])).toMatchObject({
      waitSeconds: 90,
    });
    for (const bad of ['0', '-5', '1.5', 'soon', '86401', '1e3']) {
      expect(error([...base, '--wait-seconds', bad])).toMatch(/wait-seconds/);
    }
  });

  it('answers --help and --version without a command', () => {
    expect(parseCli(['--help'])).toEqual({ kind: 'help', topic: undefined });
    expect(parseCli(['run', '--help'])).toEqual({ kind: 'help', topic: 'run' });
    expect(parseCli(['--version'])).toEqual({ kind: 'version' });
  });

  it('shows service text as plain text only', () => {
    expect(plain('Shop\u001b[31m RED\u001b[0m\r\nfake line‮')).toBe(
      'Shop [31m RED [0m fake line',
    );
    expect(plain('x'.repeat(500)).length).toBe(200);
  });
});

// ------------------------------------------------------------------ 2. simulated transport

interface Hit {
  method: string;
  url: string;
}
type Handler = (req: http.IncomingMessage, res: http.ServerResponse, hit: Hit) => void;

let fake: http.Server;
let fakeBase = '';
let hits: Hit[] = [];
let fakeHandler: Handler = () => {};

const send = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

const project = { id: 'p1', name: 'Demo', baseUrl: 'http://127.0.0.1:4180' };
const journey = {
  id: 'j1',
  projectId: 'p1',
  name: 'Start task',
  viewport: 'desktop',
  steps: [{}, {}, {}],
};
const steps = (...statuses: string[]) =>
  statuses.map((status, index) => ({ stepId: `s${index}`, position: index + 1, status }));
const runRecord = (status: string, stepStatuses = ['pending', 'pending', 'pending']) => ({
  id: 'run-1',
  status,
  projectId: 'p1',
  journeyId: 'j1',
  viewport: 'desktop',
  startedAt: '2026-12-15T10:00:00.000Z',
  project: { name: 'Demo' },
  journey: { name: 'Start task' },
  steps: steps(...stepStatuses),
  evidence: { screenshots: [] },
  notes: [],
});
const notFound = { error: { code: 'not_found', message: 'Not found.' } };

/** A well-behaved fake service; individual tests override only the part they want to break. */
function standard(overrides: Partial<Record<string, Handler>> = {}): Handler {
  return (req, res, hit) => {
    const route = `${hit.method} ${hit.url.split('?')[0]}`;
    const custom = overrides[route];
    if (custom) return custom(req, res, hit);
    if (route === 'GET /api/runner')
      return send(res, 200, {
        activeRunId: null,
        approvedOrigins: [],
        limits: { runMs: 60_000 },
      });
    if (route === 'GET /api/projects/p1') return send(res, 200, project);
    if (route === 'GET /api/journeys/j1') return send(res, 200, journey);
    if (route === 'GET /api/projects') return send(res, 200, [project]);
    if (route === 'GET /api/journeys') return send(res, 200, [journey]);
    return send(res, 404, notFound);
  };
}

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const hit = { method: req.method ?? '', url: req.url ?? '' };
    hits.push(hit);
    fakeHandler(req, res, hit);
  });
  await new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve));
  fakeBase = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
});
afterAll(async () => {
  fake.closeAllConnections();
  await new Promise<void>((resolve) => fake.close(() => resolve()));
});
beforeEach(() => {
  hits = [];
  fakeHandler = standard();
});

const RUN_ARGS = ['run', '--project', 'p1', '--journey', 'j1'];
const posts = () => hits.filter((hit) => hit.method === 'POST');

describe('simulated transport: the service is a scripted fake', () => {
  it('lists projects and journeys with ids next to names', async () => {
    const projects = await invoke(['projects', 'list', '--api', fakeBase]);
    expect(projects.code).toBe(0);
    expect(projects.out).toMatch(/ID\s+NAME\s+BASE URL/);
    expect(projects.out).toMatch(/p1\s+Demo\s+http:\/\/127\.0\.0\.1:4180/);

    const journeys = await invoke([
      'journeys',
      'list',
      '--project',
      'p1',
      '--api',
      fakeBase,
      '--json',
    ]);
    expect(journeys.code).toBe(0);
    expect(json(journeys)).toMatchObject({
      schemaVersion: 1,
      command: 'journeys list',
      outcome: 'ok',
      exitCode: 0,
      project: { id: 'p1' },
      journeys: [{ id: 'j1', name: 'Start task', viewport: 'desktop', stepCount: 3 }],
    });
  });

  it('reports a missing project as exit 2 and a down service with the start command', async () => {
    const missing = await invoke([
      'journeys',
      'list',
      '--project',
      'nope',
      '--api',
      fakeBase,
    ]);
    expect(missing.code).toBe(2);
    expect(missing.err).toMatch(/not_found/);

    const down = await invoke(['projects', 'list', '--api', 'http://127.0.0.1:1']);
    expect(down.code).toBe(2);
    expect(down.err).toMatch(/Could not reach the JourneyLedger service/);
    expect(down.err).toMatch(/npm run dev/);
  });

  it('refuses an API address that is not local, has credentials or a path', async () => {
    for (const address of [
      'http://example.com:8787',
      'http://user:pw@127.0.0.1:1',
      'http://127.0.0.1:1/api',
      'ftp://127.0.0.1',
    ]) {
      const result = await invoke(['projects', 'list', '--api', address, '--json']);
      expect(result.code).toBe(2);
      expect(json(result)).toMatchObject({
        outcome: 'usage-error',
        error: { code: 'bad_api_address' },
      });
    }
    expect(hits).toHaveLength(0);
  });

  it('does not follow a redirect and does not treat it as a result', async () => {
    fakeHandler = standard({
      'GET /api/projects': (_req, res) => {
        res.writeHead(302, { Location: 'http://127.0.0.1:1/elsewhere' });
        res.end();
      },
    });
    const result = await invoke(['projects', 'list', '--api', fakeBase, '--json']);
    expect(result.code).toBe(2);
    expect(json(result).error.code).toBe('unexpected_redirect');
  });

  it('does not accept a body of the wrong shape as a successful list', async () => {
    fakeHandler = standard({
      'GET /api/projects': (_req, res) => send(res, 200, [{ id: 'p1' }]),
    });
    const result = await invoke(['projects', 'list', '--api', fakeBase, '--json']);
    expect(result.code).toBe(2);
    expect(json(result).error.code).toBe('unexpected_response');
    fakeHandler = standard({
      'GET /api/projects': (_req, res) => send(res, 200, '<html>not json</html>'),
    });
    expect((await invoke(['projects', 'list', '--api', fakeBase])).code).toBe(2);
  });

  it('a lost start acknowledgement is exit 3 and the start request is sent exactly once', async () => {
    fakeHandler = standard({
      'POST /api/runs': (req) => {
        // The service "accepted" it, but the answer never arrives.
        req.socket.destroy();
      },
    });
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json']);
    expect(result.code).toBe(3);
    expect(posts()).toHaveLength(1);
    const body = json(result);
    expect(body).toMatchObject({
      outcome: 'unconfirmed',
      exitCode: 3,
      error: { code: 'start_unconfirmed' },
      run: { id: null, state: 'unknown', confirmedTerminal: false },
    });
    expect(body.nextAction).toMatch(/Do not start it again/);
    // It did not guess a run by looking at history.
    expect(hits.some((hit) => hit.url.startsWith('/api/runs?'))).toBe(false);
  });

  it('a malformed acceptance is unconfirmed, not a success, and still sent once', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) =>
        send(res, 202, { id: 'run-1', status: 'who knows' }),
    });
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json']);
    expect(result.code).toBe(3);
    expect(json(result).run.id).toBeNull();
    expect(posts()).toHaveLength(1);
  });

  it('shows a busy service and a missing journey as understandable rejections (nothing is retried)', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) =>
        send(res, 409, {
          error: { code: 'run_busy', message: 'Another run is already in progress.' },
        }),
    });
    const busy = await invoke([...RUN_ARGS, '--api', fakeBase]);
    expect(busy.code).toBe(2);
    expect(busy.err).toMatch(/Another run is already in progress/);
    expect(busy.err).toMatch(/one run can be active/);
    expect(posts()).toHaveLength(1);

    hits = [];
    const missing = await invoke([
      'run',
      '--project',
      'p1',
      '--journey',
      'ghost',
      '--api',
      fakeBase,
      '--json',
    ]);
    expect(missing.code).toBe(2);
    expect(json(missing)).toMatchObject({
      outcome: 'not-started',
      error: { code: 'not_found' },
    });
    expect(posts()).toHaveLength(0);
  });

  it('refuses a journey that belongs to another project before starting anything', async () => {
    fakeHandler = standard({
      'GET /api/journeys/j1': (_req, res) =>
        send(res, 200, { ...journey, projectId: 'other' }),
    });
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json']);
    expect(result.code).toBe(2);
    expect(json(result).error.code).toBe('journey_not_in_project');
    expect(posts()).toHaveLength(0);
  });

  it('a wait deadline is exit 3 with the run id, and the CLI changes nothing on the service', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) => send(res, 202, runRecord('running')),
      'GET /api/runs/run-1': (_req, res) =>
        send(res, 200, runRecord('running', ['passed', 'pending', 'pending'])),
    });
    const started = Date.now();
    const result = await invoke([
      ...RUN_ARGS,
      '--wait-seconds',
      '1',
      '--api',
      fakeBase,
      '--json',
    ]);
    const elapsed = Date.now() - started;
    expect(result.code).toBe(3);
    expect(elapsed).toBeGreaterThanOrEqual(900);
    expect(elapsed).toBeLessThan(5_000);
    expect(json(result)).toMatchObject({
      outcome: 'unconfirmed',
      error: { code: 'wait_deadline' },
      run: { id: 'run-1', state: 'running', confirmedTerminal: false },
    });
    expect(result.err).toMatch(/Run accepted: run-1/);
    // Only reads, and exactly one start. No cancel, no update.
    expect(hits.filter((hit) => !['GET', 'POST'].includes(hit.method))).toHaveLength(0);
    expect(posts()).toHaveLength(1);
  });

  it('a request that never answers cannot outlive the waiting time', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) => send(res, 202, runRecord('running')),
      'GET /api/runs/run-1': () => {
        /* never answers */
      },
    });
    const started = Date.now();
    const result = await invoke(
      [...RUN_ARGS, '--wait-seconds', '1', '--api', fakeBase, '--json'],
      {
        requestTimeoutMs: 10_000,
      },
    );
    expect(result.code).toBe(3);
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(json(result).run.id).toBe('run-1');
  });

  it('repeated unreadable answers after acceptance end as exit 3 with the run id kept', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) => send(res, 202, runRecord('running')),
      'GET /api/runs/run-1': (_req, res) =>
        send(res, 200, { id: 'run-1', status: 'running' }),
    });
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json'], {
      pollMs: 5,
    });
    expect(result.code).toBe(3);
    expect(json(result)).toMatchObject({
      error: { code: 'access_lost' },
      run: { id: 'run-1' },
    });
    expect(posts()).toHaveLength(1);
  });

  it('survives a brief read failure while polling (safe reads are retried) and reports the final result', async () => {
    let reads = 0;
    fakeHandler = standard({
      'POST /api/runs': (_req, res) => send(res, 202, runRecord('running')),
      'GET /api/runs/run-1': (req, res) => {
        reads += 1;
        if (reads === 1) return req.socket.destroy();
        if (reads === 2)
          return send(res, 200, runRecord('running', ['passed', 'pending', 'pending']));
        return send(res, 200, runRecord('passed', ['passed', 'passed', 'passed']));
      },
      'GET /api/visual/runs/run-1': (_req, res) => send(res, 404, notFound),
    });
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json']);
    expect(result.code).toBe(0);
    expect(json(result)).toMatchObject({
      outcome: 'passed',
      run: {
        id: 'run-1',
        state: 'passed',
        confirmedTerminal: true,
        visual: { available: false },
      },
    });
    expect(posts()).toHaveLength(1);
  });

  it('an interrupt stops all client activity, keeps the run id and does not cancel anything', async () => {
    fakeHandler = standard({
      'POST /api/runs': (_req, res) => send(res, 202, runRecord('running')),
      'GET /api/runs/run-1': (_req, res) => send(res, 200, runRecord('running')),
    });
    const controller = new AbortController();
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json'], {
      signal: controller.signal,
      onErr: (text) => {
        if (text.includes('Run accepted')) setTimeout(() => controller.abort(), 100);
      },
    });
    expect(result.code).toBe(130);
    expect(json(result)).toMatchObject({
      outcome: 'interrupted',
      exitCode: 130,
      run: { id: 'run-1', confirmedTerminal: false },
    });
    expect(json(result).nextAction).toMatch(/does not cancel/);
    // A request that was already on its way when the interrupt arrived may still be logged by the
    // fake server a moment later; let it land, then check that nothing new is sent.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const seen = hits.length;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(hits.length).toBe(seen); // no more polling after the interrupt
    expect(hits.filter((hit) => !['GET', 'POST'].includes(hit.method))).toHaveLength(0);
    expect(posts()).toHaveLength(1);
  });

  it('an interrupt while the start request is in flight says acceptance is unknown', async () => {
    fakeHandler = standard({
      'POST /api/runs': () => {
        /* hangs */
      },
    });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 300);
    const result = await invoke([...RUN_ARGS, '--api', fakeBase, '--json'], {
      signal: controller.signal,
      requestTimeoutMs: 10_000,
    });
    expect(result.code).toBe(130);
    expect(json(result).run.id).toBeNull();
    expect(result.err).toMatch(/NOT known whether/);
    expect(posts()).toHaveLength(1);
  });

  it('status reports a running run and a finished run, both with exit 0', async () => {
    fakeHandler = standard({
      'GET /api/runs/run-1': (_req, res) =>
        send(res, 200, runRecord('running', ['passed', 'pending', 'pending'])),
    });
    const running = await invoke([
      'status',
      '--run',
      'run-1',
      '--api',
      fakeBase,
      '--json',
    ]);
    expect(running.code).toBe(0);
    expect(json(running)).toMatchObject({
      command: 'status',
      outcome: 'ok',
      run: {
        id: 'run-1',
        state: 'running',
        confirmedTerminal: false,
        steps: { passed: 1, pending: 2, total: 3 },
      },
    });

    fakeHandler = standard({
      'GET /api/runs/run-1': (_req, res) =>
        send(res, 200, runRecord('failed', ['passed', 'failed', 'skipped'])),
      'GET /api/visual/runs/run-1': (_req, res) => send(res, 404, notFound),
    });
    const failed = await invoke(['status', '--run', 'run-1', '--api', fakeBase]);
    expect(failed.code).toBe(0); // the query worked; the journey state is in the text
    expect(failed.out).toMatch(/Run run-1: FAILED/);
    expect(failed.out).toMatch(/First failed step: 2/);
    expect(failed.out).toMatch(/Accessibility scan: not requested/);
    expect(failed.out).toMatch(/the query worked|exit 0/);
  });

  it('status of an unknown run is exit 2', async () => {
    const result = await invoke(['status', '--run', 'nope', '--api', fakeBase]);
    expect(result.code).toBe(2);
    expect(result.err).toMatch(/not_found/);
  });

  it('prints names from the service as plain text, with no escape sequences', async () => {
    fakeHandler = standard({
      'GET /api/runs/run-1': (_req, res) =>
        send(res, 200, {
          ...runRecord('passed', ['passed', 'passed', 'passed']),
          project: { name: 'Shop\u001b[2J\u001b]0;pwned\u0007' },
        }),
      'GET /api/visual/runs/run-1': (_req, res) => send(res, 404, notFound),
    });
    const result = await invoke(['status', '--run', 'run-1', '--api', fakeBase]);
    expect(result.out).not.toContain('\u001b');
    expect(result.out).not.toContain('\u0007');
  });
});

// ------------------------------------------------------------------------ 3. integrated

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 1_500,
  navigationMs: 5_000,
  runMs: 30_000,
};
const BUTTON = '[data-testid="start-button"]';
const STATUS = '[data-testid="status"]';
const passing: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: BUTTON },
  { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
];
const failing: StepInput[] = [
  { type: 'navigate', path: '/' },
  { type: 'assert-text', selector: STATUS, expectedText: 'This text never appears' },
  { type: 'click', selector: BUTTON },
];

describe('integrated: real service, real run manager, real Chromium, demo site', () => {
  let demo: ReturnType<typeof createDemoServer>;
  let demoOrigin = '';
  let dir: string;
  let store: JsonStore;
  let runner: RunManager;
  let server: http.Server;
  let base = '';
  let gate: Promise<void> | undefined;
  let release: (() => void) | undefined;

  beforeAll(async () => {
    demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
    await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
    demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await demo.close();
  });

  async function startService(options: { gated?: boolean } = {}) {
    dir = await mkdtemp(path.join(os.tmpdir(), 'jl-cli-'));
    store = new JsonStore({ filePath: path.join(dir, 'journeyledger.json') });
    if (options.gated) gate = new Promise<void>((resolve) => (release = resolve));
    runner = new RunManager({
      store,
      approvedOrigins: [demoOrigin],
      limits: FAST,
      ...(options.gated
        ? {
            // SIMULATED browser: the run stays "running" until the test opens the gate.
            launchBrowser: async () => {
              await gate;
              throw new Error('released without a browser');
            },
          }
        : {}),
    });
    server = createApiServer(store, runner);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }
  afterEach(async () => {
    release?.();
    release = undefined;
    gate = undefined;
    await runner?.idle();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    await rm(dir, { recursive: true, force: true });
  });

  async function seed(steps: StepInput[]) {
    const p = await store.createProject({ name: 'CLI demo', baseUrl: demoOrigin });
    const j = await store.createJourney({
      projectId: p.id,
      name: 'Start task',
      viewport: 'desktop',
      steps,
    });
    return { p, j };
  }

  it(
    'REAL: a passing journey exits 0 and the saved run agrees',
    async () => {
      await startService();
      const { p, j } = await seed(passing);
      const result = await invoke(
        ['run', '--project', p.id, '--journey', j.id, '--api', base, '--json'],
        { pollMs: 200 },
      );
      expect(result.code).toBe(0);
      const body = json(result);
      expect(body).toMatchObject({
        schemaVersion: 1,
        outcome: 'passed',
        exitCode: 0,
        run: {
          state: 'passed',
          confirmedTerminal: true,
          steps: { total: 3, passed: 3, failed: 0 },
          evidence: { status: 'complete', captured: 3, expected: 3 },
          accessibility: { requested: false },
          visual: { available: true, overall: 'unreviewed' },
        },
      });
      const saved = await store.getRun(body.run.id);
      expect(saved.status).toBe('passed');
      // The CLI added nothing: one run, no baselines approved, no comparison, no scan.
      expect(await store.listRuns()).toHaveLength(1);
      expect(saved.accessibility).toBeUndefined();
      expect(result.err).toMatch(new RegExp(`Run accepted: ${body.run.id}`));
    },
    T,
  );

  it(
    'REAL: a journey that fails is exit 1 (the test passes because the CLI reports the failure)',
    async () => {
      await startService();
      const { p, j } = await seed(failing);
      const result = await invoke(
        ['run', '--project', p.id, '--journey', j.id, '--api', base],
        { pollMs: 200 },
      );
      expect(result.code).toBe(1);
      expect(result.out).toMatch(/: FAILED/);
      expect(result.out).toMatch(/Steps: 1 passed, 1 failed, 1 skipped/);
      expect(result.out).toMatch(/First failed step: 2/);
      expect(result.out).toMatch(/Screenshots: 2 of 2 captured/);
      expect(result.err).toMatch(/Next: Open the Runs page/);
      const [saved] = await store.listRuns();
      expect(saved?.status).toBe('failed');
    },
    T,
  );

  it(
    'REAL: a second run while one is active is a confirmed rejection (exit 2)',
    async () => {
      await startService();
      const { p, j } = await seed(passing);
      const first = await runner.start(j.id); // occupies the single run slot
      const result = await invoke([
        'run',
        '--project',
        p.id,
        '--journey',
        j.id,
        '--api',
        base,
        '--json',
      ]);
      expect(result.code).toBe(2);
      expect(json(result)).toMatchObject({
        outcome: 'rejected',
        error: { code: 'run_busy' },
      });
      await runner.idle();
      expect(await store.listRuns()).toHaveLength(1);
      expect((await store.getRun(first.id)).status).toBe('passed');
    },
    T,
  );

  it(
    'REAL service, SIMULATED browser: a wait deadline leaves the saved run untouched, and the service finishes it',
    async () => {
      await startService({ gated: true });
      const { p, j } = await seed(passing);
      const result = await invoke(
        [
          'run',
          '--project',
          p.id,
          '--journey',
          j.id,
          '--wait-seconds',
          '1',
          '--api',
          base,
          '--json',
        ],
        { pollMs: 100 },
      );
      expect(result.code).toBe(3);
      const id = json(result).run.id as string;
      expect((await store.getRun(id)).status).toBe('running'); // not rewritten as cancelled or timed out

      const status = await invoke(['status', '--run', id, '--api', base, '--json']);
      expect(status.code).toBe(0);
      expect(json(status).run).toMatchObject({
        state: 'running',
        confirmedTerminal: false,
      });

      release?.();
      await runner.idle();
      const after = await invoke(['status', '--run', id, '--api', base, '--json']);
      expect(after.code).toBe(0);
      expect(json(after).run.state).toBe('error'); // decided by the service, not by the CLI
    },
    T,
  );

  it(
    'REAL: status reports a finished run, and a list shows real ids',
    async () => {
      await startService();
      const { p, j } = await seed(passing);
      const run = await runner.start(j.id);
      await runner.idle();
      const status = await invoke(['status', '--run', run.id, '--api', base]);
      expect(status.code).toBe(0);
      expect(status.out).toMatch(/Run .*: PASSED/);
      expect(status.out).toMatch(/Steps: 3 passed, 0 failed, 0 skipped \(of 3\)/);
      const list = await invoke(['journeys', 'list', '--project', p.id, '--api', base]);
      expect(list.out).toContain(j.id);
    },
    T,
  );

  // ---- real child processes: the documented invocations and the exit codes that leave them

  const npmCli = (() => {
    const candidates = [
      process.env.npm_execpath ?? '',
      path.join(
        path.dirname(process.execPath),
        'node_modules',
        'npm',
        'bin',
        'npm-cli.js',
      ),
      path.join(
        path.dirname(process.execPath),
        '..',
        'lib',
        'node_modules',
        'npm',
        'bin',
        'npm-cli.js',
      ),
    ];
    return candidates.find((file) => file.endsWith('npm-cli.js') && existsSync(file));
  })();

  function child(
    command: string,
    args: string[],
    onStderr?: (text: string, kill: (signal: NodeJS.Signals) => void) => void,
  ): Promise<Captured> {
    return new Promise((resolve, reject) => {
      const proc = spawn(command, args, {
        cwd: ROOT,
        env: { ...process.env, CI: 'true' },
      });
      let out = '';
      let err = '';
      proc.stdout.on('data', (chunk) => (out += chunk));
      proc.stderr.on('data', (chunk) => {
        err += chunk;
        onStderr?.(String(chunk), (signal) => proc.kill(signal));
      });
      proc.on('error', reject);
      proc.on('close', (code) => resolve({ code: code ?? -1, out, err }));
    });
  }
  const viaNode = (args: string[], onStderr?: Parameters<typeof child>[2]) =>
    child(process.execPath, ['cli/main.ts', ...args], onStderr);
  const viaNpm = (args: string[]) => {
    if (!npmCli)
      throw new Error(
        'npm-cli.js was not found, so the documented npm invocation cannot be tested',
      );
    return child(process.execPath, [npmCli, 'run', '--silent', 'cli', '--', ...args]);
  };

  it('PROCESS: --version and --help exit 0; a bad option exits 2', async () => {
    const pkg = JSON.parse(
      await (
        await import('node:fs/promises')
      ).readFile(path.join(ROOT, 'package.json'), 'utf8'),
    );
    const version = await viaNode(['--version']);
    expect(version).toMatchObject({ code: 0, out: `${pkg.version}\n` });
    const help = await viaNode(['--help']);
    expect(help.code).toBe(0);
    expect(help.out).toMatch(/Exit codes:/);
    const bad = await viaNode(['run', '--nope']);
    expect(bad.code).toBe(2);
    expect(bad.err).toMatch(/--nope/);
  });

  it(
    'PROCESS: the documented quiet npm invocation prints only JSON on stdout and returns its exit code',
    async () => {
      await startService();
      const { p, j } = await seed(passing);
      const ok = await viaNpm([
        'run',
        '--project',
        p.id,
        '--journey',
        j.id,
        '--api',
        base,
        '--json',
      ]);
      expect(ok.code).toBe(0);
      expect(() => JSON.parse(ok.out)).not.toThrow(); // no npm banner in front of the JSON
      expect(JSON.parse(ok.out)).toMatchObject({ outcome: 'passed', exitCode: 0 });
      expect(ok.err).toMatch(/Run accepted:/);

      const bad = await seed(failing);
      const failed = await viaNpm([
        'run',
        '--project',
        bad.p.id,
        '--journey',
        bad.j.id,
        '--api',
        base,
        '--json',
      ]);
      expect(failed.code).toBe(1); // the exit code survives the npm wrapper
      expect(JSON.parse(failed.out)).toMatchObject({
        outcome: 'not-passed',
        exitCode: 1,
        run: { state: 'failed' },
      });

      const down = await viaNpm([
        'projects',
        'list',
        '--api',
        'http://127.0.0.1:1',
        '--json',
      ]);
      expect(down.code).toBe(2);
      expect(JSON.parse(down.out)).toMatchObject({
        outcome: 'query-failed',
        error: { code: 'service_unavailable' },
      });
    },
    T,
  );

  it(
    'PROCESS: JOURNEYLEDGER_API_URL selects the service, and list output is parseable',
    async () => {
      await startService();
      const { p } = await seed(passing);
      const listed = await new Promise<Captured>((resolve, reject) => {
        const proc = spawn(
          process.execPath,
          ['cli/main.ts', 'projects', 'list', '--json'],
          {
            cwd: ROOT,
            env: { ...process.env, JOURNEYLEDGER_API_URL: base },
          },
        );
        let out = '';
        let err = '';
        proc.stdout.on('data', (chunk) => (out += chunk));
        proc.stderr.on('data', (chunk) => (err += chunk));
        proc.on('error', reject);
        proc.on('close', (code) => resolve({ code: code ?? -1, out, err }));
      });
      expect(listed.code).toBe(0);
      expect(JSON.parse(listed.out).projects[0]).toMatchObject({
        id: p.id,
        name: 'CLI demo',
      });
    },
    T,
  );

  it.skipIf(process.platform === 'win32')(
    'PROCESS (POSIX): Ctrl+C is exit 130, keeps the run id, and the service still finishes the run',
    async () => {
      await startService({ gated: true });
      const { p, j } = await seed(passing);
      let runId = '';
      const result = await viaNode(
        ['run', '--project', p.id, '--journey', j.id, '--api', base, '--json'],
        (text, kill) => {
          const match = /Run accepted: (\S+)\./.exec(text);
          if (match && !runId) {
            runId = match[1] ?? '';
            setTimeout(() => kill('SIGINT'), 200);
          }
        },
      );
      expect(result.code).toBe(130);
      expect(JSON.parse(result.out)).toMatchObject({
        outcome: 'interrupted',
        run: { id: runId },
      });
      expect((await store.getRun(runId)).status).toBe('running'); // not rewritten by the CLI
      release?.();
      await runner.idle();
      expect((await store.getRun(runId)).status).toBe('error'); // the service kept ownership
    },
    T,
  );
});

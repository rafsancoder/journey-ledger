// @vitest-environment node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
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
import { MAX_JOURNEY_FILE_BYTES } from '../shared/journeyFile.ts';
import { runCli } from './commands.ts';

/**
 * Day 14: `journeys export` and `journeys import` (preview and --apply).
 * SIMULATED sections use a scripted fake service; INTEGRATED sections use the real API, store,
 * run manager and (for the final run) real Chromium against the demo site.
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
  options: { signal?: AbortSignal; requestTimeoutMs?: number } = {},
): Promise<Captured> {
  let out = '';
  let err = '';
  const code = await runCli(
    args,
    {},
    { out: (text) => void (out += text), err: (text) => void (err += text) },
    options.signal ?? new AbortController().signal,
    {
      pollMs: 20,
      requestTimeoutMs: options.requestTimeoutMs ?? 2_000,
      version: '0.0.0-test',
    },
  );
  return { code, out, err };
}
const json = (captured: Captured): Record<string, any> => JSON.parse(captured.out); // eslint-disable-line @typescript-eslint/no-explicit-any

let work: string;
beforeEach(async () => {
  work = await mkdtemp(path.join(os.tmpdir(), 'jl-files-'));
});
afterEach(async () => {
  await rm(work, { recursive: true, force: true });
});

const goodDocument = () => ({
  format: 'journeyledger.journey',
  formatVersion: 1,
  journey: {
    name: 'Start task',
    viewport: 'desktop',
    steps: [
      { type: 'navigate', path: '/' },
      { type: 'click', selector: '[data-testid="start-button"]' },
      {
        type: 'assert-text',
        selector: '[data-testid="status"]',
        expectedText: 'Task complete',
      },
    ],
  },
});
const writeDoc = async (name: string, content: unknown) => {
  const file = path.join(work, name);
  await writeFile(
    file,
    typeof content === 'string' ? content : JSON.stringify(content, null, 2),
  );
  return file;
};

// ------------------------------------------------------------------- simulated service

interface Hit {
  method: string;
  url: string;
}
let fake: http.Server;
let fakeBase = '';
let hits: Hit[] = [];
type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => void;
let handlers: Record<string, Handler> = {};

const send = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const project = { id: 'p1', name: 'Destination', baseUrl: 'http://127.0.0.1:4180' };
const journeyRecord = {
  id: 'j1',
  projectId: 'p1',
  name: 'Start task',
  viewport: 'desktop',
  steps: [{}, {}, {}],
};
const answer = (mode: 'preview' | 'apply') => ({
  mode,
  created: mode === 'apply',
  formatVersion: 1,
  destination: {
    projectId: 'p1',
    projectName: 'Destination',
    baseUrl: project.baseUrl,
    origin: project.baseUrl,
    approvedForRuns: true,
  },
  journey: {
    name: 'Start task',
    description: null,
    viewport: 'desktop',
    stepCount: 3,
    ...(mode === 'apply'
      ? { id: 'new-1', projectId: 'p1', createdAt: '2026-12-16T00:00:00.000Z' }
      : {}),
  },
  steps: [
    { position: 1, type: 'navigate', path: '/', resolvedUrl: 'http://127.0.0.1:4180/' },
    { position: 2, type: 'click', selector: '#go' },
    { position: 3, type: 'assert-text', selector: '#s', expectedText: 'Done' },
  ],
  sameNameJourneys: [],
  warnings: [],
});

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const hit = { method: req.method ?? '', url: req.url ?? '' };
    hits.push(hit);
    const route = `${hit.method} ${hit.url.split('?')[0]}`;
    const handler = handlers[route];
    if (handler) return handler(req, res);
    if (route === 'GET /api/projects/p1') return send(res, 200, project);
    if (route === 'GET /api/journeys/j1') return send(res, 200, journeyRecord);
    return send(res, 404, { error: { code: 'not_found', message: 'Not found.' } });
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
  handlers = {};
});
const posts = (suffix: string) =>
  hits.filter((h) => h.method === 'POST' && h.url.endsWith(suffix));

describe('simulated: local file problems stop before any request', () => {
  const importArgs = (file: string) => [
    'journeys',
    'import',
    '--project',
    'p1',
    '--file',
    file,
    '--api',
    fakeBase,
    '--json',
  ];

  it('rejects a missing file, a directory, bad JSON and invalid UTF-8', async () => {
    const results = [
      await invoke(importArgs(path.join(work, 'nope.json'))),
      await invoke(importArgs(work)),
      await invoke(importArgs(await writeDoc('bad.json', '{ not json'))),
    ];
    const binary = path.join(work, 'binary.json');
    await writeFile(binary, Buffer.from([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x7d]));
    results.push(await invoke(importArgs(binary)));
    for (const result of results) {
      expect(result.code).toBe(2);
      expect(json(result).exitCode).toBe(2);
    }
    expect(results.map((r) => json(r).error.code)).toEqual([
      'file_error',
      'file_error',
      'invalid_json',
      'file_error',
    ]);
    expect(hits).toHaveLength(0);
  });

  it('rejects a file over the size limit without sending it anywhere', async () => {
    const big = await writeDoc('big.json', ' '.repeat(MAX_JOURNEY_FILE_BYTES + 1));
    const result = await invoke(importArgs(big));
    expect(result.code).toBe(2);
    expect(json(result).error.message).toMatch(/limit is 196608 bytes/);
    expect(hits).toHaveLength(0);
  });

  it('rejects unsupported versions, unknown actions and unexpected fields, listing each problem', async () => {
    const version = { ...goodDocument(), formatVersion: 7 };
    const action = goodDocument();
    action.journey.steps[1] = { type: 'swipe', selector: '#a' } as never;
    const extra = { ...goodDocument(), source: 'somewhere' };
    for (const [doc, field] of [
      [version, 'formatVersion'],
      [action, 'journey.steps.1.type'],
      [extra, 'source'],
    ] as const) {
      const result = await invoke(importArgs(await writeDoc(`${field}.json`, doc)));
      expect(result.code, field).toBe(2);
      expect(json(result)).toMatchObject({
        outcome: 'invalid-input',
        error: { code: 'invalid_file' },
      });
      expect(Object.keys(json(result).error.fields)).toContain(field);
    }
    const human = await invoke([
      'journeys',
      'import',
      '--project',
      'p1',
      '--file',
      await writeDoc('v.json', version),
      '--api',
      fakeBase,
    ]);
    expect(human.err).toMatch(/formatVersion: .*newer/);
    expect(hits).toHaveLength(0);
  });

  it('requires its options and refuses --apply on other commands', async () => {
    expect((await invoke(['journeys', 'import', '--project', 'p1'])).code).toBe(2);
    expect(
      (await invoke(['journeys', 'export', '--project', 'p1', '--journey', 'j1'])).err,
    ).toMatch(/needs --output/);
    expect(
      (await invoke(['journeys', 'list', '--project', 'p1', '--apply'])).err,
    ).toMatch(/not valid/);
  });
});

describe('simulated: preview and apply against a scripted service', () => {
  const importArgs = (file: string, extra: string[] = []) => [
    'journeys',
    'import',
    '--project',
    'p1',
    '--file',
    file,
    '--api',
    fakeBase,
    ...extra,
  ];

  it('preview prints PREVIEW ONLY, exits 0 and sends no apply request', async () => {
    handlers['POST /api/journey-imports/preview'] = (_req, res) =>
      send(res, 200, answer('preview'));
    const file = await writeDoc('a.json', goodDocument());
    const human = await invoke(importArgs(file));
    expect(human.code).toBe(0);
    expect(human.out).toMatch(/PREVIEW ONLY: nothing was saved/);
    expect(human.out).toMatch(/1\. navigate {2}\/ {2}-> {2}http:\/\/127\.0\.0\.1:4180\//);
    expect(human.err).toMatch(/run the same command again with --apply/);
    expect(posts('/apply')).toHaveLength(0);

    const asJson = await invoke(importArgs(file, ['--json']));
    expect(json(asJson)).toMatchObject({
      outcome: 'previewed',
      exitCode: 0,
      import: { mode: 'preview', created: false },
    });
    expect(json(asJson).import.journey.id).toBeUndefined();
  });

  it('a wrong-shaped answer is never a successful preview or apply', async () => {
    handlers['POST /api/journey-imports/preview'] = (_req, res) =>
      send(res, 200, { mode: 'preview', created: false });
    const file = await writeDoc('a.json', goodDocument());
    expect((await invoke(importArgs(file))).code).toBe(2);
    // An apply answer that claims it only previewed is not a confirmation either.
    handlers['POST /api/journey-imports/apply'] = (_req, res) =>
      send(res, 201, answer('preview'));
    const applied = await invoke(importArgs(file, ['--apply', '--json']));
    expect(applied.code).toBe(3);
    expect(json(applied).outcome).toBe('unconfirmed');
  });

  it('apply: a confirmed 201 gives the created id, exit 0, and points to the separate run command', async () => {
    handlers['POST /api/journey-imports/apply'] = (_req, res) =>
      send(res, 201, answer('apply'));
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke(importArgs(file, ['--apply', '--json']));
    expect(result.code).toBe(0);
    expect(json(result)).toMatchObject({
      outcome: 'created',
      import: { mode: 'apply', created: true, journey: { id: 'new-1' } },
    });
    expect(json(result).nextAction).toMatch(/run --project p1 --journey new-1/);
    expect(posts('/apply')).toHaveLength(1);
  });

  it('apply: a lost acknowledgement is unconfirmed (exit 3), sent once, with no guessed journey', async () => {
    handlers['POST /api/journey-imports/apply'] = (req) => {
      req.socket.destroy(); // the service may have saved it; the answer never arrives
    };
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke(importArgs(file, ['--apply', '--json']));
    expect(result.code).toBe(3);
    expect(json(result)).toMatchObject({
      outcome: 'unconfirmed',
      exitCode: 3,
      error: { code: 'import_unconfirmed' },
      import: null,
    });
    expect(json(result).nextAction).toMatch(/Do not import again yet/);
    expect(posts('/apply')).toHaveLength(1);
    // It did not look for "the newest journey" or one with the same name.
    expect(hits.some((h) => h.url.startsWith('/api/journeys?'))).toBe(false);
    expect(result.out.trim().startsWith('{')).toBe(true);
  });

  it('apply: a server error without a clear answer is also unconfirmed, and is not retried', async () => {
    handlers['POST /api/journey-imports/apply'] = (_req, res) =>
      send(res, 500, {
        error: { code: 'internal_error', message: 'Something went wrong.' },
      });
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke(importArgs(file, ['--apply']));
    expect(result.code).toBe(3);
    expect(posts('/apply')).toHaveLength(1);
  });

  it('apply: a confirmed rejection (400 with fields) is exit 2 and names the problem', async () => {
    handlers['POST /api/journey-imports/apply'] = (_req, res) =>
      send(res, 400, {
        error: {
          code: 'validation',
          message: 'The submitted data is not valid.',
          fields: { 'document.journey.steps.0.path': 'The path must be relative.' },
        },
      });
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke(importArgs(file, ['--apply']));
    expect(result.code).toBe(2);
    expect(result.err).toMatch(/refused the import/);
    expect(result.err).toMatch(/steps\.0\.path: The path must be relative/);
    expect(posts('/apply')).toHaveLength(1);
  });

  it('apply: an unknown destination project is stopped before the import request', async () => {
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke([
      'journeys',
      'import',
      '--project',
      'ghost',
      '--file',
      file,
      '--apply',
      '--api',
      fakeBase,
      '--json',
    ]);
    expect(result.code).toBe(2);
    expect(json(result).outcome).toBe('not-started');
    expect(posts('/apply')).toHaveLength(0);
  });

  it('apply: Ctrl+C during the request is exit 130 and says it is unknown whether it was created', async () => {
    handlers['POST /api/journey-imports/apply'] = () => {
      /* hangs */
    };
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 300);
    const file = await writeDoc('a.json', goodDocument());
    const result = await invoke(importArgs(file, ['--apply', '--json']), {
      signal: controller.signal,
      requestTimeoutMs: 10_000,
    });
    expect(result.code).toBe(130);
    expect(json(result)).toMatchObject({ outcome: 'interrupted', import: null });
    expect(result.err).toMatch(/NOT known whether/);
    expect(posts('/apply')).toHaveLength(1);
  });
});

describe('simulated: export writes a new file safely', () => {
  const exported = goodDocument();
  const args = (output: string) => [
    'journeys',
    'export',
    '--project',
    'p1',
    '--journey',
    'j1',
    '--output',
    output,
    '--api',
    fakeBase,
    '--json',
  ];

  it('writes the service document and never replaces an existing file', async () => {
    handlers['GET /api/journeys/j1/export'] = (_req, res) => send(res, 200, exported);
    const output = path.join(work, 'out.json');
    const first = await invoke(args(output));
    expect(first.code).toBe(0);
    expect(json(first)).toMatchObject({
      outcome: 'exported',
      export: { file: output, formatVersion: 1, journey: { id: 'j1' } },
    });
    expect(JSON.parse(await readFile(output, 'utf8'))).toEqual(exported);
    expect(first.out.match(/^\{/gm)).toHaveLength(1); // one JSON document on stdout, not two

    const before = await readFile(output, 'utf8');
    hits = [];
    const again = await invoke(args(output));
    expect(again.code).toBe(2);
    expect(json(again).error.code).toBe('output_exists');
    expect(await readFile(output, 'utf8')).toBe(before);
    expect(hits).toHaveLength(0); // refused before asking the service for anything
    expect((await readdir(work)).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });

  it('a failed write is exit 2 and leaves neither the file nor a temporary file', async () => {
    handlers['GET /api/journeys/j1/export'] = (_req, res) => send(res, 200, exported);
    const result = await invoke(args(path.join(work, 'missing-folder', 'out.json')));
    expect(result.code).toBe(2);
    expect(json(result).outcome).toBe('file-error');
    expect(await readdir(work)).toEqual([]);
  });

  it('writes nothing when the service answers with something that is not a journey file', async () => {
    handlers['GET /api/journeys/j1/export'] = (_req, res) =>
      send(res, 200, {
        format: 'journeyledger.journey',
        formatVersion: 1,
        journey: { name: 'x' },
      });
    const output = path.join(work, 'bad.json');
    const result = await invoke(args(output));
    expect(result.code).toBe(2);
    expect(existsSync(output)).toBe(false);
  });

  it('shows the refusal when a journey cannot be represented, and writes nothing', async () => {
    handlers['GET /api/journeys/j1/export'] = (_req, res) =>
      send(res, 400, {
        error: {
          code: 'validation',
          message: 'The submitted data is not valid.',
          fields: { 'export.journey.steps.0.type': 'Unsupported step action.' },
        },
      });
    const output = path.join(work, 'x.json');
    const result = await invoke(args(output));
    expect(result.code).toBe(2);
    expect(existsSync(output)).toBe(false);
  });

  it('refuses a journey that belongs to another project', async () => {
    handlers['GET /api/journeys/j1'] = (_req, res) =>
      send(res, 200, { ...journeyRecord, projectId: 'other' });
    const result = await invoke(args(path.join(work, 'x.json')));
    expect(result.code).toBe(2);
    expect(json(result).error.code).toBe('journey_not_in_project');
  });
});

// ------------------------------------------------------------------------ integrated

const FAST: RunnerLimits = {
  ...DEFAULT_LIMITS,
  actionMs: 1_500,
  navigationMs: 5_000,
  runMs: 30_000,
};

describe('integrated: real service, store and Chromium', () => {
  let demo: ReturnType<typeof createDemoServer>;
  let demoOrigin = '';
  let dataDir: string;
  let store: JsonStore;
  let runner: RunManager;
  let server: http.Server;
  let base = '';

  beforeAll(async () => {
    demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
    await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
    demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await demo.close();
  });
  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'jl-files-data-'));
    store = new JsonStore({ filePath: path.join(dataDir, 'journeyledger.json') });
    runner = new RunManager({ store, approvedOrigins: [demoOrigin], limits: FAST });
    server = createApiServer(store, runner);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await runner.idle();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(dataDir, { recursive: true, force: true });
  });

  async function seed() {
    const a = await store.createProject({ name: 'Source project', baseUrl: demoOrigin });
    const b = await store.createProject({
      name: 'Destination project',
      baseUrl: demoOrigin,
    });
    const journey = await store.createJourney({
      projectId: a.id,
      name: 'Start task',
      description: 'Synthetic example journey.',
      viewport: 'desktop',
      steps: goodDocument().journey.steps as never,
    });
    return { a, b, journey };
  }

  const dataFile = () => path.join(dataDir, 'journeyledger.json');
  const dataBytes = () => readFile(dataFile(), 'utf8');

  it(
    'REAL round trip: export, preview (nothing saved), apply (new ids), source untouched, then run it separately',
    async () => {
      const { a, b, journey } = await seed();
      const output = path.join(work, 'exported.json');

      // 1. Export.
      const exported = await invoke([
        'journeys',
        'export',
        '--project',
        a.id,
        '--journey',
        journey.id,
        '--output',
        output,
        '--api',
        base,
        '--json',
      ]);
      expect(exported.code).toBe(0);
      const fileText = await readFile(output, 'utf8');
      expect(JSON.parse(fileText)).toEqual({
        format: 'journeyledger.journey',
        formatVersion: 1,
        journey: {
          name: 'Start task',
          description: 'Synthetic example journey.',
          viewport: 'desktop',
          steps: goodDocument().journey.steps,
        },
      });
      for (const internal of [
        journey.id,
        a.id,
        journey.createdAt,
        journey.steps[0]!.id,
        demoOrigin,
      ]) {
        expect(fileText).not.toContain(internal);
      }

      // 2. Preview into the second project: nothing is saved.
      const sourceBefore = structuredClone(await store.getJourney(journey.id));
      const before = await dataBytes();
      const beforeStat = await stat(dataFile());
      const preview = await invoke([
        'journeys',
        'import',
        '--project',
        b.id,
        '--file',
        output,
        '--api',
        base,
        '--json',
      ]);
      expect(preview.code).toBe(0);
      expect(json(preview)).toMatchObject({
        outcome: 'previewed',
        import: { created: false, destination: { projectId: b.id } },
      });
      expect(await dataBytes()).toBe(before);
      expect((await stat(dataFile())).mtimeMs).toBe(beforeStat.mtimeMs);
      expect(await store.listJourneys(b.id)).toHaveLength(0);

      // 3. Apply.
      const applied = await invoke([
        'journeys',
        'import',
        '--project',
        b.id,
        '--file',
        output,
        '--apply',
        '--api',
        base,
        '--json',
      ]);
      expect(applied.code).toBe(0);
      const newId = json(applied).import.journey.id as string;
      expect(json(applied).outcome).toBe('created');
      const created = await store.getJourney(newId);
      expect(created.id).not.toBe(journey.id);
      expect(created.projectId).toBe(b.id);
      expect(
        created.steps
          .map((s) => s.id)
          .some((id) => journey.steps.some((s) => s.id === id)),
      ).toBe(false);
      const strip = (steps: typeof created.steps) =>
        steps.map((step) => ({ ...step, id: undefined }));
      expect(strip(created.steps)).toEqual(strip(journey.steps));
      expect(created.viewport).toBe('desktop');
      expect(created.description).toBe('Synthetic example journey.');

      // 4. The source journey and its history are unchanged; nothing ran.
      expect(await store.getJourney(journey.id)).toEqual(sourceBefore);
      expect(await store.listRuns()).toEqual([]);
      expect(await store.listJourneys(a.id)).toHaveLength(1);

      // 5. Run the imported journey separately with the Day 13 command, in real Chromium.
      const run = await invoke([
        'run',
        '--project',
        b.id,
        '--journey',
        newId,
        '--api',
        base,
        '--json',
      ]);
      expect(run.code).toBe(0);
      expect(json(run)).toMatchObject({
        outcome: 'passed',
        run: {
          state: 'passed',
          confirmedTerminal: true,
          journey: { id: newId },
          evidence: { captured: 3 },
          visual: { overall: 'unreviewed' },
        },
      });
      const runs = await store.listRuns();
      expect(runs).toHaveLength(1);
      expect(runs[0]?.journeyId).toBe(newId); // new evidence belongs to the new journey only
      expect(await store.listRuns({ journeyId: journey.id })).toEqual([]);
    },
    T,
  );

  it('REAL: a file the service rejects leaves the data file byte-identical', async () => {
    const { b } = await seed();
    const before = await dataBytes();
    // Skip the CLI's own file check by sending the content straight to the service.
    const bad = goodDocument();
    bad.journey.steps[0] = { type: 'navigate', path: '//evil.example/' } as never;
    const response = await fetch(`${base}/api/journey-imports/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: b.id, document: bad }),
    });
    expect(response.status).toBe(400);
    expect(await dataBytes()).toBe(before);
  });

  it(
    'REAL: an unapproved destination gets a warning; the journey is saved but the service still refuses to run it',
    async () => {
      const { a, journey } = await seed();
      const other = await store.createProject({
        name: 'Elsewhere',
        baseUrl: 'http://localhost:3999',
      });
      const output = path.join(work, 'e.json');
      await invoke([
        'journeys',
        'export',
        '--project',
        a.id,
        '--journey',
        journey.id,
        '--output',
        output,
        '--api',
        base,
      ]);
      const preview = await invoke([
        'journeys',
        'import',
        '--project',
        other.id,
        '--file',
        output,
        '--api',
        base,
      ]);
      expect(preview.code).toBe(0);
      expect(preview.out).toMatch(
        /Note: http:\/\/localhost:3999 is not an approved run target/,
      );
      const applied = await invoke([
        'journeys',
        'import',
        '--project',
        other.id,
        '--file',
        output,
        '--apply',
        '--api',
        base,
        '--json',
      ]);
      expect(json(applied).import.destination.approvedForRuns).toBe(false);
      const created = json(applied).import.journey.id as string;
      const run = await invoke([
        'run',
        '--project',
        other.id,
        '--journey',
        created,
        '--api',
        base,
        '--json',
      ]);
      expect(run.code).toBe(2);
      expect(json(run)).toMatchObject({
        outcome: 'rejected',
        error: { code: 'unsupported_target' },
      });
      expect(await store.listRuns()).toEqual([]);
    },
    T,
  );

  // ---- the documented quiet npm invocation, through a real child process

  const npmCli = [
    process.env.npm_execpath ?? '',
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(
      path.dirname(process.execPath),
      '..',
      'lib',
      'node_modules',
      'npm',
      'bin',
      'npm-cli.js',
    ),
  ].find((file) => file.endsWith('npm-cli.js') && existsSync(file));

  const viaNpm = (args: string[]) =>
    new Promise<Captured>((resolve, reject) => {
      if (!npmCli) return reject(new Error('npm-cli.js was not found'));
      const proc = spawn(
        process.execPath,
        [npmCli, 'run', '--silent', 'cli', '--', ...args],
        {
          cwd: ROOT,
        },
      );
      let out = '';
      let err = '';
      proc.stdout.on('data', (c) => (out += c));
      proc.stderr.on('data', (c) => (err += c));
      proc.on('error', reject);
      proc.on('close', (code) => resolve({ code: code ?? -1, out, err }));
    });

  it(
    'PROCESS: export, preview and apply through npm run --silent print one clean JSON document each',
    async () => {
      const { a, b, journey } = await seed();
      const output = path.join(work, 'viaNpm.json');
      const exported = await viaNpm([
        'journeys',
        'export',
        '--project',
        a.id,
        '--journey',
        journey.id,
        '--output',
        output,
        '--api',
        base,
        '--json',
      ]);
      expect(exported.code).toBe(0);
      expect(JSON.parse(exported.out)).toMatchObject({
        outcome: 'exported',
        schemaVersion: 1,
      });

      const again = await viaNpm([
        'journeys',
        'export',
        '--project',
        a.id,
        '--journey',
        journey.id,
        '--output',
        output,
        '--api',
        base,
        '--json',
      ]);
      expect(again.code).toBe(2); // the exit code survives the npm wrapper
      expect(JSON.parse(again.out).error.code).toBe('output_exists');

      const previewed = await viaNpm([
        'journeys',
        'import',
        '--project',
        b.id,
        '--file',
        output,
        '--api',
        base,
        '--json',
      ]);
      expect(previewed.code).toBe(0);
      expect(JSON.parse(previewed.out).outcome).toBe('previewed');
      expect(await store.listJourneys(b.id)).toHaveLength(0);

      const applied = await viaNpm([
        'journeys',
        'import',
        '--project',
        b.id,
        '--file',
        output,
        '--apply',
        '--api',
        base,
        '--json',
      ]);
      expect(applied.code).toBe(0);
      expect(JSON.parse(applied.out)).toMatchObject({
        outcome: 'created',
        import: { created: true },
      });
      expect(applied.err).toMatch(/Importing .* into Destination project/);
      expect(await store.listJourneys(b.id)).toHaveLength(1);
    },
    T,
  );
});

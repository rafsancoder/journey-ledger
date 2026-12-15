// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from './app.ts';
import { DEFAULT_LIMITS } from './runner/config.ts';
import { RunManager } from './runner/runManager.ts';
import { JsonStore } from './store.ts';
import { MAX_JOURNEY_FILE_BYTES } from '../shared/journeyFile.ts';

/**
 * Day 14, service side: export, preview and apply over real HTTP with a real store in a temporary
 * folder. No browser is involved (nothing here runs a journey).
 */

const APPROVED = 'http://127.0.0.1:4180';
let dir: string;
let file: string;
let store: JsonStore;
let server: http.Server;
let base = '';

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-import-'));
  file = path.join(dir, 'journeyledger.json');
  store = new JsonStore({ filePath: file });
  const runner = new RunManager({
    store,
    approvedOrigins: [APPROVED],
    limits: { ...DEFAULT_LIMITS, maxSteps: 20 },
  });
  server = createApiServer(store, runner);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dir, { recursive: true, force: true });
});

const post = (route: string, body: unknown) =>
  fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const steps = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: '[data-testid="start-button"]' },
  {
    type: 'assert-text',
    selector: '[data-testid="status"]',
    expectedText: 'Task complete',
  },
] as const;

async function seed() {
  const source = await store.createProject({ name: 'Source', baseUrl: APPROVED });
  const destination = await store.createProject({
    name: 'Destination',
    baseUrl: 'http://localhost:3000/app',
  });
  const journey = await store.createJourney({
    projectId: source.id,
    name: 'Start task',
    description: 'Synthetic example.',
    viewport: 'mobile',
    steps: [...steps],
  });
  return { source, destination, journey };
}

const exportOf = async (journeyId: string) => {
  const response = await fetch(`${base}/api/journeys/${journeyId}/export`);
  expect(response.status).toBe(200);
  return response.json();
};

const storeBytes = () => readFile(file, 'utf8');

describe('the committed example file', () => {
  it('is a valid journey file and previews cleanly into a project on the demo address', async () => {
    const text = await readFile(
      path.resolve(
        import.meta.dirname,
        '..',
        'docs',
        'examples',
        'start-task.journey.json',
      ),
      'utf8',
    );
    const destination = await store.createProject({ name: 'Demo', baseUrl: APPROVED });
    const response = await post('/api/journey-imports/preview', {
      projectId: destination.id,
      document: JSON.parse(text),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      created: false,
      journey: { stepCount: 3 },
      warnings: [],
    });
  });
});

describe('export', () => {
  it('returns the definition only: no ids, timestamps, project, or address', async () => {
    const { journey } = await seed();
    const document = await exportOf(journey.id);
    expect(document).toEqual({
      format: 'journeyledger.journey',
      formatVersion: 1,
      journey: {
        name: 'Start task',
        description: 'Synthetic example.',
        viewport: 'mobile',
        steps: [...steps],
      },
    });
    const text = JSON.stringify(document);
    for (const secret of [
      journey.id,
      journey.projectId,
      journey.createdAt,
      journey.steps[0]!.id,
      APPROVED,
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('says 404 for an unknown journey and does not accept other methods', async () => {
    await seed();
    expect((await fetch(`${base}/api/journeys/nope/export`)).status).toBe(404);
    const { journey } = await seed();
    expect((await post(`/api/journeys/${journey.id}/export`, {})).status).toBe(405);
  });
});

describe('preview', () => {
  it('describes what would be created and changes nothing on disk', async () => {
    const { source, destination, journey } = await seed();
    const document = await exportOf(journey.id);
    const before = await storeBytes();
    const before_stat = await stat(file);
    const entriesBefore = await readdir(dir);

    const response = await post('/api/journey-imports/preview', {
      projectId: destination.id,
      document,
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      mode: 'preview',
      created: false,
      destination: {
        projectId: destination.id,
        origin: 'http://localhost:3000',
        approvedForRuns: false,
      },
      journey: { name: 'Start task', viewport: 'mobile', stepCount: 3 },
      sameNameJourneys: [],
    });
    expect(body.steps[0]).toMatchObject({
      position: 1,
      type: 'navigate',
      resolvedUrl: 'http://localhost:3000/',
    });
    expect(body.warnings.map((w: { code: string }) => w.code)).toEqual([
      'target_not_approved',
    ]);
    expect(body.journey.id).toBeUndefined();

    expect(await storeBytes()).toBe(before);
    expect((await stat(file)).mtimeMs).toBe(before_stat.mtimeMs);
    expect(await readdir(dir)).toEqual(entriesBefore);
    expect(await store.listJourneys(destination.id)).toHaveLength(0);
    expect((await store.getJourney(journey.id)).projectId).toBe(source.id);
  });

  it('warns about a same-named journey and about a journey longer than the runner accepts', async () => {
    const { source, journey } = await seed();
    const document = await exportOf(journey.id);
    const preview = await (
      await post('/api/journey-imports/preview', { projectId: source.id, document })
    ).json();
    expect(preview.sameNameJourneys).toEqual([{ id: journey.id, name: 'Start task' }]);
    expect(preview.warnings.map((w: { code: string }) => w.code)).toEqual([
      'same_name_exists',
    ]);

    const long = structuredClone(document);
    long.journey.steps = Array.from({ length: 25 }, () => ({
      type: 'navigate',
      path: '/',
    }));
    const tooLong = await (
      await post('/api/journey-imports/preview', { projectId: source.id, document: long })
    ).json();
    expect(tooLong.warnings.map((w: { code: string }) => w.code)).toContain(
      'exceeds_runner_step_limit',
    );
  });

  it('uses the destination project as it is now: its base path decides the resolved address', async () => {
    const { destination, journey } = await seed();
    const document = await exportOf(journey.id);
    document.journey.steps[0] = { type: 'navigate', path: '/checkout?step=2' };
    const preview = await (
      await post('/api/journey-imports/preview', { projectId: destination.id, document })
    ).json();
    expect(preview.steps[0].resolvedUrl).toBe('http://localhost:3000/checkout?step=2');
  });
});

describe('apply', () => {
  it('creates one new journey with new ids in the chosen project and leaves the source alone', async () => {
    const { source, destination, journey } = await seed();
    const document = await exportOf(journey.id);
    const sourceBefore = structuredClone(journey);

    const response = await post('/api/journey-imports/apply', {
      projectId: destination.id,
      document,
    });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({
      mode: 'apply',
      created: true,
      journey: { projectId: destination.id, name: 'Start task', stepCount: 3 },
    });

    const created = await store.getJourney(body.journey.id);
    expect(created.id).not.toBe(journey.id);
    expect(created.projectId).toBe(destination.id);
    expect(created.steps.map((s) => s.id)).not.toEqual(journey.steps.map((s) => s.id));
    expect(new Set(created.steps.map((s) => s.id)).size).toBe(3);
    const strip = (steps: typeof created.steps) =>
      steps.map((step) => ({ ...step, id: undefined }));
    expect(strip(created.steps)).toEqual(strip(journey.steps)); // same behaviour, same order
    expect({
      name: created.name,
      description: created.description,
      viewport: created.viewport,
    }).toEqual({
      name: journey.name,
      description: journey.description,
      viewport: journey.viewport,
    });
    expect(created.createdAt).not.toBe(journey.createdAt);
    expect(await store.getJourney(journey.id)).toEqual(sourceBefore);
    expect(await store.listJourneys(source.id)).toHaveLength(1);
    expect(await store.listRuns()).toEqual([]); // no history carried over
  });

  it('a second import makes a second independent copy; it never updates or merges', async () => {
    const { destination, journey } = await seed();
    const document = await exportOf(journey.id);
    const first = await (
      await post('/api/journey-imports/apply', { projectId: destination.id, document })
    ).json();
    const second = await (
      await post('/api/journey-imports/apply', { projectId: destination.id, document })
    ).json();
    expect(second.journey.id).not.toBe(first.journey.id);
    expect(second.sameNameJourneys).toEqual([
      { id: first.journey.id, name: 'Start task' },
    ]);
    expect(await store.listJourneys(destination.id)).toHaveLength(2);
  });

  it('keeps concurrent writes: imports racing with other creates all survive', async () => {
    const { destination, journey } = await seed();
    const document = await exportOf(journey.id);
    await Promise.all([
      ...Array.from({ length: 4 }, () =>
        post('/api/journey-imports/apply', { projectId: destination.id, document }),
      ),
      store.createJourney({
        projectId: destination.id,
        name: 'Typed by hand',
        viewport: 'desktop',
        steps: [{ type: 'navigate', path: '/' }],
      }),
      store.createProject({ name: 'Another', baseUrl: APPROVED }),
    ]);
    expect(await store.listJourneys(destination.id)).toHaveLength(5);
    expect(await store.listProjects()).toHaveLength(3);
  });

  it('a file cannot choose the project, ids, or timestamps', async () => {
    const { source, destination, journey } = await seed();
    const document = await exportOf(journey.id);
    document.journey.projectId = source.id;
    document.journey.id = 'chosen-id';
    const response = await post('/api/journey-imports/apply', {
      projectId: destination.id,
      document,
    });
    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(Object.keys(error.fields)).toEqual(
      expect.arrayContaining(['document.journey.projectId', 'document.journey.id']),
    );
    expect(await store.listJourneys(destination.id)).toHaveLength(0);
  });
});

describe('rejections leave the store byte-for-byte unchanged', () => {
  it('rejects every kind of bad input with a clear message and no write', async () => {
    const { source, destination, journey } = await seed();
    const good = await exportOf(journey.id);
    const before = await storeBytes();

    const withSteps = (list: unknown[]) => ({
      ...good,
      journey: { ...good.journey, steps: list },
    });
    const cases: [string, unknown, number, string | RegExp][] = [
      [
        'unsupported version',
        { ...good, formatVersion: 2 },
        400,
        'document.formatVersion',
      ],
      [
        'missing version',
        { ...good, formatVersion: undefined },
        400,
        'document.formatVersion',
      ],
      [
        'unknown action',
        withSteps([{ type: 'drag', selector: '#a' }]),
        400,
        'document.journey.steps.0.type',
      ],
      [
        'too many steps',
        withSteps(Array.from({ length: 51 }, () => ({ type: 'navigate', path: '/' }))),
        400,
        'document.journey.steps',
      ],
      [
        'absolute address',
        withSteps([{ type: 'navigate', path: 'https://evil.example/' }]),
        400,
        'document.journey.steps.0.path',
      ],
      [
        'protocol-relative',
        withSteps([{ type: 'navigate', path: '//evil.example/' }]),
        400,
        'document.journey.steps.0.path',
      ],
      [
        'backslash host',
        withSteps([{ type: 'navigate', path: '/\\evil.example' }]),
        400,
        'document.journey.steps.0.path',
      ],
      [
        'parent segment',
        withSteps([{ type: 'navigate', path: '/a/../../b' }]),
        400,
        'document.journey.steps.0.path',
      ],
      [
        'wrong field type',
        withSteps([{ type: 'click', selector: 5 }]),
        400,
        'document.journey.steps.0.selector',
      ],
      ['not an object', 'just text', 400, 'document'],
    ];
    for (const [label, document, status, field] of cases) {
      for (const route of [
        '/api/journey-imports/preview',
        '/api/journey-imports/apply',
      ]) {
        const response = await post(route, { projectId: destination.id, document });
        expect(response.status, `${label} ${route}`).toBe(status);
        const { error } = await response.json();
        expect(Object.keys(error.fields ?? {}), label).toContain(field);
      }
    }
    expect(await storeBytes()).toBe(before);
    expect(await store.listJourneys(destination.id)).toHaveLength(0);
    expect(await store.listJourneys(source.id)).toHaveLength(1);
  });

  it('rejects an unknown project, a bad body, bad JSON, and an oversize document', async () => {
    const { destination, journey } = await seed();
    const document = await exportOf(journey.id);
    const before = await storeBytes();

    expect(
      (await post('/api/journey-imports/apply', { projectId: 'missing', document }))
        .status,
    ).toBe(404);
    expect(
      (await post('/api/journey-imports/apply', { projectId: destination.id })).status,
    ).toBe(400);
    expect(
      (
        await post('/api/journey-imports/apply', {
          projectId: destination.id,
          document,
          extra: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (await post('/api/journey-imports/apply', { projectId: '../x', document })).status,
    ).toBe(400);
    expect((await post('/api/journey-imports/apply', '{broken')).status).toBe(400);
    const huge = structuredClone(document);
    huge.journey.description = 'x'.repeat(MAX_JOURNEY_FILE_BYTES);
    const big = await post('/api/journey-imports/apply', {
      projectId: destination.id,
      document: huge,
    });
    expect([400, 413]).toContain(big.status);
    const wrongMethod = await fetch(`${base}/api/journey-imports/apply`);
    expect(wrongMethod.status).toBe(405);
    expect((await post('/api/journey-imports/other', {})).status).toBe(404);
    expect(await storeBytes()).toBe(before);
  });

  it('a destination that changed after the preview is judged as it is at apply time', async () => {
    const { destination, journey } = await seed();
    const document = await exportOf(journey.id);
    const preview = await post('/api/journey-imports/preview', {
      projectId: destination.id,
      document,
    });
    expect(preview.status).toBe(200);
    // The project is edited between preview and apply. Apply resolves against the new address.
    await store.updateProject(destination.id, {
      name: 'Destination',
      baseUrl: 'http://127.0.0.1:4180',
    });
    const applied = await (
      await post('/api/journey-imports/apply', { projectId: destination.id, document })
    ).json();
    expect(applied.destination.origin).toBe('http://127.0.0.1:4180');
    expect(applied.destination.approvedForRuns).toBe(true);
  });
});

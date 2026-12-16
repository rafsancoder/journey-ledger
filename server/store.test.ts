// @vitest-environment node
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonStore, NotFoundError, StoreCorruptError, ValidationError } from './store.ts';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-store-'));
  file = path.join(dir, 'data', 'journeyledger.json');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const project = { name: 'Demo Shop', baseUrl: 'http://localhost:3000' };
const steps = [
  { type: 'navigate', path: '/' },
  { type: 'click', selector: '#buy' },
  { type: 'assert-text', selector: 'h1', expectedText: 'Thanks' },
];

/** A store whose clock advances one second per call, so updatedAt is observably different. */
function clockedStore() {
  let tick = 0;
  return new JsonStore({
    filePath: file,
    now: () => new Date(Date.UTC(2026, 11, 13, 10, 0, tick++)),
  });
}

describe('first launch and persistence', () => {
  it('treats a missing file as an empty store without creating the file', async () => {
    const store = new JsonStore({ filePath: file });
    expect(await store.listProjects()).toEqual([]);
    expect(await store.listJourneys()).toEqual([]);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('saves a project and journey and loads them through a fresh store instance', async () => {
    const first = new JsonStore({ filePath: file });
    const p = await first.createProject(project);
    const j = await first.createJourney({
      projectId: p.id,
      name: 'Buy',
      viewport: 'mobile',
      steps,
    });

    const second = new JsonStore({ filePath: file }); // simulates an application restart
    expect(await second.listProjects()).toEqual([p]);
    expect(await second.getJourney(j.id)).toEqual(j);
    expect(j.steps.map((s) => s.type)).toEqual(['navigate', 'click', 'assert-text']);
    expect(j.steps.every((s) => typeof s.id === 'string' && s.id.length > 0)).toBe(true);
  });

  it('writes schemaVersion and leaves no temporary files behind', async () => {
    const store = new JsonStore({ filePath: file });
    await store.createProject(project);
    const onDisk = JSON.parse(await readFile(file, 'utf8')) as { schemaVersion: number };
    expect(onDisk.schemaVersion).toBe(3);
    expect(await readdir(path.dirname(file))).toEqual(['journeyledger.json']);
  });
});

describe('editing', () => {
  it('keeps id and createdAt when a project is edited, and moves updatedAt', async () => {
    const store = clockedStore();
    const created = await store.createProject(project);
    const updated = await store.updateProject(created.id, {
      name: 'Renamed',
      baseUrl: 'http://127.0.0.1:4000',
    });
    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt).not.toBe(created.updatedAt);
    expect(updated.name).toBe('Renamed');
    expect(await new JsonStore({ filePath: file }).getProject(created.id)).toEqual(
      updated,
    );
  });

  it('keeps id, createdAt, projectId and step ids when a journey is edited', async () => {
    const store = clockedStore();
    const p = await store.createProject(project);
    const created = await store.createJourney({
      projectId: p.id,
      name: 'Buy',
      viewport: 'desktop',
      steps,
    });
    const reordered = [...created.steps].reverse();
    const updated = await store.updateJourney(created.id, {
      projectId: p.id,
      name: 'Buy v2',
      viewport: 'mobile',
      steps: reordered,
    });
    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt).not.toBe(created.updatedAt);
    expect(updated.steps.map((s) => s.id)).toEqual(reordered.map((s) => s.id));
    expect(updated.viewport).toBe('mobile');
  });

  it('refuses to move a journey to another project', async () => {
    const store = new JsonStore({ filePath: file });
    const a = await store.createProject(project);
    const b = await store.createProject({ ...project, name: 'Other' });
    const j = await store.createJourney({
      projectId: a.id,
      name: 'J',
      viewport: 'desktop',
      steps,
    });
    await expect(
      store.updateJourney(j.id, {
        projectId: b.id,
        name: 'J',
        viewport: 'desktop',
        steps,
      }),
    ).rejects.toMatchObject({ fields: { projectId: expect.any(String) } });
  });

  it('reports not-found for unknown ids', async () => {
    const store = new JsonStore({ filePath: file });
    await expect(store.getProject('nope')).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.updateProject('nope', project)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      store.updateJourney('nope', {
        projectId: 'p',
        name: 'J',
        viewport: 'desktop',
        steps: [{ type: 'click', selector: '#a' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('rejecting bad input', () => {
  it('rejects invalid projects and does not write anything', async () => {
    const store = new JsonStore({ filePath: file });
    await expect(
      store.createProject({ name: '', baseUrl: 'https://example.com' }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects a journey that references a missing project', async () => {
    const store = new JsonStore({ filePath: file });
    await expect(
      store.createJourney({ projectId: 'ghost', name: 'J', viewport: 'desktop', steps }),
    ).rejects.toMatchObject({
      fields: { projectId: 'The selected project does not exist.' },
    });
    expect(await store.listJourneys()).toEqual([]);
  });

  it('rejects a journey with no steps or an unsupported step', async () => {
    const store = new JsonStore({ filePath: file });
    const p = await store.createProject(project);
    await expect(
      store.createJourney({ projectId: p.id, name: 'J', viewport: 'desktop', steps: [] }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      store.createJourney({
        projectId: p.id,
        name: 'J',
        viewport: 'desktop',
        steps: [{ type: 'evaluate', code: 'process.exit()' }],
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('concurrency', () => {
  it('keeps every record when many creates overlap', async () => {
    const store = new JsonStore({ filePath: file });
    const created = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        store.createProject({ name: `P${i}`, baseUrl: 'http://localhost:3000' }),
      ),
    );
    const fresh = new JsonStore({ filePath: file });
    const saved = await fresh.listProjects();
    expect(saved).toHaveLength(25);
    expect(new Set(saved.map((p) => p.id))).toEqual(new Set(created.map((p) => p.id)));
  });

  it('keeps both records when a project and a journey are created at the same time', async () => {
    const store = new JsonStore({ filePath: file });
    const seed = await store.createProject(project);
    const [p2, j] = await Promise.all([
      store.createProject({ ...project, name: 'Second' }),
      store.createJourney({ projectId: seed.id, name: 'J', viewport: 'desktop', steps }),
    ]);
    const fresh = new JsonStore({ filePath: file });
    expect((await fresh.listProjects()).map((p) => p.id).sort()).toEqual(
      [seed.id, p2.id].sort(),
    );
    expect((await fresh.listJourneys()).map((x) => x.id)).toEqual([j.id]);
  });

  it('keeps working after one operation fails', async () => {
    const store = new JsonStore({ filePath: file });
    const results = await Promise.allSettled([
      store.createProject({ name: '', baseUrl: 'x' }),
      store.createProject(project),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled']);
    expect(await store.listProjects()).toHaveLength(1);
  });
});

describe('malformed data files', () => {
  async function seed(text: string) {
    await rm(path.dirname(file), { recursive: true, force: true });
    const { mkdir } = await import('node:fs/promises');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');
  }

  it('reports malformed JSON and never overwrites the file, even on a write attempt', async () => {
    const broken = '{ "schemaVersion": 1, "projects": [';
    await seed(broken);
    const store = new JsonStore({ filePath: file });
    await expect(store.listProjects()).rejects.toBeInstanceOf(StoreCorruptError);
    await expect(store.createProject(project)).rejects.toBeInstanceOf(StoreCorruptError);
    expect(await readFile(file, 'utf8')).toBe(broken);
    expect(await readdir(path.dirname(file))).toEqual(['journeyledger.json']);
  });

  it('names the file in the error message', async () => {
    await seed('not json');
    await expect(new JsonStore({ filePath: file }).listProjects()).rejects.toThrow(
      /journeyledger\.json/,
    );
  });

  it.each([
    ['wrong schemaVersion', { schemaVersion: 99, projects: [], journeys: [] }],
    ['missing arrays', { schemaVersion: 1 }],
    ['top-level array', []],
    [
      'journey pointing at a missing project',
      {
        schemaVersion: 1,
        projects: [],
        journeys: [
          {
            id: 'j',
            projectId: 'ghost',
            name: 'J',
            viewport: 'desktop',
            steps: [{ id: 's', type: 'click', selector: '#a' }],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    ],
    [
      'project with a remote URL',
      {
        schemaVersion: 1,
        projects: [
          {
            id: 'p',
            name: 'P',
            baseUrl: 'https://example.com',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        journeys: [],
      },
    ],
  ])('rejects a structurally invalid file: %s', async (_label, content) => {
    const text = JSON.stringify(content);
    await seed(text);
    const store = new JsonStore({ filePath: file });
    await expect(store.listProjects()).rejects.toBeInstanceOf(StoreCorruptError);
    expect(await readFile(file, 'utf8')).toBe(text);
  });
});

describe('report records across versions (Day 18)', () => {
  const base = {
    id: 'r1',
    runId: 'run-1',
    createdAt: '2026-12-15T10:00:00.000Z',
    status: 'ready',
    package: { fileName: 'x.zip' },
  };
  const write = async (reports: unknown[]) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(
      file,
      JSON.stringify({ schemaVersion: 3, projects: [], journeys: [], runs: [], reports }),
    );
  };

  it('still loads a single-run report record from before comparison reports existed', async () => {
    await write([{ ...base, summary: { functional: {} } }]);
    expect(
      (await new JsonStore({ filePath: file }).listReports()).map((r) => r.id),
    ).toEqual(['r1']);
  });

  it('loads a well-formed comparison record and refuses a malformed one without touching the file', async () => {
    await write([
      {
        ...base,
        kind: 'comparison',
        runIds: ['a', 'b'],
        comparison: { runA: {}, runB: {} },
      },
    ]);
    expect(await new JsonStore({ filePath: file }).listReports()).toHaveLength(1);
    const bad = JSON.stringify({
      schemaVersion: 3,
      projects: [],
      journeys: [],
      runs: [],
      reports: [{ ...base, kind: 'comparison', runIds: ['only-one'] }],
    });
    await writeFile(file, bad);
    await expect(new JsonStore({ filePath: file }).listReports()).rejects.toBeInstanceOf(
      StoreCorruptError,
    );
    expect(await readFile(file, 'utf8')).toBe(bad);
  });
});

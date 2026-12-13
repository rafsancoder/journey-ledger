// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TestRun } from '../shared/types.ts';
import { JsonStore, StoreCorruptError } from './store.ts';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-runstore-'));
  file = path.join(dir, 'journeyledger.json');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function makeRun(overrides: Partial<TestRun> = {}): TestRun {
  const project = {
    id: 'p1',
    name: 'P',
    baseUrl: 'http://127.0.0.1:4180',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
  };
  const step = { id: 's1', type: 'navigate' as const, path: '/' };
  const journey = {
    id: 'j1',
    projectId: 'p1',
    name: 'J',
    viewport: 'desktop' as const,
    steps: [step, { id: 's2', type: 'click' as const, selector: '#a' }],
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
  };
  return {
    id: 'r1',
    projectId: 'p1',
    journeyId: 'j1',
    project,
    journey,
    viewport: 'desktop',
    viewportSize: { width: 1280, height: 800 },
    status: 'running',
    startedAt: '2026-12-14T10:00:00.000Z',
    steps: [
      { stepId: 's1', position: 1, step, status: 'running' },
      { stepId: 's2', position: 2, step: journey.steps[1]!, status: 'pending' },
    ],
    notes: [],
    ...overrides,
  };
}

describe('run storage', () => {
  it('reads a Day 3 (version 1) file with no runs and keeps its data', async () => {
    const day3 = {
      schemaVersion: 1,
      projects: [
        {
          id: 'p1',
          name: 'Old',
          baseUrl: 'http://localhost:3000',
          createdAt: '2026-12-13T10:00:00.000Z',
          updatedAt: '2026-12-13T10:00:00.000Z',
        },
      ],
      journeys: [],
    };
    await writeFile(file, JSON.stringify(day3), 'utf8');
    const store = new JsonStore({ filePath: file });
    expect(await store.listRuns()).toEqual([]);
    expect((await store.listProjects())[0]?.name).toBe('Old');

    // The first write upgrades the file and loses nothing.
    await store.createRun(makeRun());
    const onDisk = JSON.parse(await readFile(file, 'utf8')) as {
      schemaVersion: number;
      projects: unknown[];
      runs: unknown[];
    };
    expect(onDisk.schemaVersion).toBe(3);
    expect(onDisk.projects).toHaveLength(1);
    expect(onDisk.runs).toHaveLength(1);
  });

  it('saves a run and loads it through a fresh store (restart)', async () => {
    const run = makeRun();
    await new JsonStore({ filePath: file }).createRun(run);
    const again = await new JsonStore({ filePath: file }).getRun('r1');
    expect(again).toEqual(run);
  });

  it('updates a running run, then refuses to change it once it is finished', async () => {
    const store = new JsonStore({ filePath: file });
    await store.createRun(makeRun());
    await store.updateRun('r1', (r) => {
      r.status = 'failed';
      r.finishedAt = '2026-12-14T10:00:05.000Z';
    });

    // A late update (for example from a slow browser callback) must not revive the run.
    const late = await store.updateRun('r1', (r) => {
      r.status = 'passed';
    });
    expect(late).toBeNull();
    expect((await store.getRun('r1')).status).toBe('failed');
  });

  it('turns unfinished runs into interrupted on startup and skips their open steps', async () => {
    const store = new JsonStore({
      filePath: file,
      now: () => new Date('2026-12-14T10:05:00.000Z'),
    });
    await store.createRun(makeRun());
    await store.createRun(makeRun({ id: 'r2', status: 'passed' }));

    expect(await store.interruptUnfinishedRuns()).toBe(1);
    const interrupted = await store.getRun('r1');
    expect(interrupted.status).toBe('interrupted');
    expect(interrupted.error?.code).toBe('interrupted');
    expect(interrupted.durationMs).toBe(300_000);
    expect(interrupted.steps.map((s) => s.status)).toEqual(['skipped', 'skipped']);
    expect((await store.getRun('r2')).status).toBe('passed'); // finished runs untouched

    expect(await store.interruptUnfinishedRuns()).toBe(0); // nothing left to recover
  });

  it('lists newest first and can filter by journey', async () => {
    const store = new JsonStore({ filePath: file });
    await store.createRun(makeRun({ id: 'old', startedAt: '2026-12-14T09:00:00.000Z' }));
    await store.createRun(makeRun({ id: 'new', startedAt: '2026-12-14T11:00:00.000Z' }));
    await store.createRun(makeRun({ id: 'other', journeyId: 'j2' }));
    expect((await store.listRuns()).map((r) => r.id)).toEqual(['new', 'other', 'old']);
    expect((await store.listRuns({ journeyId: 'j1' })).map((r) => r.id)).toEqual([
      'new',
      'old',
    ]);
  });

  it('reports a damaged run record and does not overwrite the file', async () => {
    const broken = JSON.stringify({
      schemaVersion: 2,
      projects: [],
      journeys: [],
      runs: [{ id: 'r1', status: 'nonsense' }],
    });
    await writeFile(file, broken, 'utf8');
    const store = new JsonStore({ filePath: file });
    await expect(store.listRuns()).rejects.toBeInstanceOf(StoreCorruptError);
    await expect(store.createRun(makeRun({ id: 'x' }))).rejects.toBeInstanceOf(
      StoreCorruptError,
    );
    expect(await readFile(file, 'utf8')).toBe(broken);
  });
});

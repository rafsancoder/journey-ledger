// @vitest-environment node
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JsonStore, ValidationError } from './store.ts';
import { applyImport } from './journeyImport.ts';

/**
 * Day 14: a failure while saving an import leaves the existing store exactly as it was.
 * The disk failure is SIMULATED by making the final rename of the atomic write fail once.
 */

const control = vi.hoisted(() => ({ failRename: false }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    rename: async (...args: Parameters<typeof actual.rename>) => {
      if (control.failRename) {
        throw Object.assign(new Error('simulated: no space left on device'), {
          code: 'ENOSPC',
        });
      }
      return actual.rename(...args);
    },
  };
});

let dir: string;
let file: string;
let store: JsonStore;

beforeEach(async () => {
  control.failRename = false;
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-import-persist-'));
  file = path.join(dir, 'journeyledger.json');
  store = new JsonStore({ filePath: file });
});
afterEach(async () => {
  control.failRename = false;
  await rm(dir, { recursive: true, force: true });
});

const document = {
  format: 'journeyledger.journey',
  formatVersion: 1,
  journey: {
    name: 'Imported',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/' }],
  },
};
const context = () => ({
  store,
  approvedOrigins: ['http://127.0.0.1:4180'],
  maxRunnableSteps: 20,
});

describe('import persistence', () => {
  it('a failed save leaves the data file untouched, no temporary file, no partial journey', async () => {
    const project = await store.createProject({
      name: 'P',
      baseUrl: 'http://127.0.0.1:4180',
    });
    await store.createJourney({
      projectId: project.id,
      name: 'Existing',
      viewport: 'desktop',
      steps: [{ type: 'navigate', path: '/' }],
    });
    const before = await readFile(file, 'utf8');

    control.failRename = true;
    await expect(
      applyImport(context(), { projectId: project.id, document }),
    ).rejects.toThrow(/no space left/);
    control.failRename = false;

    expect(await readFile(file, 'utf8')).toBe(before);
    expect((await readdir(dir)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
    expect((await store.listJourneys(project.id)).map((j) => j.name)).toEqual([
      'Existing',
    ]);

    // The store is still healthy: the same import now works, once.
    const created = await applyImport(context(), { projectId: project.id, document });
    expect(created.journey.name).toBe('Imported');
    expect(await store.listJourneys(project.id)).toHaveLength(2);
  });

  it('a project check that fails inside the locked update aborts before anything is saved', async () => {
    const project = await store.createProject({
      name: 'P',
      baseUrl: 'http://127.0.0.1:4180',
    });
    const before = await readFile(file, 'utf8');
    await expect(
      store.createJourney(
        {
          projectId: project.id,
          name: 'X',
          viewport: 'desktop',
          steps: [{ type: 'navigate', path: '/' }],
        },
        {
          checkProject: () => ({
            'document.journey.steps.0.path': 'refused after the project changed',
          }),
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await readFile(file, 'utf8')).toBe(before);
  });
});

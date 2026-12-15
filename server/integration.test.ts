// @vitest-environment node
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestRun } from '../shared/types.ts';
import { createApiServer } from './app.ts';
import { DEFAULT_LIMITS } from './runner/config.ts';
import { RunManager } from './runner/runManager.ts';
import { JsonStore } from './store.ts';

/**
 * Day 9: cross-cutting recovery behaviour that no single earlier day owned. These use a gated or
 * failing browser launcher and a faulty store, so they are deterministic and need no Chromium.
 */

const ORIGIN = 'http://127.0.0.1:4180';
let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-day9-'));
  file = path.join(dir, 'journeyledger.json');
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

async function seed(store: JsonStore) {
  const project = await store.createProject({ name: 'P', baseUrl: ORIGIN });
  return store.createJourney({
    projectId: project.id,
    name: 'J',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/' }],
  });
}

/** A store whose saves of a FINISHED run fail the first `failures` times. */
class FlakyFinalSaveStore extends JsonStore {
  failures: number;
  attempts = 0;
  constructor(filePath: string, failures: number) {
    super({ filePath });
    this.failures = failures;
  }
  override async updateRun(id: string, change: (run: TestRun) => void) {
    const current = await this.getRun(id);
    const probe = structuredClone(current);
    change(probe);
    if (probe.status !== 'running') {
      this.attempts += 1;
      if (this.failures > 0) {
        this.failures -= 1;
        throw new Error('simulated disk error');
      }
    }
    return super.updateRun(id, change);
  }
}

describe('final result of a run is saved even when the disk hiccups', () => {
  it('retries the final save and ends with a terminal record, not "running"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = new FlakyFinalSaveStore(file, 3);
    const journey = await seed(store);
    const runner = new RunManager({
      store,
      approvedOrigins: [ORIGIN],
      limits: DEFAULT_LIMITS,
      launchBrowser: () => Promise.reject(new Error('no browser in this test')),
    });
    const started = await runner.start(journey.id);
    await runner.idle();
    expect((await store.getRun(started.id)).status).toBe('error');
    expect(store.attempts).toBe(4); // three simulated failures, then success
    expect(runner.info().activeRunId).toBeNull();
  });

  it('when the save never works, frees the slot and leaves a record that restart recovers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = new FlakyFinalSaveStore(file, 1_000);
    const journey = await seed(store);
    const runner = new RunManager({
      store,
      approvedOrigins: [ORIGIN],
      limits: DEFAULT_LIMITS,
      launchBrowser: () => Promise.reject(new Error('no browser in this test')),
    });
    const started = await runner.start(journey.id);
    await runner.idle();
    expect(runner.info().activeRunId).toBeNull(); // a later run is not blocked forever

    // The stored record is still "running" (the save failed), exactly what startup recovery fixes.
    expect((await store.getRun(started.id)).status).toBe('running');
    const fresh = new JsonStore({ filePath: file });
    expect(await fresh.interruptUnfinishedRuns()).toBe(1);
    expect((await fresh.getRun(started.id)).status).toBe('interrupted');
  }, 60_000);
});

describe('two near-simultaneous start requests over HTTP', () => {
  it('create exactly one active run: 202 for one and 409 run_busy for the other', async () => {
    const store = new JsonStore({ filePath: file });
    const journey = await seed(store);
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const runner = new RunManager({
      store,
      approvedOrigins: [ORIGIN],
      limits: DEFAULT_LIMITS,
      // The browser "launch" waits, so the first run stays active while the second request arrives.
      launchBrowser: async () => {
        await gate;
        throw new Error('released without a browser');
      },
    });
    const server = createApiServer(store, runner);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const start = () =>
        fetch(`${base}/api/runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ journeyId: journey.id }),
        });
      const [a, b] = await Promise.all([start(), start()]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([202, 409]);
      const loser = a.status === 409 ? a : b;
      expect(((await loser.json()) as { error: { code: string } }).error.code).toBe(
        'run_busy',
      );
      expect(await store.listRuns()).toHaveLength(1);
    } finally {
      release?.();
      await runner.idle();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('damaged storage is reported, never replaced by an empty store', () => {
  it('answers reads and writes with store_corrupt and leaves the file byte-for-byte alone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const damaged = '{ "schemaVersion": 3, "projects": [ { "id": "p1", ';
    await writeFile(file, damaged, 'utf8');
    const store = new JsonStore({ filePath: file });
    const server = createApiServer(
      store,
      new RunManager({ store, approvedOrigins: [], limits: DEFAULT_LIMITS }),
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      for (const target of [
        '/api/projects',
        '/api/runs',
        '/api/reports',
        '/api/visual',
      ]) {
        const response = await fetch(base + target);
        expect(response.status, target).toBe(500);
        const body = (await response.json()) as { error: { code: string } };
        expect(body.error.code, target).toBe('store_corrupt');
      }
      const write = await fetch(`${base}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New', baseUrl: ORIGIN }),
      });
      expect(write.status).toBe(500);
      expect(await readFile(file, 'utf8')).toBe(damaged);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

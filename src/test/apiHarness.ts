import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import { vi } from 'vitest';
import { createApiServer } from '../../server/app.ts';
import type { RunnerLimits } from '../../server/runner/config.ts';
import { DEFAULT_LIMITS } from '../../server/runner/config.ts';
import { RunManager } from '../../server/runner/runManager.ts';
import { JsonStore } from '../../server/store.ts';

/**
 * Runs the REAL local API (real server code, real JsonStore, real file on disk in a temp
 * folder) and points the browser-side `fetch('/api/...')` at it. UI tests therefore exercise
 * the same contract the browser uses, with nothing mocked on the server side.
 */

const realFetch = globalThis.fetch;

export interface TestApi {
  /** The data file on disk, so tests can "restart" against the same data. */
  filePath: string;
  /** Stop listening (simulates the service being down). */
  stop: () => Promise<void>;
  /** Start a brand-new server and store on the same file (simulates an application restart). */
  restart: () => Promise<void>;
  /** Stop and delete the temp folder. Call from afterEach. */
  dispose: () => Promise<void>;
}

export interface TestApiOptions {
  approvedOrigins?: string[];
  limits?: RunnerLimits;
}

export async function startTestApi(options: TestApiOptions = {}): Promise<TestApi> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'jl-ui-'));
  const filePath = path.join(directory, 'journeyledger.json');
  let server: http.Server | null = null;
  let runner: RunManager | null = null;
  let origin = '';

  const start = async () => {
    const store = new JsonStore({ filePath });
    runner = new RunManager({
      store,
      approvedOrigins: options.approvedOrigins ?? [],
      limits: options.limits ?? DEFAULT_LIMITS,
    });
    server = createApiServer(store, runner);
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const stop = async () => {
    const current = server;
    server = null;
    await runner?.idle(); // never leave a browser running behind a stopped service
    if (current) await new Promise<void>((resolve) => current.close(() => resolve()));
  };

  await start();
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    realFetch(new URL(String(input), origin), init),
  );

  return {
    filePath,
    stop,
    restart: async () => {
      await stop();
      await start();
    },
    dispose: async () => {
      await stop();
      vi.unstubAllGlobals();
      await rm(directory, { recursive: true, force: true });
    },
  };
}

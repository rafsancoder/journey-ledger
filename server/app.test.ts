// @vitest-environment node
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, createApiServer } from './app.ts';
import { DEFAULT_LIMITS } from './runner/config.ts';
import { RunManager } from './runner/runManager.ts';
import { JsonStore } from './store.ts';

let dir: string;
let file: string;
let server: http.Server;
let base: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'jl-api-'));
  file = path.join(dir, 'journeyledger.json');
  const store = new JsonStore({ filePath: file });
  server = createApiServer(
    store,
    new RunManager({ store, approvedOrigins: [], limits: DEFAULT_LIMITS }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dir, { recursive: true, force: true });
});

const json = { 'Content-Type': 'application/json' };
const post = (url: string, body: unknown) =>
  fetch(base + url, { method: 'POST', headers: json, body: JSON.stringify(body) });

/** fetch() cannot set Host or Origin freely, so use raw http for the security checks. */
function rawRequest(options: {
  method?: string;
  path: string;
  headers: Record<string, string>;
  body?: string;
}) {
  return new Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }>(
    (resolve, reject) => {
      const { port } = server.address() as AddressInfo;
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          method: options.method ?? 'GET',
          path: options.path,
          headers: options.headers,
        },
        (res) => {
          let body = '';
          res.on('data', (c: Buffer) => (body += c.toString()));
          res.on('end', () =>
            resolve({ status: res.statusCode ?? 0, body, headers: res.headers }),
          );
        },
      );
      req.on('error', reject);
      req.end(options.body);
    },
  );
}

describe('API happy path', () => {
  it('starts empty, creates, lists, reads and updates projects and journeys', async () => {
    expect(await (await fetch(`${base}/api/projects`)).json()).toEqual([]);

    const pRes = await post('/api/projects', {
      name: 'Demo',
      baseUrl: 'http://localhost:3000/',
    });
    expect(pRes.status).toBe(201);
    const project = (await pRes.json()) as {
      id: string;
      baseUrl: string;
      createdAt: string;
    };
    expect(project.baseUrl).toBe('http://localhost:3000');

    const jBody = {
      projectId: project.id,
      name: 'Buy',
      viewport: 'desktop',
      steps: [
        { type: 'navigate', path: '/' },
        { type: 'click', selector: '#buy' },
        { type: 'assert-text', selector: 'h1', expectedText: 'Thanks' },
      ],
    };
    const jRes = await post('/api/journeys', jBody);
    expect(jRes.status).toBe(201);
    const journey = (await jRes.json()) as { id: string; createdAt: string };

    const put = await fetch(`${base}/api/journeys/${journey.id}`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ ...jBody, name: 'Buy again' }),
    });
    expect(put.status).toBe(200);
    expect(await put.json()).toMatchObject({
      id: journey.id,
      createdAt: journey.createdAt,
      name: 'Buy again',
    });

    const list = (await (
      await fetch(`${base}/api/journeys?projectId=${project.id}`)
    ).json()) as unknown[];
    expect(list).toHaveLength(1);
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ schemaVersion: 2 });
  });

  it('answers a health check with no-store caching', async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('API validation and errors', () => {
  it('returns field-level messages for invalid input', async () => {
    const res = await post('/api/projects', {
      name: ' ',
      baseUrl: 'https://example.com',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: { code: string; fields: Record<string, string> };
    };
    expect(body.error.code).toBe('validation');
    expect(Object.keys(body.error.fields).sort()).toEqual(['baseUrl', 'name']);
  });

  it('rejects a journey for a missing project and for unsupported steps', async () => {
    const res = await post('/api/journeys', {
      projectId: 'ghost',
      name: 'J',
      viewport: 'desktop',
      steps: [{ type: 'evaluate', code: 'alert(1)' }],
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { fields: Record<string, string> } };
    expect(body.error.fields['steps.0.type']).toBeTruthy();
  });

  it('returns 404 for unknown records and routes, and 405 for wrong methods', async () => {
    expect((await fetch(`${base}/api/projects/nope`)).status).toBe(404);
    expect((await fetch(`${base}/api/nothing`)).status).toBe(404);
    expect((await fetch(`${base}/index.html`)).status).toBe(404);
    expect((await fetch(`${base}/api/projects/a/b`)).status).toBe(404);
    const del = await fetch(`${base}/api/projects`, { method: 'DELETE' });
    expect(del.status).toBe(405);
  });

  it('rejects malformed JSON, wrong content types and oversized bodies', async () => {
    const bad = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: json,
      body: '{nope',
    });
    expect(bad.status).toBe(400);
    const wrongType = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ name: 'a', baseUrl: 'http://localhost' }),
    });
    expect(wrongType.status).toBe(415);
    const huge = await rawRequest({
      method: 'POST',
      path: '/api/projects',
      headers: { 'Content-Type': 'application/json', Host: 'localhost' },
      body: JSON.stringify({
        name: 'x'.repeat(MAX_BODY_BYTES),
        baseUrl: 'http://localhost',
      }),
    });
    expect(huge.status).toBe(413);
  });

  it('reports a corrupt data file as a clear 500 and leaves the file untouched', async () => {
    await writeFile(file, '{ broken', 'utf8');
    const get = await fetch(`${base}/api/projects`);
    expect(get.status).toBe(500);
    const body = (await get.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('store_corrupt');
    expect(body.error.message).toMatch(/will not overwrite/);
    const create = await post('/api/projects', {
      name: 'a',
      baseUrl: 'http://localhost',
    });
    expect(create.status).toBe(500);
    expect(await readFile(file, 'utf8')).toBe('{ broken');
  });
});

describe('run endpoints', () => {
  it('lists no runs and reports the runner configuration', async () => {
    expect(await (await fetch(`${base}/api/runs`)).json()).toEqual([]);
    const info = (await (await fetch(`${base}/api/runner`)).json()) as {
      activeRunId: null;
      approvedOrigins: string[];
      limits: { maxSteps: number };
    };
    expect(info.activeRunId).toBeNull();
    expect(info.limits.maxSteps).toBe(20);
  });

  it('validates the start request and only ever reads a journey id', async () => {
    for (const body of [{}, { journeyId: 5 }, { journeyId: '../etc' }, []]) {
      const res = await post('/api/runs', body);
      expect(res.status).toBe(400);
    }
    const missing = await post('/api/runs', { journeyId: 'nope' });
    expect(missing.status).toBe(404);

    // Extra properties that try to choose a URL, a browser or a command are not read at all.
    const sneaky = await post('/api/runs', {
      journeyId: 'nope',
      url: 'http://evil.example',
      executablePath: 'C:/x.exe',
      command: 'calc',
    });
    expect(sneaky.status).toBe(404);
  });

  it('answers 404 for an unknown run and 405 for the wrong method', async () => {
    expect((await fetch(`${base}/api/runs/nope`)).status).toBe(404);
    expect((await fetch(`${base}/api/runs/nope`, { method: 'DELETE' })).status).toBe(405);
    expect((await fetch(`${base}/api/runner`, { method: 'POST' })).status).toBe(405);
  });

  it('refuses to start a run for a project whose target is not approved', async () => {
    const project = (await (
      await post('/api/projects', { name: 'P', baseUrl: 'http://localhost:3000' })
    ).json()) as { id: string };
    const journey = (await (
      await post('/api/journeys', {
        projectId: project.id,
        name: 'J',
        viewport: 'desktop',
        steps: [{ type: 'navigate', path: '/' }],
      })
    ).json()) as { id: string };
    const res = await post('/api/runs', { journeyId: journey.id });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      'unsupported_target',
    );
    expect(await (await fetch(`${base}/api/runs`)).json()).toEqual([]); // nothing saved
  });
});

describe('local-only security boundary', () => {
  it.each(['evil.com', 'evil.com:8787', '192.168.1.5', 'localhost.evil.com'])(
    'refuses requests addressed to Host %s (DNS rebinding)',
    async (host) => {
      const res = await rawRequest({ path: '/api/projects', headers: { Host: host } });
      expect(res.status).toBe(403);
    },
  );

  it.each(['localhost', 'localhost:5173', '127.0.0.1:8787', '[::1]:8787'])(
    'allows Host %s',
    async (host) => {
      const res = await rawRequest({ path: '/api/health', headers: { Host: host } });
      expect(res.status).toBe(200);
    },
  );

  it('refuses cross-site Origins and allows local ones', async () => {
    const foreign = await rawRequest({
      method: 'POST',
      path: '/api/projects',
      headers: {
        Host: 'localhost',
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'a', baseUrl: 'http://localhost' }),
    });
    expect(foreign.status).toBe(403);
    const local = await rawRequest({
      path: '/api/health',
      headers: { Host: 'localhost', Origin: 'http://127.0.0.1:5173' },
    });
    expect(local.status).toBe(200);
    expect(local.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not save anything for a refused request', async () => {
    await rawRequest({
      method: 'POST',
      path: '/api/projects',
      headers: { Host: 'evil.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'a', baseUrl: 'http://localhost' }),
    });
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

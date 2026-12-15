// Real-process smoke test: `npm run smoke`.
//
// Starts the actual entry points (`server/demo/main.ts` and `server/main.ts`) as child processes on
// free loopback ports with a temporary data folder, then drives the public HTTP API:
// create a project and a journey, start a real run in Chromium, wait for its terminal result,
// check the recorded steps, and check that a genuine PNG screenshot was stored and can be fetched.
//
// It uses only the demo site started here (synthetic data). It reads no personal data and needs no
// credentials or internet. Everything it starts is stopped by process id when it ends.
//
// Usage: node scripts/smoke.mjs [--out <folder>]   (the folder receives the logs and the PNG)
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const HOST = '127.0.0.1';
const READY_MS = 30_000;
const RUN_MS = 90_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const outIndex = process.argv.indexOf('--out');
const outDir = path.resolve(
  outIndex > 0 && process.argv[outIndex + 1]
    ? process.argv[outIndex + 1]
    : path.join(os.tmpdir(), 'journeyledger-smoke-out'),
);

const children = [];
let work;

function log(message) {
  console.log(`[smoke] ${message}`);
}

function fail(message) {
  throw new Error(message);
}

function check(condition, message) {
  if (!condition) fail(message);
  log(`ok: ${message}`);
}

/** Ask the operating system for a port that is free right now. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, HOST, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function start(name, script, env) {
  const child = spawn(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const keep = (chunk) => {
    output += chunk.toString();
    if (output.length > 20_000) output = output.slice(-20_000);
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  const record = { name, child, output: () => output, exited: undefined };
  child.on('exit', (code, signal) => {
    record.exited = { code, signal };
  });
  children.push(record);
  return record;
}

async function stopAll() {
  for (const { child, exited } of children) {
    if (exited === undefined) child.kill();
  }
  // Give them a moment to exit; the services also exit on their own one second after SIGTERM.
  const deadline = Date.now() + 5_000;
  while (children.some((c) => c.exited === undefined) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

async function waitFor(description, probe, timeoutMs, ...watched) {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    for (const record of watched) {
      if (record.exited !== undefined) {
        fail(
          `${record.name} exited early (${JSON.stringify(record.exited)}) while waiting for ${description}`,
        );
      }
    }
    try {
      const value = await probe();
      if (value) return value;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return fail(`Timed out after ${timeoutMs} ms waiting for ${description}. ${last}`);
}

async function api(base, method, route, body) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: response.status, json, text };
}

/** Runs the CLI in its own process; stdout must be one JSON document. */
function runCli(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['cli/main.ts', ...args], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    proc.stdout.on('data', (chunk) => (out += chunk));
    proc.stderr.resume();
    const timer = setTimeout(() => proc.kill(), 120_000);
    proc.on('error', reject);
    proc.on('close', (code) => {
      clearTimeout(timer);
      let json;
      try {
        json = JSON.parse(out);
      } catch {
        json = undefined;
      }
      resolve({ code, json, out });
    });
  });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  work = await mkdtemp(path.join(os.tmpdir(), 'jl-smoke-'));
  const demoPort = await freePort();
  const apiPort = await freePort();
  const demoOrigin = `http://${HOST}:${demoPort}`;
  const apiBase = `http://${HOST}:${apiPort}`;
  log(`demo ${demoOrigin}, service ${apiBase}, data in ${work}`);

  const demo = start('demo site', 'server/demo/main.ts', {
    JOURNEYLEDGER_DEMO_PORT: String(demoPort),
  });
  const service = start('service', 'server/main.ts', {
    JOURNEYLEDGER_PORT: String(apiPort),
    JOURNEYLEDGER_DATA_FILE: path.join(work, 'journeyledger.json'),
    JOURNEYLEDGER_APPROVED_ORIGINS: demoOrigin,
  });

  try {
    await waitFor(
      'the demo site',
      async () => (await fetch(`${demoOrigin}/`)).status === 200,
      READY_MS,
      demo,
    );
    await waitFor(
      'the service',
      async () => (await api(apiBase, 'GET', '/api/health')).json?.ok === true,
      READY_MS,
      service,
    );
    const info = (await api(apiBase, 'GET', '/api/runner')).json;
    check(
      JSON.stringify(info?.approvedOrigins) === JSON.stringify([demoOrigin]),
      'the service approves exactly the demo origin it was given',
    );

    const project = await api(apiBase, 'POST', '/api/projects', {
      name: 'Smoke project',
      baseUrl: demoOrigin,
    });
    check(project.status === 201, 'project created');
    const journey = await api(apiBase, 'POST', '/api/journeys', {
      projectId: project.json.id,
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
    });
    check(journey.status === 201, 'journey created with 3 steps');

    const started = await api(apiBase, 'POST', '/api/runs', {
      journeyId: journey.json.id,
    });
    check(started.status === 202, 'run accepted');
    const runId = started.json.id;

    const run = await waitFor(
      'the run to reach a terminal result',
      async () => {
        const current = (await api(apiBase, 'GET', `/api/runs/${runId}`)).json;
        return current && current.status !== 'running' ? current : undefined;
      },
      RUN_MS,
      demo,
      service,
    );
    await writeFile(path.join(outDir, 'run.json'), JSON.stringify(run, null, 2));

    check(
      run.status === 'passed',
      `run finished as "passed" (was "${run.status}"${run.error ? `: ${run.error.message}` : ''})`,
    );
    check(
      run.steps.length === 3 && run.steps.every((s) => s.status === 'passed'),
      'all 3 recorded steps passed',
    );

    const captured = (run.evidence?.screenshots ?? []).filter(
      (s) => s.status === 'captured',
    );
    check(
      captured.length === 3,
      `3 screenshots recorded as captured (found ${captured.length})`,
    );
    for (const shot of captured) {
      check(
        shot.width > 0 && shot.height > 0 && shot.byteSize > 1000,
        `screenshot of step ${shot.position} has real dimensions and size`,
      );
    }
    const image = await fetch(`${apiBase}/api/artifacts/${captured[0].id}`);
    const bytes = Buffer.from(await image.arrayBuffer());
    check(image.status === 200, 'the first screenshot can be fetched');
    check(
      bytes.subarray(0, 8).equals(PNG_SIGNATURE) && bytes.length === captured[0].byteSize,
      `the fetched file is a PNG of the recorded size (${bytes.length} bytes)`,
    );
    await writeFile(path.join(outDir, 'step-1.png'), bytes);

    // The same service must still refuse an origin that was not approved.
    const outsider = await api(apiBase, 'POST', '/api/projects', {
      name: 'Not approved',
      baseUrl: 'http://127.0.0.1:9',
    });
    const outsiderJourney = await api(apiBase, 'POST', '/api/journeys', {
      projectId: outsider.json.id,
      name: 'Refused',
      viewport: 'desktop',
      steps: [{ type: 'navigate', path: '/' }],
    });
    const refused = await api(apiBase, 'POST', '/api/runs', {
      journeyId: outsiderJourney.json.id,
    });
    check(
      refused.status >= 400 && refused.status < 500,
      `a run for an origin that is not approved is refused (HTTP ${refused.status})`,
    );
    // The command-line client, as a separate process against the same real service.
    const cli = (args) => runCli([...args, '--api', apiBase, '--json']);
    const listed = await cli(['journeys', 'list', '--project', project.json.id]);
    check(
      listed.code === 0 && listed.json?.journeys?.[0]?.id === journey.json.id,
      'cli: journeys list shows the saved journey id (exit 0)',
    );
    const cliRun = await cli([
      'run',
      '--project',
      project.json.id,
      '--journey',
      journey.json.id,
    ]);
    check(
      cliRun.code === 0 &&
        cliRun.json?.outcome === 'passed' &&
        cliRun.json?.run?.confirmedTerminal === true &&
        cliRun.json?.run?.evidence?.captured === 3,
      'cli: run started one journey, waited, and exited 0 with a confirmed pass and 3 screenshots',
    );
    const cliStatus = await cli(['status', '--run', cliRun.json.run.id]);
    check(
      cliStatus.code === 0 && cliStatus.json?.run?.state === 'passed',
      'cli: status of that run is exit 0 and reports state "passed"',
    );
    // Portable journey file: export, preview, apply into a second project, then run the copy.
    const second = await api(apiBase, 'POST', '/api/projects', {
      name: 'Smoke destination',
      baseUrl: demoOrigin,
    });
    const file = path.join(work, 'exported.journey.json');
    const exported = await cli([
      'journeys',
      'export',
      '--project',
      project.json.id,
      '--journey',
      journey.json.id,
      '--output',
      file,
    ]);
    check(exported.code === 0, 'cli: journeys export wrote a new file (exit 0)');
    const previewed = await cli([
      'journeys',
      'import',
      '--project',
      second.json.id,
      '--file',
      file,
    ]);
    const afterPreview = await api(
      apiBase,
      'GET',
      `/api/journeys?projectId=${second.json.id}`,
    );
    check(
      previewed.code === 0 &&
        previewed.json?.outcome === 'previewed' &&
        afterPreview.json.length === 0,
      'cli: import preview exited 0 and saved nothing',
    );
    const imported = await cli([
      'journeys',
      'import',
      '--project',
      second.json.id,
      '--file',
      file,
      '--apply',
    ]);
    const newJourney = imported.json?.import?.journey?.id;
    check(
      imported.code === 0 &&
        imported.json?.outcome === 'created' &&
        newJourney !== journey.json.id,
      'cli: import --apply created a journey with a new id (exit 0)',
    );
    const copyRun = await cli([
      'run',
      '--project',
      second.json.id,
      '--journey',
      newJourney,
    ]);
    check(
      copyRun.code === 0 && copyRun.json?.outcome === 'passed',
      'cli: the imported journey ran separately and passed (exit 0)',
    );
    log('PASSED');
  } finally {
    await writeFile(path.join(outDir, 'service.log'), `${service.output()}\n`).catch(
      () => {},
    );
    await writeFile(path.join(outDir, 'demo.log'), `${demo.output()}\n`).catch(() => {});
  }
}

let exitCode = 0;
try {
  await main();
} catch (error) {
  exitCode = 1;
  console.error(`[smoke] FAILED: ${error instanceof Error ? error.message : error}`);
  for (const record of children) {
    console.error(`--- ${record.name} output (last lines) ---`);
    console.error(record.output().split('\n').slice(-30).join('\n'));
  }
} finally {
  await stopAll();
  if (work) await rm(work, { recursive: true, force: true }).catch(() => {});
}
process.exit(exitCode);

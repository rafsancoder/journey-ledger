// Example: import a committed journey file and run it, using only JourneyLedger's public CLI and API.
//
//   npm run example:ci
//
// Guide: docs/EXAMPLE_CI.md. This file is meant to be read top to bottom: each stage is one function
// call in `runExample`. It starts the real service and the synthetic demo site, creates a project over
// HTTP, then calls the real CLI to preview, apply and run. It never edits the data file and never
// imports server code.
//
// Result and exit code of this command (the same numbers the CLI uses):
//   0    the imported journey passed (confirmed by the CLI, and re-read from the service)
//   1    the run finished and did NOT pass (a confirmed functional failure)
//   2    setup or verification error: nothing could be concluded about the journey
//   3    UNCONFIRMED: an import or run was sent and its outcome could not be confirmed
//   130  interrupted (Ctrl+C or SIGTERM)
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SUMMARY_SCHEMA_VERSION = 1;
export const OUTPUT_MARKER = '.journeyledger-example-output';
const HOST = '127.0.0.1';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const LOG_TAIL = 20_000;
const STDOUT_CAP = 2_000_000;

const DEFAULTS = {
  readyMs: 30_000,
  httpMs: 15_000,
  cliMs: 120_000,
  stopMs: 5_000,
  overallMs: 240_000,
};

/** Ask the operating system for a loopback port that is free right now. */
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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tail = (text) => (text.length > LOG_TAIL ? text.slice(-LOG_TAIL) : text);

/** A stage ended in a way that decides the example's result. */
class Stop extends Error {
  constructor(result, message) {
    super(message);
    this.result = result; // 'failed' | 'error' | 'unconfirmed' | 'interrupted'
  }
}

/** A long-running child this invocation started. Only these are ever stopped. */
function startOwned(name, script, env) {
  const child = spawn(process.execPath, [script], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const record = { name, child, output: '', exited: undefined, startError: undefined };
  const keep = (chunk) => {
    record.output = tail(record.output + chunk.toString());
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  child.on('error', (error) => {
    record.startError = error.message;
    record.exited ??= { code: null, signal: null };
  });
  child.on('exit', (code, signal) => {
    record.exited = { code, signal };
  });
  return record;
}

/**
 * Runs the CLI as a child process. Arguments are passed as an array (no shell). Output is collected
 * completely before anything is parsed, and the promise settles exactly once.
 */
function runCliProcess(cliEntry, args, { timeoutMs, signal }) {
  return new Promise((resolve) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let aborted = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve({ stdout, stderr: tail(stderr), timedOut, aborted, ...value });
    };
    let proc;
    try {
      proc = spawn(process.execPath, [cliEntry, ...args], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolve({
        stdout,
        stderr,
        timedOut,
        aborted,
        code: null,
        signal: null,
        spawnError: String(error),
      });
      return;
    }
    const onAbort = () => {
      aborted = true;
      proc.kill();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill();
    }, timeoutMs);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    proc.stdout.on('data', (chunk) => {
      if (stdout.length < STDOUT_CAP) stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr = tail(stderr + chunk.toString());
    });
    proc.on('error', (error) =>
      finish({ code: null, signal: null, spawnError: error.message }),
    );
    proc.on('close', (code, sig) => finish({ code, signal: sig, spawnError: undefined }));
  });
}

async function http(base, method, route, body, timeoutMs, signal) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), signal]),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  let json;
  try {
    json = JSON.parse(bytes.toString('utf8'));
  } catch {
    json = undefined;
  }
  return { status: response.status, json, bytes };
}

/**
 * Turns a finished CLI child into a checked envelope, or says why it cannot be trusted.
 * `mutating` stages (apply, run) may already have changed things: an untrustworthy answer there is
 * UNCONFIRMED, never a plain error and never a functional failure.
 */
function readEnvelope(command, proc, mutating) {
  const untrusted = (reason) => ({
    ok: false,
    reason,
    kind: mutating ? 'unconfirmed' : 'error',
  });
  if (proc.spawnError)
    return {
      ok: false,
      reason: `the CLI could not start: ${proc.spawnError}`,
      kind: 'error',
    };
  if (proc.aborted)
    return {
      ok: false,
      reason: 'the example was interrupted while the CLI was running',
      kind: 'interrupted',
    };
  if (proc.timedOut)
    return untrusted(`the CLI did not finish within the example's wait limit`);
  if (proc.signal) return untrusted(`the CLI was ended by signal ${proc.signal}`);
  if (proc.stdout.trim() === '')
    return untrusted(`the CLI printed nothing on stdout (exit code ${proc.code})`);
  let envelope;
  try {
    envelope = JSON.parse(proc.stdout);
  } catch {
    return untrusted('the CLI output on stdout is not one JSON document');
  }
  if (typeof envelope !== 'object' || envelope === null)
    return untrusted('the CLI output is not an object');
  if (envelope.schemaVersion !== 1)
    return untrusted(
      `unsupported CLI output schemaVersion ${JSON.stringify(envelope.schemaVersion)} (this example reads 1)`,
    );
  if (envelope.command !== command)
    return untrusted(`the CLI answered for "${envelope.command}", expected "${command}"`);
  if (envelope.exitCode !== proc.code)
    return untrusted(
      `the envelope says exitCode ${envelope.exitCode} but the process exited with ${proc.code}`,
    );
  return { ok: true, envelope };
}

function bounded(text, max = 400) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/** Runs the whole example. Never throws for example problems: it returns the result and summary. */
export async function runExample(options = {}) {
  const opts = {
    root: ROOT,
    journeyFile: path.join(ROOT, 'docs', 'examples', 'start-task.journey.json'),
    out: path.join(ROOT, 'example-out', 'ci-import-run'),
    cliEntry: 'cli/main.ts',
    apiPort: undefined,
    demoPort: undefined,
    log: (line) => console.log(line),
    signal: new AbortController().signal,
    ...DEFAULTS,
    ...options,
  };
  const log = (line) => opts.log(`[example] ${line}`);
  const startedAt = new Date();
  const out = path.resolve(opts.out);

  const summary = {
    example: 'ci-import-run',
    schemaVersion: SUMMARY_SCHEMA_VERSION,
    result: 'error',
    exitCode: 2,
    reason: null,
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    // Addresses: the service is JourneyLedger's own API; the demo is the application under test.
    addresses: { journeyLedgerApi: null, demoTarget: null },
    ids: { projectId: null, journeyId: null, runId: null },
    journeyFile: {
      path: path.relative(opts.root, path.resolve(opts.journeyFile)),
      bytes: null,
    },
    stages: [],
    commands: [],
    functional: null,
    visual: null,
    accessibility: null,
    evidence: { report: { status: 'not-attempted', required: false } },
    setupError: null,
    cleanup: { status: 'not-run', details: [] },
    environment: {
      node: process.version,
      platform: `${process.platform} ${os.release()}`,
      sourceRevision: null,
    },
    output: out,
  };
  try {
    summary.environment.sourceRevision = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: opts.root,
      timeout: 3_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    summary.environment.sourceRevision = null;
  }

  // One signal for the caller's interruption and the overall deadline.
  const deadline = new AbortController();
  const deadlineTimer = setTimeout(
    () => deadline.abort(new Error('deadline')),
    opts.overallMs,
  );
  const signal = AbortSignal.any([opts.signal, deadline.signal]);
  let current = null; // the mutating stage in progress, if any
  const stage = (name, status, detail) => {
    summary.stages.push({
      name,
      status,
      ...(detail ? { detail } : {}),
      at: new Date().toISOString(),
    });
    log(
      `${status === 'ok' ? 'ok' : status.toUpperCase()}: ${name}${detail ? ` (${detail})` : ''}`,
    );
  };
  const checkpoint = () => {
    if (!signal.aborted) return;
    if (deadline.signal.aborted && !opts.signal.aborted) {
      throw new Stop(
        current ? 'unconfirmed' : 'error',
        `the example's overall limit of ${opts.overallMs} ms was reached${current ? ` during "${current}"` : ''}`,
      );
    }
    throw new Stop('interrupted', 'interrupted');
  };

  const owned = [];
  let dataDir;
  let outReady = false;

  try {
    // ---- 0. an output folder owned by this invocation
    await prepareOutput(out, opts.root);
    outReady = true;
    await mkdir(path.join(out, 'envelopes'), { recursive: true });
    await mkdir(path.join(out, 'logs'), { recursive: true });
    let journeyText;
    try {
      journeyText = await readFile(opts.journeyFile);
      summary.journeyFile.bytes = journeyText.length;
    } catch (error) {
      throw new Stop(
        'error',
        `cannot read the journey file ${opts.journeyFile}: ${error.message}`,
      );
    }

    // ---- 1. isolated resources
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'jl-example-'));
    const demoPort = opts.demoPort ?? (await freePort());
    const apiPort = opts.apiPort ?? (await freePort());
    const demoOrigin = `http://${HOST}:${demoPort}`;
    const api = `http://${HOST}:${apiPort}`;
    summary.addresses = { journeyLedgerApi: api, demoTarget: demoOrigin };
    stage('prepare isolated resources', 'ok', `data folder ${dataDir}`);

    // ---- 2. start the real service and demo, and prove the readiness belongs to them
    const demo = startOwned('demo site', 'server/demo/main.ts', {
      JOURNEYLEDGER_DEMO_PORT: String(demoPort),
    });
    owned.push(demo);
    const service = startOwned('service', 'server/main.ts', {
      JOURNEYLEDGER_PORT: String(apiPort),
      JOURNEYLEDGER_DATA_FILE: path.join(dataDir, 'journeyledger.json'),
      JOURNEYLEDGER_APPROVED_ORIGINS: demoOrigin,
    });
    owned.push(service);
    await ready(
      demo,
      `JourneyLedger demo site: ${demoOrigin}`,
      async () =>
        (await http(demoOrigin, 'GET', '/', undefined, opts.httpMs, signal)).status ===
        200,
      opts.readyMs,
      signal,
      checkpoint,
    );
    await ready(
      service,
      `JourneyLedger local service: ${api}`,
      async () =>
        (await http(api, 'GET', '/api/health', undefined, opts.httpMs, signal)).json
          ?.ok === true,
      opts.readyMs,
      signal,
      checkpoint,
    );
    const info = (await http(api, 'GET', '/api/runner', undefined, opts.httpMs, signal))
      .json;
    if (JSON.stringify(info?.approvedOrigins) !== JSON.stringify([demoOrigin])) {
      throw new Stop(
        'error',
        `the service approves ${JSON.stringify(info?.approvedOrigins)}, expected only ${demoOrigin}`,
      );
    }
    stage(
      'start service and demo',
      'ok',
      `pids service ${service.child.pid}, demo ${demo.child.pid}`,
    );

    // ---- 3. destination project, created over the public HTTP API
    checkpoint();
    const created = await http(
      api,
      'POST',
      '/api/projects',
      { name: 'CI example destination', baseUrl: demoOrigin },
      opts.httpMs,
      signal,
    );
    const projectId = created.json?.id;
    if (
      created.status !== 201 ||
      typeof projectId !== 'string' ||
      created.json?.baseUrl !== demoOrigin
    ) {
      throw new Stop(
        'error',
        `creating the project was not confirmed (HTTP ${created.status})`,
      );
    }
    summary.ids.projectId = projectId;
    stage('create destination project', 'ok', projectId);

    const cli = async (name, command, args, mutating) => {
      checkpoint();
      const proc = await runCliProcess(
        opts.cliEntry,
        [...command, ...args, '--api', api, '--json'],
        { timeoutMs: opts.cliMs, signal },
      );
      const stem = `${String(summary.commands.length + 1).padStart(2, '0')}-${name}`;
      await writeFile(
        path.join(out, 'envelopes', `${stem}.json`),
        proc.stdout === '' ? '(empty stdout)\n' : proc.stdout,
      );
      await writeFile(path.join(out, 'logs', `${stem}.stderr.txt`), proc.stderr);
      const read = readEnvelope(command.join(' '), proc, mutating);
      summary.commands.push({
        name,
        argv: [
          'cli/main.ts',
          ...command,
          ...args.map((a) =>
            a === path.resolve(opts.journeyFile) ? summary.journeyFile.path : a,
          ),
          '--api',
          api,
          '--json',
        ],
        exitCode: proc.code,
        signal: proc.signal,
        timedOut: proc.timedOut,
        outcome: read.ok ? read.envelope.outcome : null,
        trusted: read.ok,
        envelopeFile: `envelopes/${stem}.json`,
      });
      return { proc, read };
    };

    // ---- 4. preview: nothing is saved
    const preview = await cli(
      'import-preview',
      ['journeys', 'import'],
      ['--project', projectId, '--file', path.resolve(opts.journeyFile)],
      false,
    );
    if (!preview.read.ok)
      throw new Stop(preview.read.kind, `import preview: ${preview.read.reason}`);
    const pe = preview.read.envelope;
    if (
      preview.proc.code !== 0 ||
      pe.outcome !== 'previewed' ||
      pe.import?.created !== false ||
      pe.import?.destination?.projectId !== projectId
    ) {
      throw new Stop(
        'error',
        `import preview was not a clean preview for the destination project (exit ${preview.proc.code}, outcome ${pe.outcome}): ${bounded(pe.error?.message ?? pe.nextAction ?? '')}`,
      );
    }
    const stillEmpty = await http(
      api,
      'GET',
      `/api/journeys?projectId=${encodeURIComponent(projectId)}`,
      undefined,
      opts.httpMs,
      signal,
    );
    if (
      stillEmpty.status !== 200 ||
      !Array.isArray(stillEmpty.json) ||
      stillEmpty.json.length !== 0
    ) {
      throw new Stop('error', 'the destination project was not empty after a preview');
    }
    stage('preview import', 'ok', `${pe.import.journey?.stepCount} steps, nothing saved`);

    // ---- 5. apply: sent once, never repeated
    current = 'apply import';
    const apply = await cli(
      'import-apply',
      ['journeys', 'import'],
      ['--project', projectId, '--file', path.resolve(opts.journeyFile), '--apply'],
      true,
    );
    if (!apply.read.ok) {
      stage('apply import', apply.read.kind, apply.read.reason);
      throw new Stop(apply.read.kind, `import apply: ${apply.read.reason}`);
    }
    const ae = apply.read.envelope;
    if (apply.proc.code === 3)
      throw new Stop(
        'unconfirmed',
        'the import was sent but not confirmed; inspect the destination project before importing again',
      );
    if (apply.proc.code === 130)
      throw new Stop(
        'interrupted',
        'interrupted during the import; it is not known whether the journey was created',
      );
    const journeyId = ae.import?.journey?.id;
    if (
      apply.proc.code !== 0 ||
      ae.outcome !== 'created' ||
      ae.import?.created !== true ||
      typeof journeyId !== 'string'
    ) {
      if (apply.proc.code === 2)
        throw new Stop(
          'error',
          `the import was refused: ${bounded(ae.error?.message ?? '')}`,
        );
      throw new Stop(
        'unconfirmed',
        `the import answer is contradictory (exit ${apply.proc.code}, outcome ${ae.outcome}); not treating it as created`,
      );
    }
    if (ae.import.destination?.projectId !== projectId) {
      throw new Stop(
        'error',
        'the import receipt names a different project than the destination',
      );
    }
    // The receipt's id is then checked against the service itself, not trusted on its own.
    const stored = await http(
      api,
      'GET',
      `/api/journeys/${encodeURIComponent(journeyId)}`,
      undefined,
      opts.httpMs,
      signal,
    );
    if (
      stored.status !== 200 ||
      stored.json?.projectId !== projectId ||
      stored.json?.id !== journeyId
    ) {
      throw new Stop(
        'error',
        'the service does not show the imported journey in the destination project',
      );
    }
    summary.ids.journeyId = journeyId;
    current = null;
    stage('apply import', 'ok', journeyId);

    // ---- 6. run exactly that journey
    current = 'run journey';
    const run = await cli(
      'run',
      ['run'],
      ['--project', projectId, '--journey', journeyId],
      true,
    );
    current = null;
    if (!run.read.ok) {
      stage('run journey', run.read.kind, run.read.reason);
      throw new Stop(run.read.kind, `run: ${run.read.reason}`);
    }
    const re = run.read.envelope;
    const r = re.run ?? {};
    summary.ids.runId = typeof r.id === 'string' ? r.id : null;
    summary.visual = r.visual ?? null;
    summary.accessibility = r.accessibility ?? null;
    summary.functional = {
      state: r.state ?? null,
      confirmedTerminal: r.confirmedTerminal === true,
      steps: r.steps ?? null,
      failedStep: r.failedStep ?? null,
      durationMs: r.durationMs ?? null,
      evidence: r.evidence ?? null,
      serverError: r.serverError ?? null,
    };
    const code = run.proc.code;
    if (code === 3)
      throw new Stop(
        'unconfirmed',
        `the run outcome was not confirmed (last state "${r.state}"); the server-side run may still be going: ${bounded(re.nextAction ?? '')}`,
      );
    if (code === 130)
      throw new Stop(
        'interrupted',
        'interrupted while waiting for the run; the server-side run was not confirmed cancelled',
      );
    if (code !== 0 && code !== 1)
      throw new Stop(
        'error',
        `run command failed before a result (exit ${code}, outcome ${re.outcome}): ${bounded(re.error?.message ?? '')}`,
      );
    if (
      !summary.ids.runId ||
      r.confirmedTerminal !== true ||
      r.project?.id !== projectId ||
      r.journey?.id !== journeyId
    ) {
      throw new Stop(
        'error',
        'the run result does not belong to the expected project and imported journey, or is not a confirmed terminal state',
      );
    }
    // Independent re-read: the service itself must agree with what the CLI reported.
    const reread = await http(
      api,
      'GET',
      `/api/runs/${encodeURIComponent(summary.ids.runId)}`,
      undefined,
      opts.httpMs,
      signal,
    );
    if (
      reread.status !== 200 ||
      reread.json?.projectId !== projectId ||
      reread.json?.journeyId !== journeyId ||
      reread.json?.status !== r.state
    ) {
      throw new Stop('error', 'the service disagrees with the CLI about the run');
    }
    const passed = code === 0;
    if (
      passed !== (r.state === 'passed') ||
      (passed && re.outcome !== 'passed') ||
      (!passed && re.outcome !== 'not-passed')
    ) {
      throw new Stop(
        'error',
        `contradictory run result: exit ${code}, outcome ${re.outcome}, state ${r.state}`,
      );
    }
    stage(
      'run imported journey',
      passed ? 'ok' : 'failed',
      `run ${summary.ids.runId} is ${r.state}`,
    );

    // ---- 7. supplementary evidence report for the exact confirmed run (never changes the result)
    await collectReport(api, summary, out, opts, signal);

    if (!passed)
      throw new Stop(
        'failed',
        `the imported journey did not pass (state "${r.state}"${r.failedStep ? `, step ${r.failedStep}` : ''})`,
      );
    summary.result = 'passed';
    summary.exitCode = 0;
  } catch (error) {
    if (error instanceof Stop) {
      summary.result = error.result;
      summary.reason = error.message;
    } else if (signal.aborted) {
      const interrupted = !(deadline.signal.aborted && !opts.signal.aborted);
      summary.result = interrupted ? 'interrupted' : current ? 'unconfirmed' : 'error';
      summary.reason = interrupted
        ? 'interrupted'
        : `overall limit of ${opts.overallMs} ms reached`;
    } else {
      summary.result = 'error';
      summary.reason = error instanceof Error ? error.message : String(error);
    }
    if (summary.result === 'error') summary.setupError = summary.reason;
    summary.exitCode = {
      passed: 0,
      failed: 1,
      error: 2,
      unconfirmed: 3,
      interrupted: 130,
    }[summary.result];
    if (summary.evidence.report.status === 'not-attempted') {
      summary.evidence.report.status = 'skipped';
      summary.evidence.report.reason = 'no confirmed terminal run to export';
    }
    log(`${summary.result.toUpperCase()}: ${summary.reason}`);
  } finally {
    clearTimeout(deadlineTimer);
    // ---- cleanup: only what this invocation started, by handle; diagnostics are saved first
    await cleanup(summary, owned, dataDir, out, outReady, opts.stopMs);
  }

  // ---- results
  summary.finishedAt = new Date().toISOString();
  if (outReady) {
    try {
      await writeSummary(summary, out);
    } catch (error) {
      summary.reason = `${summary.reason ? `${summary.reason}; ` : ''}the summary could not be saved: ${error.message}`;
      if (summary.result === 'passed') {
        summary.result = 'error';
        summary.exitCode = 2;
        summary.setupError = summary.reason;
      }
    }
  }
  console.log(textSummary(summary));
  return { exitCode: summary.exitCode, summary };
}

async function prepareOutput(out, root) {
  const resolvedRoot = path.resolve(root);
  if (
    out === resolvedRoot ||
    resolvedRoot.startsWith(out + path.sep) ||
    out === path.parse(out).root
  ) {
    throw new Stop(
      'error',
      `refusing to use ${out} as the output folder: it contains the repository or is a drive root`,
    );
  }
  let entries;
  try {
    entries = await readdir(out);
  } catch (error) {
    if (error.code !== 'ENOENT')
      throw new Stop('error', `cannot use output folder ${out}: ${error.message}`);
    entries = undefined;
  }
  if (entries !== undefined && entries.length > 0) {
    if (!entries.includes(OUTPUT_MARKER)) {
      throw new Stop(
        'error',
        `the output folder ${out} exists and is not empty, and it was not created by this example; choose another --out`,
      );
    }
    await rm(out, { recursive: true, force: true }); // our own earlier output, proven by the marker
  }
  await mkdir(out, { recursive: true });
  await writeFile(
    path.join(out, OUTPUT_MARKER),
    'Created by examples/ci-import-run. Safe to delete.\n',
  );
}

/** Waits until the child printed its own startup line AND answers its probe, and has not exited. */
async function ready(record, expectedLine, probe, timeoutMs, signal, checkpoint) {
  const until = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < until) {
    checkpoint();
    if (record.exited !== undefined) {
      throw new Stop(
        'error',
        `${record.name} exited early (${JSON.stringify(record.exited)})${record.startError ? `: ${record.startError}` : ''}. ${bounded(record.output, 300)}`,
      );
    }
    // The child's own line proves that THIS process owns the address, not some other listener.
    if (record.output.includes(expectedLine)) {
      try {
        if (await probe()) return;
      } catch (error) {
        last = error instanceof Error ? error.message : String(error);
      }
    }
    await sleep(200);
  }
  throw new Stop(
    'error',
    `${record.name} was not ready within ${timeoutMs} ms. ${last} ${bounded(record.output, 300)}`,
  );
}

async function collectReport(api, summary, out, opts, signal) {
  const report = { status: 'failed', required: false };
  summary.evidence.report = report;
  try {
    const made = await http(
      api,
      'POST',
      '/api/reports',
      { runId: summary.ids.runId },
      opts.httpMs,
      signal,
    );
    if (made.status !== 201 || typeof made.json?.id !== 'string') {
      report.reason = `report generation was not confirmed (HTTP ${made.status})`;
      return;
    }
    report.reportId = made.json.id;
    const zip = await http(
      api,
      'GET',
      `/api/reports/${encodeURIComponent(made.json.id)}/files/package.zip`,
      undefined,
      opts.httpMs,
      signal,
    );
    if (
      zip.status !== 200 ||
      zip.bytes.length < 4 ||
      zip.bytes.subarray(0, 2).toString('latin1') !== 'PK'
    ) {
      report.reason = `the report package could not be downloaded (HTTP ${zip.status})`;
      return;
    }
    await mkdir(path.join(out, 'report'), { recursive: true });
    await writeFile(path.join(out, 'report', 'package.zip'), zip.bytes);
    report.status = 'saved';
    report.file = 'report/package.zip';
    report.bytes = zip.bytes.length;
  } catch (error) {
    report.reason = `report collection failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

async function cleanup(summary, owned, dataDir, out, outReady, stopMs) {
  const problems = [];
  for (const record of owned) {
    if (record.exited === undefined) record.child.kill();
  }
  const until = Date.now() + stopMs;
  while (owned.some((r) => r.exited === undefined) && Date.now() < until)
    await sleep(100);
  for (const record of owned) {
    if (record.exited === undefined) {
      record.child.kill('SIGKILL');
      await sleep(300);
      if (record.exited === undefined)
        problems.push(`${record.name} (pid ${record.child.pid}) did not exit`);
    }
  }
  if (outReady) {
    for (const record of owned) {
      try {
        await writeFile(
          path.join(out, 'logs', `${record.name.replace(/\W+/g, '-')}.log`),
          record.output,
        );
      } catch (error) {
        problems.push(`could not save the ${record.name} log: ${error.message}`);
      }
    }
  }
  if (
    dataDir !== undefined &&
    path.basename(dataDir).startsWith('jl-example-') &&
    path.dirname(dataDir) === os.tmpdir()
  ) {
    try {
      await rm(dataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch (error) {
      problems.push(`could not remove ${dataDir}: ${error.message}`);
    }
  }
  summary.cleanup = {
    status: problems.length === 0 ? 'ok' : 'problem',
    details: problems,
  };
}

async function writeSummary(summary, out) {
  await writeFile(
    path.join(out, 'summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  await writeFile(path.join(out, 'summary.txt'), `${textSummary(summary)}\n`);
}

export function textSummary(s) {
  const lines = [
    '',
    `JourneyLedger example "${s.example}": ${s.result.toUpperCase()} (exit code ${s.exitCode})`,
  ];
  if (s.reason) lines.push(`  Why: ${s.reason}`);
  lines.push(
    `  JourneyLedger API (temporary): ${s.addresses.journeyLedgerApi ?? 'not started'}`,
    `  Demo target (temporary):      ${s.addresses.demoTarget ?? 'not started'}`,
    `  Project ${s.ids.projectId ?? '-'}  Journey ${s.ids.journeyId ?? '-'}  Run ${s.ids.runId ?? '-'}`,
  );
  if (s.functional) {
    lines.push(
      `  Functional result: ${s.functional.state}${s.functional.confirmedTerminal ? ' (confirmed terminal)' : ' (NOT confirmed terminal)'}`,
    );
  } else {
    lines.push(
      '  Functional result: none (the journey did not run to a confirmed result)',
    );
  }
  lines.push(
    `  Visual comparison: ${s.visual ? (s.visual.available ? s.visual.overall : `unavailable (${s.visual.reason})`) : 'not reported'}`,
    `  Accessibility scan: ${s.accessibility ? JSON.stringify(s.accessibility) : 'not requested or not reported'}`,
    `  Evidence report (supplementary): ${s.evidence.report.status}${s.evidence.report.reason ? ` (${s.evidence.report.reason})` : ''}`,
    `  Cleanup: ${s.cleanup.status}${s.cleanup.details.length ? ` (${s.cleanup.details.join('; ')})` : ''}`,
    `  Output: ${s.output}`,
  );
  return lines.join('\n');
}

// ------------------------------------------------------------------------------------------ main

function parseArgs(argv) {
  const parsed = {};
  const known = new Set(['out', 'journey-file', 'api-port', 'demo-port']);
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.startsWith('--') ? argv[i].slice(2) : undefined;
    if (key === undefined || !known.has(key) || argv[i + 1] === undefined) {
      throw new Error(
        `Unknown or incomplete option "${argv[i]}". Options: ${[...known].map((k) => `--${k} <value>`).join(', ')}`,
      );
    }
    parsed[key] = argv[i + 1];
  }
  return parsed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const port = (value) => (value === undefined ? undefined : Number(value));
  const controller = new AbortController();
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => controller.abort());
  const options = {
    signal: controller.signal,
    ...(args.out ? { out: path.resolve(args.out) } : {}),
    ...(args['journey-file'] ? { journeyFile: path.resolve(args['journey-file']) } : {}),
    ...(args['api-port'] ? { apiPort: port(args['api-port']) } : {}),
    ...(args['demo-port'] ? { demoPort: port(args['demo-port']) } : {}),
  };
  const { exitCode } = await runExample(options);
  process.exitCode = exitCode;
}

// @vitest-environment node
// Tests for examples/ci-import-run/run.mjs. These start the REAL service and demo site and the REAL
// CLI (and real Chromium for the runs). Only the "misbehaving CLI" tests substitute the CLI, through
// test-support/fakeCli.mjs, and say so in their names.
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OUTPUT_MARKER, runExample } from './run.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FAKE = path.join(here, 'test-support', 'fakeCli.mjs');
const T = 120_000;

let out;
let scratch;
beforeEach(async () => {
  scratch = await mkdtemp(path.join(os.tmpdir(), 'jl-example-test-'));
  out = path.join(scratch, 'out');
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  delete process.env.FAKE_MODE;
  await rm(scratch, { recursive: true, force: true });
});

const run = (extra = {}) => runExample({ out, log: () => {}, ...extra });
const readJson = async (...parts) =>
  JSON.parse(await readFile(path.join(out, ...parts), 'utf8'));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const pidsOf = (summary) =>
  [
    ...summary.stages
      .find((s) => s.name === 'start service and demo')
      .detail.matchAll(/\d+/g),
  ].map((m) => Number(m[0]));
const dataFolderOf = (summary) => summary.stages[0].detail.replace('data folder ', '');
const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  );

describe('REAL: the normal example', () => {
  it(
    'imports and runs the committed journey, keeps consistent ids and diagnostics, and cleans up',
    async () => {
      const { exitCode, summary } = await run();
      expect(exitCode).toBe(0);
      expect(summary).toMatchObject({ result: 'passed', exitCode: 0, schemaVersion: 1 });

      // The saved summary is the same as the returned one, and the output folder is ours.
      const saved = await readJson('summary.json');
      expect(saved.ids).toEqual(summary.ids);
      expect(await exists(path.join(out, OUTPUT_MARKER))).toBe(true);
      expect(await readFile(path.join(out, 'summary.txt'), 'utf8')).toMatch(
        /PASSED \(exit code 0\)/,
      );

      // Ids come from the confirmed receipts and are the same in every stage.
      const apply = await readJson('envelopes', '02-import-apply.json');
      const runEnvelope = await readJson('envelopes', '03-run.json');
      expect(apply).toMatchObject({ outcome: 'created', exitCode: 0 });
      expect(apply.import.destination.projectId).toBe(saved.ids.projectId);
      expect(apply.import.journey.id).toBe(saved.ids.journeyId);
      expect(runEnvelope).toMatchObject({ outcome: 'passed', exitCode: 0 });
      expect(runEnvelope.run.id).toBe(saved.ids.runId);
      expect(runEnvelope.run.project.id).toBe(saved.ids.projectId);
      expect(runEnvelope.run.journey.id).toBe(saved.ids.journeyId);
      expect(saved.functional).toMatchObject({
        state: 'passed',
        confirmedTerminal: true,
      });

      // Functional, visual and accessibility information are separate fields.
      expect(saved.visual.overall).toBe('unreviewed');
      expect(saved.accessibility).toEqual({ requested: false });
      expect(saved.evidence.report).toMatchObject({
        status: 'saved',
        required: false,
        file: 'report/package.zip',
      });
      const zip = await readFile(path.join(out, 'report', 'package.zip'));
      expect(zip.subarray(0, 2).toString('latin1')).toBe('PK');

      // Only the committed journey file is referenced, by its repository path.
      expect(saved.journeyFile.path.replaceAll('\\', '/')).toBe(
        'docs/examples/start-task.journey.json',
      );
      expect(saved.commands.map((c) => [c.name, c.exitCode, c.trusted])).toEqual([
        ['import-preview', 0, true],
        ['import-apply', 0, true],
        ['run', 0, true],
      ]);

      // Cleanup: owned processes are gone, temporary data is gone, diagnostics remain.
      expect(saved.cleanup.status).toBe('ok');
      for (const pid of pidsOf(saved)) expect(alive(pid)).toBe(false);
      expect(await exists(dataFolderOf(saved))).toBe(false);
      expect(await exists(path.join(out, 'logs', 'service.log'))).toBe(true);
    },
    T,
  );

  it(
    'can be run again over its own earlier output, but never over unrelated files',
    async () => {
      expect((await run()).exitCode).toBe(0);
      expect((await run()).exitCode).toBe(0); // marker proves the folder is the example's own
      const other = path.join(scratch, 'precious');
      await rm(other, { recursive: true, force: true });
      const { mkdir } = await import('node:fs/promises');
      await mkdir(other);
      await writeFile(path.join(other, 'notes.txt'), 'keep me');
      const refused = await run({ out: other });
      expect(refused.exitCode).toBe(2);
      expect(refused.summary.reason).toMatch(
        /not empty, and it was not created by this example/,
      );
      expect(await readdir(other)).toEqual(['notes.txt']);
      expect(await readFile(path.join(other, 'notes.txt'), 'utf8')).toBe('keep me');
    },
    T,
  );
});

describe('REAL: a controlled functional failure', () => {
  it(
    'fails the example with exit 1, keeps the diagnostics, and does not call it a setup error',
    async () => {
      const failing = path.join(scratch, 'failing.journey.json');
      const doc = JSON.parse(
        await readFile(
          path.join(here, '..', '..', 'docs', 'examples', 'start-task.journey.json'),
          'utf8',
        ),
      );
      doc.journey.steps[2].expectedText = 'This text is not on the page';
      await writeFile(failing, JSON.stringify(doc, null, 2));

      const { exitCode, summary } = await run({ journeyFile: failing });
      expect(exitCode).toBe(1);
      expect(summary).toMatchObject({ result: 'failed', exitCode: 1, setupError: null });
      expect(summary.functional).toMatchObject({
        state: 'failed',
        confirmedTerminal: true,
        failedStep: 3,
      });
      expect(summary.ids.runId).toBeTruthy();
      // The original failure stays visible and its evidence was still collected and saved.
      expect(summary.reason).toMatch(/did not pass/);
      expect(summary.evidence.report.status).toBe('saved');
      expect((await readJson('envelopes', '03-run.json')).exitCode).toBe(1);
      expect(summary.cleanup.status).toBe('ok');
      expect(await exists(dataFolderOf(summary))).toBe(false);
    },
    T,
  );

  it(
    'reports a journey file the CLI refuses as a setup error (exit 2), not a journey failure',
    async () => {
      const bad = path.join(scratch, 'bad.journey.json');
      await writeFile(bad, '{ "format": "journeyledger.journey", "formatVersion": 99 }');
      const { exitCode, summary } = await run({ journeyFile: bad });
      expect(exitCode).toBe(2);
      expect(summary.result).toBe('error');
      expect(summary.setupError).toMatch(/import preview/);
      expect(summary.ids.journeyId).toBeNull();
      expect(summary.commands).toHaveLength(1); // nothing was applied or run
    },
    T,
  );
});

describe('SIMULATED CLI: untrustworthy answers are never success and never a plain functional failure', () => {
  const cases = [
    ['an unconfirmed import (exit 3)', 'apply-exit3', 3, 'unconfirmed'],
    ['malformed output on stdout', 'apply-malformed', 3, 'unconfirmed'],
    ['empty output with exit 0', 'apply-empty', 3, 'unconfirmed'],
    ['an unsupported envelope version', 'apply-version', 3, 'unconfirmed'],
    [
      'an exit code that contradicts the envelope',
      'apply-contradiction',
      3,
      'unconfirmed',
    ],
  ];
  for (const [label, mode, code, result] of cases) {
    it(
      `${label}: exit ${code}, ${result}, one apply attempt, no journey id invented`,
      async () => {
        process.env.FAKE_MODE = mode;
        const { exitCode, summary } = await run({ cliEntry: FAKE });
        expect(exitCode).toBe(code);
        expect(summary.result).toBe(result);
        expect(summary.ids.journeyId).toBeNull();
        expect(summary.ids.runId).toBeNull();
        expect(summary.commands.filter((c) => c.name === 'import-apply')).toHaveLength(1);
        expect(summary.commands.some((c) => c.name === 'run')).toBe(false);
        expect(summary.evidence.report.status).toBe('skipped');
        expect(summary.cleanup.status).toBe('ok');
      },
      T,
    );
  }

  it(
    'a CLI that never finishes is stopped at the example limit and reported as unconfirmed',
    async () => {
      process.env.FAKE_MODE = 'apply-hang';
      const { exitCode, summary } = await run({ cliEntry: FAKE, cliMs: 1_500 });
      expect(exitCode).toBe(3);
      expect(summary.result).toBe('unconfirmed');
      expect(summary.commands.at(-1)).toMatchObject({
        name: 'import-apply',
        timedOut: true,
        trusted: false,
      });
      expect(pidsOf(summary).some(alive)).toBe(false);
    },
    T,
  );

  it(
    'a run whose result is not confirmed (exit 3) is unconfirmed, not a failed journey',
    async () => {
      process.env.FAKE_MODE = 'run-exit3';
      const { exitCode, summary } = await run({ cliEntry: FAKE });
      expect(exitCode).toBe(3);
      expect(summary.result).toBe('unconfirmed');
      expect(summary.reason).toMatch(/last state "running"/);
      expect(summary.ids.journeyId).toBeTruthy(); // the real import did happen
      expect(summary.evidence.report.status).toBe('skipped');
    },
    T,
  );

  it(
    'a run result for some other journey is rejected even though it says "passed"',
    async () => {
      process.env.FAKE_MODE = 'run-wrong-journey';
      const { exitCode, summary } = await run({ cliEntry: FAKE });
      expect(exitCode).toBe(2);
      expect(summary.result).toBe('error');
      expect(summary.reason).toMatch(
        /does not belong to the expected project and imported journey/,
      );
    },
    T,
  );

  it(
    'a CLI that cannot start is a setup error',
    async () => {
      const { exitCode, summary } = await run({
        cliEntry: path.join(scratch, 'missing-cli.mjs'),
      });
      expect(exitCode).toBe(2);
      expect(summary.result).toBe('error');
      expect(summary.cleanup.status).toBe('ok');
    },
    T,
  );

  it(
    'an interruption during the import is exit 130 and is never success',
    async () => {
      process.env.FAKE_MODE = 'apply-hang';
      const controller = new AbortController();
      const pending = run({ cliEntry: FAKE, signal: controller.signal });
      for (let i = 0; i < 100; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (await exists(path.join(out, 'envelopes', '02-import-apply.json'))) break;
        // The envelope file is written only after the CLI ends, so abort once the apply has started:
        if (i === 30) break;
      }
      controller.abort();
      const { exitCode, summary } = await pending;
      expect(exitCode).toBe(130);
      expect(summary.result).toBe('interrupted');
      expect(summary.cleanup.status).toBe('ok');
    },
    T,
  );
});

describe('REAL: ports that something else already owns', () => {
  /** A stand-in that answers like a healthy JourneyLedger service, and records every request. */
  const impostor = async () => {
    const requests = [];
    const server = http.createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, approvedOrigins: [] }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, port: server.address().port, requests };
  };

  it(
    'does not attach to an existing listener on the service port',
    async () => {
      const other = await impostor();
      try {
        const { exitCode, summary } = await run({ apiPort: other.port });
        expect(exitCode).toBe(2);
        expect(summary.result).toBe('error');
        expect(summary.reason).toMatch(/service exited early/);
        expect(summary.reason).toMatch(/already in use/);
        // Nothing was created in the other program.
        expect(other.requests.some((r) => r.startsWith('POST'))).toBe(false);
        expect(summary.ids.projectId).toBeNull();
      } finally {
        await new Promise((resolve) => other.server.close(resolve));
      }
    },
    T,
  );

  it(
    'does not attach to an existing listener on the demo port',
    async () => {
      const other = await impostor();
      try {
        const { exitCode, summary } = await run({ demoPort: other.port });
        expect(exitCode).toBe(2);
        expect(summary.reason).toMatch(/demo site exited early/);
        expect(other.requests.some((r) => r.startsWith('POST'))).toBe(false);
        expect(summary.cleanup.status).toBe('ok');
      } finally {
        await new Promise((resolve) => other.server.close(resolve));
      }
    },
    T,
  );
});

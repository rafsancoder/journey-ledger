import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createApiServer } from './app.ts';
import { approvedOriginsFromEnv, limitsFromEnv } from './runner/config.ts';
import { ReportManager } from './reports/reportManager.ts';
import { RunManager } from './runner/runManager.ts';
import { VisualManager } from './visual/visualManager.ts';
import { JsonStore } from './store.ts';

/**
 * Entry point for the local service: `npm run server` (or `npm run dev`).
 *
 * The listen address is fixed to 127.0.0.1. Only the port can be changed (JOURNEYLEDGER_PORT).
 * The data file location is fixed by the operator (JOURNEYLEDGER_DATA_FILE), never by a request.
 */
const HOST = '127.0.0.1';
const port = Number(process.env.JOURNEYLEDGER_PORT ?? 8787);
const dataFile =
  process.env.JOURNEYLEDGER_DATA_FILE ??
  path.resolve(import.meta.dirname, '..', 'data', 'journeyledger.json');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid JOURNEYLEDGER_PORT: ${process.env.JOURNEYLEDGER_PORT}`);
  process.exit(1);
}

const store = new JsonStore({ filePath: path.resolve(dataFile) });

// Which local origins the runner may visit, and its time limits, are set here by the operator
// (environment variables), never by a request. A typo stops startup rather than approving
// the wrong thing.
// Revision of JourneyLedger itself, recorded with each run. Optional: if git is missing or this
// is not a checkout it is simply left out. (It says nothing about the site being tested.)
let journeyLedgerRevision: string | undefined;
try {
  journeyLedgerRevision =
    execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: path.resolve(import.meta.dirname, '..'),
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim() || undefined;
} catch {
  journeyLedgerRevision = undefined;
}

let runner: RunManager;
try {
  runner = new RunManager({
    store,
    approvedOrigins: approvedOriginsFromEnv(),
    limits: limitsFromEnv(),
    ...(journeyLedgerRevision ? { journeyLedgerRevision } : {}),
  });
} catch (error) {
  console.error(`Invalid runner configuration: ${(error as Error).message}`);
  process.exit(1);
}

// A previous process may have died mid-run. Turn those runs into "interrupted" so they do not
// show "Running" forever. A damaged data file is reported but does not stop the service.
try {
  const recovered = await runner.reconcile();
  if (recovered > 0) console.log(`Marked ${recovered} unfinished run(s) as interrupted.`);
} catch (error) {
  console.error(`Could not check for unfinished runs: ${(error as Error).message}`);
}

// Reports are built only from recorded evidence. Leftovers of a generation that was cut short
// (temporary folders, unpublished folders) are removed; a finished report is never touched.
const reports = new ReportManager({
  store,
  artifacts: runner.artifacts,
  isRunActive: (runId) => runner.info().activeRunId === runId,
  generatorRevision: journeyLedgerRevision ?? null,
});
try {
  const cleaned = await reports.reconcile();
  if (cleaned > 0) console.log(`Removed ${cleaned} unfinished report export(s).`);
} catch (error) {
  console.error(`Could not check report storage: ${(error as Error).message}`);
}

const server = createApiServer(
  store,
  runner,
  new VisualManager({ store, artifacts: runner.artifacts }),
  reports,
);

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Stop the other process or set JOURNEYLEDGER_PORT.`,
    );
  } else {
    console.error('Server error:', error);
  }
  process.exit(1);
});

server.listen(port, HOST, () => {
  console.log(`JourneyLedger local service: http://${HOST}:${port}`);
  console.log(`Data file: ${store.filePath}`);
  console.log(`Screenshots: ${runner.artifacts.root}`);
  console.log(`Reports: ${reports.root}`);
  console.log(`Approved run targets: ${runner.info().approvedOrigins.join(', ')}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}

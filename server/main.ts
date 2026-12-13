import path from 'node:path';
import { createApiServer } from './app.ts';
import { approvedOriginsFromEnv, limitsFromEnv } from './runner/config.ts';
import { RunManager } from './runner/runManager.ts';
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
let runner: RunManager;
try {
  runner = new RunManager({
    store,
    approvedOrigins: approvedOriginsFromEnv(),
    limits: limitsFromEnv(),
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

const server = createApiServer(store, runner);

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
  console.log(`Approved run targets: ${runner.info().approvedOrigins.join(', ')}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}

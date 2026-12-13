import path from 'node:path';
import { createApiServer } from './app.ts';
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
const server = createApiServer(store);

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
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}

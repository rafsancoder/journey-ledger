import http from 'node:http';
import type { Socket } from 'node:net';

/**
 * A tiny deterministic website that JourneyLedger can test. It is ours: no external APIs,
 * fonts, scripts or images, no login, no personal data, and everything is served from its own
 * origin. It binds to 127.0.0.1 only (see main.ts).
 *
 * Routes:
 *   /                 the demo page: a button and a status message that changes after a delay
 *   /hang             never answers (used to prove that the run time limit stops the browser)
 *   /redirect-away    redirects to another local port (used to prove off-origin redirects fail)
 *   /server-error     answers HTTP 500
 *   anything else     HTTP 404
 */

/** How long after the click the status changes. Long enough to need waiting, short enough to be quick. */
export const DEMO_DELAY_MS = 600;

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>JourneyLedger demo page</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 32rem; padding: 0 1rem; }
  button { font-size: 1rem; padding: .75rem 1.25rem; min-height: 44px; }
  p[data-testid="status"] { margin-top: 1.5rem; font-weight: 600; }
</style>
</head>
<body>
<h1 data-testid="heading">Demo task page</h1>
<p>This page belongs to JourneyLedger's test fixtures.</p>
<button type="button" data-testid="start-button">Start task</button>
<p data-testid="status" role="status">Idle</p>
<script>
  (function () {
    // Not a global named "status": window.status is a built-in string property.
    var statusEl = document.querySelector('[data-testid="status"]');
    document.querySelector('[data-testid="start-button"]').addEventListener('click', function () {
      statusEl.textContent = 'Working...';
      setTimeout(function () { statusEl.textContent = 'Task complete'; }, ${DEMO_DELAY_MS});
    });
  })();
</script>
</body>
</html>
`;

export interface DemoServerOptions {
  /** Where `/redirect-away` sends the browser. Must be a different origin from the demo. */
  redirectTarget: string;
}

export interface DemoServer {
  server: http.Server;
  /** Stops listening and drops hanging connections so `close` completes. */
  close: () => Promise<void>;
}

export function createDemoServer(options: DemoServerOptions): DemoServer {
  const sockets = new Set<Socket>();

  const server = http.createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const common = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, common).end();
      return;
    }
    if (path === '/') {
      res.writeHead(200, {
        ...common,
        'Content-Type': 'text/html; charset=utf-8',
        // Everything the page needs is inline, so nothing may load from anywhere else.
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
      });
      res.end(PAGE);
      return;
    }
    if (path === '/hang') {
      res.writeHead(200, { ...common, 'Content-Type': 'text/html; charset=utf-8' });
      res.write('<!doctype html><title>hang</title>'); // headers sent, body never finishes
      return;
    }
    if (path === '/redirect-away') {
      res.writeHead(302, { ...common, Location: options.redirectTarget }).end();
      return;
    }
    if (path === '/server-error') {
      res.writeHead(500, { ...common, 'Content-Type': 'text/plain' });
      res.end('Deliberate demo error');
      return;
    }
    res.writeHead(404, { ...common, 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  return {
    server,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        for (const socket of sockets) socket.destroy();
      }),
  };
}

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
 *   POST /__fixture/theme   switch the page's look (see below)
 *   anything else     HTTP 404
 *
 * Fixture themes (Day 6). The page can be shown in two looks so the visual comparison can be
 * demonstrated deterministically without editing any code:
 *   default   the page exactly as in earlier days (its HTML is byte-for-byte unchanged)
 *   changed   the same page, selectors and text, but a different button and heading colour
 * The look is kept in memory only. It starts as JOURNEYLEDGER_DEMO_THEME (default `default`) and
 * is switched with `npm run demo:theme -- changed` or `-- default`. Switching it never changes the
 * functional behaviour: every selector and every text the journeys check stays the same.
 */

export const DEMO_THEMES = ['default', 'changed'] as const;
export type DemoTheme = (typeof DEMO_THEMES)[number];
export const isDemoTheme = (value: unknown): value is DemoTheme =>
  (DEMO_THEMES as readonly unknown[]).includes(value);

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

/** Extra rules for the "changed" theme only; the default page contains none of this. */
const CHANGED_THEME_CSS = `  button { background: #d9480f; color: #ffffff; border: 2px solid #7a2606; }
  h1 { color: #7a2606; }
`;

/**
 * Accessibility fixture (Day 7). `/a11y` is a second page with the same demo selectors and
 * behaviour, plus two DELIBERATE accessibility problems that an automated scan can find:
 *   - a visible text input with no label or accessible name   (axe rule: label)
 *   - a visible button with no accessible name                  (axe rule: button-name)
 * `broken` (the default) has both; `fixed` gives the input a label and the button a name.
 * Only `/a11y` changes; the main demo page `/` is untouched. Switch with
 * `npm run demo:a11y -- fixed|broken`. The problems are synthetic and for demonstration only.
 */
export const DEMO_A11Y_STATES = ['broken', 'fixed'] as const;
export type DemoA11yState = (typeof DEMO_A11Y_STATES)[number];
export const isDemoA11yState = (value: unknown): value is DemoA11yState =>
  (DEMO_A11Y_STATES as readonly unknown[]).includes(value);

const A11Y_CONTROLS: Record<DemoA11yState, string> = {
  broken: `<p><span>Your name</span> <input type="text" data-testid="name-input"></p>
<p><button type="button" class="icon" data-testid="icon-button"></button> Settings</p>`,
  fixed: `<p><label for="name-input">Your name</label> <input type="text" id="name-input" data-testid="name-input"></p>
<p><button type="button" class="icon" data-testid="icon-button" aria-label="Open settings"></button> Settings</p>`,
};

/** The accessibility page also honours the look switch, so one report can show both a real scan
 * and a real visual change. With the default look the page is exactly what Day 7 served. */
function a11yPageFor(state: DemoA11yState, theme: DemoTheme = 'default'): string {
  const page = a11yBase(state);
  return theme === 'default'
    ? page
    : page.replace('</style>', `${CHANGED_THEME_CSS}</style>`);
}

function a11yBase(state: DemoA11yState): string {
  return PAGE.replace(
    '<title>JourneyLedger demo page</title>',
    '<title>JourneyLedger demo page (accessibility fixture)</title>',
  )
    .replace(
      '</style>',
      `  input { font-size: 1rem; padding: .5rem; min-height: 44px; }
  button.icon { width: 44px; padding: 0; background: #1f4fbf; border: 2px solid #12306f; }
</style>`,
    )
    .replace(
      '<p data-testid="status" role="status">Idle</p>',
      `${A11Y_CONTROLS[state]}\n<p data-testid="status" role="status">Idle</p>`,
    );
}

function pageFor(theme: DemoTheme): string {
  return theme === 'default'
    ? PAGE
    : PAGE.replace('</style>', `${CHANGED_THEME_CSS}</style>`);
}

export interface DemoServerOptions {
  /** Starting look. Defaults to "default". */
  theme?: DemoTheme;
  /** Starting state of the `/a11y` page. Defaults to "broken" (it has the deliberate problems). */
  a11y?: DemoA11yState;
  /** Where `/redirect-away` sends the browser. Must be a different origin from the demo. */
  redirectTarget: string;
}

export interface DemoServer {
  server: http.Server;
  /** Stops listening and drops hanging connections so `close` completes. */
  close: () => Promise<void>;
}

export { PAGE as DEFAULT_PAGE_HTML };

export function createDemoServer(options: DemoServerOptions): DemoServer {
  const sockets = new Set<Socket>();
  let theme: DemoTheme = options.theme ?? 'default';
  let a11y: DemoA11yState = options.a11y ?? 'broken';

  const server = http.createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const common = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (path === '/__fixture/a11y') {
      // Same protections as the theme switch: POST, JSON, loopback host, tiny body.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      const local = host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
      if (
        req.method !== 'POST' ||
        !local ||
        !(req.headers['content-type'] ?? '').startsWith('application/json')
      ) {
        res.writeHead(405, { ...common, Allow: 'POST' }).end();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size <= 1024) chunks.push(chunk);
      });
      req.on('end', () => {
        let wanted: unknown;
        try {
          wanted = (
            JSON.parse(Buffer.concat(chunks).toString('utf8')) as { state?: unknown }
          ).state;
        } catch {
          wanted = undefined;
        }
        if (size > 1024 || !isDemoA11yState(wanted)) {
          res.writeHead(400, { ...common, 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: `state must be one of: ${DEMO_A11Y_STATES.join(', ')}`,
              state: a11y,
            }),
          );
          return;
        }
        a11y = wanted;
        res.writeHead(200, { ...common, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ state: a11y }));
      });
      return;
    }
    if (path === '/__fixture/theme') {
      // Local test control only. JSON is required, which a web page on another site cannot send
      // to this server without a pre-flight request that the server never answers.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      const local = host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
      if (
        req.method !== 'POST' ||
        !local ||
        !(req.headers['content-type'] ?? '').startsWith('application/json')
      ) {
        res.writeHead(405, { ...common, Allow: 'POST' }).end();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size <= 1024) chunks.push(chunk);
      });
      req.on('end', () => {
        let wanted: unknown;
        try {
          wanted = (
            JSON.parse(Buffer.concat(chunks).toString('utf8')) as { theme?: unknown }
          ).theme;
        } catch {
          wanted = undefined;
        }
        if (size > 1024 || !isDemoTheme(wanted)) {
          res.writeHead(400, { ...common, 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: `theme must be one of: ${DEMO_THEMES.join(', ')}`,
              theme,
            }),
          );
          return;
        }
        theme = wanted;
        res.writeHead(200, { ...common, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ theme }));
      });
      return;
    }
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
      res.end(pageFor(theme));
      return;
    }
    if (path === '/a11y') {
      res.writeHead(200, {
        ...common,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
      });
      res.end(a11yPageFor(a11y, theme));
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

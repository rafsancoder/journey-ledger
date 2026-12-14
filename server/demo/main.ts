import { DEFAULT_DEMO_PORT } from '../runner/config.ts';
import {
  createDemoServer,
  DEMO_A11Y_STATES,
  DEMO_THEMES,
  isDemoA11yState,
  isDemoTheme,
} from './demoServer.ts';

/** `npm run demo`: the bundled demo website on 127.0.0.1 only. */
const HOST = '127.0.0.1';
const port = Number(process.env.JOURNEYLEDGER_DEMO_PORT ?? DEFAULT_DEMO_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65534) {
  console.error(
    `Invalid JOURNEYLEDGER_DEMO_PORT: ${process.env.JOURNEYLEDGER_DEMO_PORT}`,
  );
  process.exit(1);
}

// The redirect demo points at the next port, which nothing approves.
const requestedTheme = process.env.JOURNEYLEDGER_DEMO_THEME ?? 'default';
if (!isDemoTheme(requestedTheme)) {
  console.error(
    `Invalid JOURNEYLEDGER_DEMO_THEME: ${requestedTheme} (use ${DEMO_THEMES.join(' or ')})`,
  );
  process.exit(1);
}
const requestedA11y = process.env.JOURNEYLEDGER_DEMO_A11Y ?? 'broken';
if (!isDemoA11yState(requestedA11y)) {
  console.error(
    `Invalid JOURNEYLEDGER_DEMO_A11Y: ${requestedA11y} (use ${DEMO_A11Y_STATES.join(' or ')})`,
  );
  process.exit(1);
}
const demo = createDemoServer({
  redirectTarget: `http://${HOST}:${port + 1}/`,
  theme: requestedTheme,
  a11y: requestedA11y,
});

demo.server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Demo port ${port} is already in use. Set JOURNEYLEDGER_DEMO_PORT to another port.`
      : `Demo server error: ${error.message}`,
  );
  process.exit(1);
});

demo.server.listen(port, HOST, () => {
  console.log(`JourneyLedger demo site: http://${HOST}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void demo.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}

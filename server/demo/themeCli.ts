import { DEFAULT_DEMO_PORT } from '../runner/config.ts';
import { DEMO_THEMES, isDemoTheme } from './demoServer.ts';

/**
 * `npm run demo:theme -- changed` (or `default`): switch the look of the RUNNING demo website
 * so a visual change can be shown on purpose. Talks to 127.0.0.1 only. Nothing is stored: when
 * the demo site restarts it uses JOURNEYLEDGER_DEMO_THEME again (default `default`).
 */
const wanted = process.argv[2];
if (!isDemoTheme(wanted)) {
  console.error(`Usage: npm run demo:theme -- <${DEMO_THEMES.join('|')}>`);
  process.exit(1);
}
const port = Number(process.env.JOURNEYLEDGER_DEMO_PORT ?? DEFAULT_DEMO_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65534) {
  console.error(
    `Invalid JOURNEYLEDGER_DEMO_PORT: ${process.env.JOURNEYLEDGER_DEMO_PORT}`,
  );
  process.exit(1);
}

try {
  const response = await fetch(`http://127.0.0.1:${port}/__fixture/theme`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: wanted }),
  });
  if (!response.ok) {
    console.error(`The demo site refused the change (HTTP ${response.status}).`);
    process.exit(1);
  }
  console.log(`Demo site theme is now "${wanted}" (http://127.0.0.1:${port}).`);
} catch {
  console.error(
    `Cannot reach the demo site on 127.0.0.1:${port}. Start it with "npm run demo" first.`,
  );
  process.exit(1);
}

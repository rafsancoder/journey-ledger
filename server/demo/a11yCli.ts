import { DEFAULT_DEMO_PORT } from '../runner/config.ts';
import { DEMO_A11Y_STATES, isDemoA11yState } from './demoServer.ts';

/**
 * `npm run demo:a11y -- fixed` (or `broken`): switch the RUNNING demo website's /a11y page
 * between its deliberate accessibility problems and the corrected version, so a failing and a
 * corrected scan can be shown on purpose. Talks to 127.0.0.1 only. Nothing is stored: when the
 * demo site restarts it uses JOURNEYLEDGER_DEMO_A11Y again (default `broken`).
 */
const wanted = process.argv[2];
if (!isDemoA11yState(wanted)) {
  console.error(`Usage: npm run demo:a11y -- <${DEMO_A11Y_STATES.join('|')}>`);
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
  const response = await fetch(`http://127.0.0.1:${port}/__fixture/a11y`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: wanted }),
  });
  if (!response.ok) {
    console.error(`The demo site refused the change (HTTP ${response.status}).`);
    process.exit(1);
  }
  console.log(`Demo /a11y page is now "${wanted}" (http://127.0.0.1:${port}/a11y).`);
} catch {
  console.error(
    `Cannot reach the demo site on 127.0.0.1:${port}. Start it with "npm run demo" first.`,
  );
  process.exit(1);
}

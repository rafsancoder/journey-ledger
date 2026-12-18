// Starts the local API, the demo website and the Vite dev server together, and stops all of them
// when any one exits. Plain Node (no extra dependency). Every child is a node process, so no shell
// is needed.
//
//   npm run dev          start everything
//   npm run quickstart   the same, and add the demo project and its four example journeys once the
//                        service is ready (what a first-time visitor wants)
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const viteBin = fileURLToPath(
  new URL('../node_modules/vite/bin/vite.js', import.meta.url),
);
const seed = process.argv.includes('--seed');

const apiPort = Number(process.env.JOURNEYLEDGER_PORT ?? 8787);
const demoPort = Number(process.env.JOURNEYLEDGER_DEMO_PORT ?? 4180);
const webPort = Number(process.env.JOURNEYLEDGER_WEB_PORT ?? 5173);

/** True when something already listens on this loopback port. */
function inUse(port) {
  return new Promise((resolve) => {
    const probe = net.createConnection({ host: '127.0.0.1', port });
    probe.once('connect', () => {
      probe.destroy();
      resolve(true);
    });
    probe.once('error', () => resolve(false));
  });
}

// A busy port used to end in a long technical error from Vite. Say what it means instead.
const busy = [];
for (const [name, port] of [
  ['the local service', apiPort],
  ['the demo website', demoPort],
  ['the web app', webPort],
]) {
  if (await inUse(port)) busy.push(`  - ${name}: port ${port}`);
}
if (busy.length > 0) {
  console.error(
    [
      'JourneyLedger cannot start because these ports are already in use:',
      ...busy,
      '',
      'JourneyLedger may already be running. If so, open http://127.0.0.1:' +
        webPort +
        ' in your browser.',
      'Otherwise close the program that uses the port (an earlier "npm run dev" window is the',
      'usual cause) and run the command again.',
    ].join('\n'),
  );
  process.exit(1);
}

const children = [
  spawn(process.execPath, ['server/main.ts'], { cwd: root, stdio: 'inherit' }),
  spawn(process.execPath, ['server/demo/main.ts'], { cwd: root, stdio: 'inherit' }),
  spawn(process.execPath, [viteBin], { cwd: root, stdio: 'inherit' }),
];

let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  setTimeout(() => process.exit(code), 300).unref();
}

for (const child of children) {
  child.on('exit', (code) => stopAll(code ?? 0));
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

if (seed) {
  // Wait until the service and the web app answer, add the demo, then say where to go.
  const ready = async (url) => {
    for (let i = 0; i < 120 && !stopping; i++) {
      try {
        if ((await fetch(url)).ok) return true;
      } catch {
        /* not up yet */
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return false;
  };
  const up =
    (await ready(`http://127.0.0.1:${apiPort}/api/health`)) &&
    (await ready(`http://127.0.0.1:${webPort}/`));
  if (up && !stopping) {
    const seeding = spawn(process.execPath, ['server/demo/seedCli.ts'], {
      cwd: root,
      stdio: 'inherit',
    });
    seeding.on('exit', () => {
      console.log(
        `\nReady. Open http://127.0.0.1:${webPort} in your browser, choose Journeys, and press` +
          ' "Run journey" on "Demo: start task (should pass)".\nPress Ctrl+C to stop.',
      );
    });
  } else if (!stopping) {
    console.error('The service did not become ready in time; see the messages above.');
  }
}

// Starts the local API and the Vite dev server together, and stops both when either exits.
// Plain Node (no extra dependency). Both children are node processes, so no shell is needed.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const viteBin = fileURLToPath(
  new URL('../node_modules/vite/bin/vite.js', import.meta.url),
);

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

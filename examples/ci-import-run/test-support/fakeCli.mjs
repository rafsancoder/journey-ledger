// TEST SUPPORT ONLY. A stand-in for cli/main.ts that behaves like the real CLI except at the stage
// named by FAKE_MODE, where it misbehaves on purpose. Used by run.test.mjs through the example's
// `cliEntry` option. It is never used by `npm run example:ci`.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const mode = process.env.FAKE_MODE ?? '';
const isApply = args.includes('import') && args.includes('--apply');
const isRun = args[0] === 'run';

const envelope = (command, extra) =>
  JSON.stringify({
    schemaVersion: 1,
    command,
    apiUrl: 'http://127.0.0.1:1',
    error: null,
    nextAction: null,
    ...extra,
  });

const real = () => {
  const entry = fileURLToPath(new URL('../../../cli/main.ts', import.meta.url));
  const result = spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8' });
  return result;
};
const relay = () => {
  const result = real();
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
};

if (isApply && mode.startsWith('apply-')) {
  if (mode === 'apply-exit3') {
    console.log(
      envelope('journeys import', { outcome: 'unconfirmed', exitCode: 3, import: null }),
    );
    process.exit(3);
  }
  if (mode === 'apply-malformed') {
    console.log('this is not json');
    process.exit(0);
  }
  if (mode === 'apply-empty') process.exit(0);
  if (mode === 'apply-version') {
    console.log(
      envelope('journeys import', { outcome: 'created', exitCode: 0, schemaVersion: 2 }),
    );
    process.exit(0);
  }
  if (mode === 'apply-contradiction') {
    console.log(
      envelope('journeys import', { outcome: 'created', exitCode: 0, import: null }),
    );
    process.exit(1);
  }
  if (mode === 'apply-hang') setInterval(() => {}, 1000);
  else process.exit(99);
} else if (isRun && mode === 'run-exit3') {
  // The real import happened; the run answer is "not confirmed".
  console.log(
    envelope('run', {
      outcome: 'unconfirmed',
      exitCode: 3,
      run: { id: 'run-lost', state: 'running', confirmedTerminal: false },
    }),
  );
  process.exit(3);
} else if (isRun && mode === 'run-wrong-journey') {
  console.log(
    envelope('run', {
      outcome: 'passed',
      exitCode: 0,
      run: {
        id: 'run-other',
        state: 'passed',
        confirmedTerminal: true,
        project: { id: 'x' },
        journey: { id: 'someone-elses-journey' },
      },
    }),
  );
  process.exit(0);
} else {
  relay();
}

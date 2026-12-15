import { readFileSync } from 'node:fs';
import { runCli } from './commands.ts';

/**
 * Entry point: `npm run --silent cli -- <command>` (or `node cli/main.ts <command>`).
 * Sets process.exitCode and lets the process end by itself, so output is fully written.
 */
function packageVersion(): string {
  try {
    const text = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === 'object' && parsed !== null && 'version' in parsed) {
      const { version } = parsed as { version: unknown };
      if (typeof version === 'string') return version;
    }
  } catch {
    // fall through
  }
  return 'unknown';
}

const controller = new AbortController();
const onSigint = () => controller.abort();
process.once('SIGINT', onSigint);

try {
  process.exitCode = await runCli(
    process.argv.slice(2),
    process.env,
    {
      out: (text) => void process.stdout.write(text),
      err: (text) => void process.stderr.write(text),
    },
    controller.signal,
    { version: packageVersion() },
  );
} catch (error) {
  process.stderr.write(
    `Unexpected CLI error: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 2;
} finally {
  process.removeListener('SIGINT', onSigint);
}

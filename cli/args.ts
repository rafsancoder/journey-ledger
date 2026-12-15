import { parseArgs } from 'node:util';

/**
 * Command-line parsing for the JourneyLedger CLI. Pure: no I/O, so it can be tested directly.
 * Uses Node's own `util.parseArgs` in strict mode, then checks which options each command allows.
 */

export type CommandName =
  | 'projects list'
  | 'journeys list'
  | 'journeys export'
  | 'journeys import'
  | 'run'
  | 'status';

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_WAIT_SECONDS = 86_400;

export type Parsed =
  | { kind: 'help'; topic: CommandName | undefined }
  | { kind: 'version' }
  | {
      kind: 'command';
      command: CommandName;
      json: boolean;
      api: string | undefined;
      project: string | undefined;
      journey: string | undefined;
      run: string | undefined;
      file: string | undefined;
      output: string | undefined;
      apply: boolean;
      waitSeconds: number | undefined;
    }
  | { kind: 'error'; message: string; json: boolean };

const ALLOWED: Record<CommandName, readonly string[]> = {
  'projects list': ['json', 'api'],
  'journeys list': ['json', 'api', 'project'],
  'journeys export': ['json', 'api', 'project', 'journey', 'output'],
  'journeys import': ['json', 'api', 'project', 'file', 'apply'],
  run: ['json', 'api', 'project', 'journey', 'wait-seconds'],
  status: ['json', 'api', 'run'],
};

const REQUIRED: Record<CommandName, readonly string[]> = {
  'projects list': [],
  'journeys list': ['project'],
  'journeys export': ['project', 'journey', 'output'],
  'journeys import': ['project', 'file'],
  run: ['project', 'journey'],
  status: ['run'],
};

const COMMANDS = Object.keys(ALLOWED) as CommandName[];

export function parseCli(argv: readonly string[]): Parsed {
  const json = argv.includes('--json');
  const fail = (message: string): Parsed => ({ kind: 'error', message, json });

  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        json: { type: 'boolean' },
        api: { type: 'string' },
        project: { type: 'string' },
        journey: { type: 'string' },
        run: { type: 'string' },
        file: { type: 'string' },
        output: { type: 'string' },
        apply: { type: 'boolean' },
        'wait-seconds': { type: 'string' },
      },
    });
  } catch (error) {
    return fail(
      error instanceof Error ? cleanParseMessage(error.message) : 'Bad arguments.',
    );
  }
  const { values, positionals } = parsed;

  const words = positionals.join(' ');
  const command = COMMANDS.find((name) => name === words);

  if (values.version === true) {
    return positionals.length === 0 && Object.keys(values).length === 1
      ? { kind: 'version' }
      : fail('--version cannot be combined with other arguments.');
  }
  if (values.help === true) {
    if (positionals.length === 0) return { kind: 'help', topic: undefined };
    if (command !== undefined) return { kind: 'help', topic: command };
    return fail(unknownCommandMessage(words));
  }
  if (positionals.length === 0) {
    return fail('No command given.');
  }
  if (command === undefined) return fail(unknownCommandMessage(words));

  const supplied = Object.keys(values);
  for (const name of supplied) {
    if (!ALLOWED[command].includes(name)) {
      return fail(`The option --${name} is not valid for "${command}".`);
    }
  }
  for (const name of supplied) {
    const value = (values as Record<string, string | boolean | undefined>)[name];
    if (typeof value === 'string' && value.trim() === '') {
      return fail(`The option --${name} needs a value.`);
    }
  }
  for (const name of REQUIRED[command]) {
    if ((values as Record<string, unknown>)[name] === undefined) {
      return fail(
        `"${command}" needs --${name} <${name === 'file' || name === 'output' ? 'file' : 'id'}>.`,
      );
    }
  }
  for (const name of ['project', 'journey', 'run'] as const) {
    const value = values[name];
    if (value !== undefined && !ID_PATTERN.test(value)) {
      return fail(
        `--${name} must be an id as shown by the list commands (letters, digits, "-" and "_", at most 64 characters).`,
      );
    }
  }

  let waitSeconds: number | undefined;
  const rawWait = values['wait-seconds'];
  if (rawWait !== undefined) {
    if (!/^[0-9]+$/.test(rawWait)) {
      return fail('--wait-seconds must be a whole number of seconds, such as 120.');
    }
    waitSeconds = Number(rawWait);
    if (waitSeconds < 1 || waitSeconds > MAX_WAIT_SECONDS) {
      return fail(`--wait-seconds must be between 1 and ${MAX_WAIT_SECONDS}.`);
    }
  }

  return {
    kind: 'command',
    command,
    json,
    api: values.api,
    project: values.project,
    journey: values.journey,
    run: values.run,
    file: values.file,
    output: values.output,
    apply: values.apply === true,
    waitSeconds,
  };
}

function unknownCommandMessage(words: string): string {
  return `Unknown command "${words}". Commands: ${COMMANDS.join(', ')}.`;
}

/** Node's messages end with usage hints that do not apply here ("To specify a option...") */
function cleanParseMessage(message: string): string {
  const first = message.split('. To specify')[0] ?? message;
  return first.endsWith('.') ? first : `${first}.`;
}

import type { CommandName } from './args.ts';

const USAGE = `JourneyLedger CLI: a client of the local JourneyLedger service.

Usage:
  npm run --silent cli -- <command> [options]

Commands:
  projects list                          List projects (id, name, base URL)
  journeys list --project <id>           List a project's journeys (id, name, viewport, steps)
  journeys export --project <id> --journey <id> --output <file>
                                         Save one journey's definition as a portable JSON file
                                         (refuses to overwrite an existing file)
  journeys import --project <id> --file <file> [--apply]
                                         Preview importing a file into that project (saves nothing);
                                         with --apply, create ONE new journey from it
  run --project <id> --journey <id>      Start ONE saved journey and wait for its result
  status --run <id>                      Show an existing run's recorded state

Options:
  --json                Print one JSON result object on stdout (progress goes to stderr)
  --api <url>           Service address (default http://127.0.0.1:8787, or JOURNEYLEDGER_API_URL)
                        Only localhost, 127.0.0.1 and [::1] are accepted.
  --output <file>       journeys export: the new file to write
  --file <file>         journeys import: the journey file to read (at most 192 KiB)
  --apply               journeys import: really create the journey (default is preview only)
  --wait-seconds <n>    run only: stop waiting after n seconds (1 to 86400).
                        Default: the service's run limit plus 30 seconds.
  -h, --help            Show this help (also: <command> --help)
  -v, --version         Show the version

Exit codes:
  0    run: the service confirmed the journey passed. Lists and status: the query worked.
       export written; import previewed (nothing saved); import applied and confirmed.
  1    run: the service confirmed the run finished and did not pass.
  2    Invalid arguments or configuration, a refused start, or a failed read.
  3    Run acceptance or completion could not be confirmed (the run may still exist), or an
       --apply import was sent but its result could not be confirmed (the journey may exist).
  130  Interrupted with Ctrl+C. This stops the CLI's waiting; it does not cancel the run.

The service must already be running (npm run dev). The CLI never starts one, never reads the
data file, and never approves baselines.
`;

const TOPICS: Record<CommandName, string> = {
  'projects list':
    'Usage: npm run --silent cli -- projects list [--json] [--api <url>]\n',
  'journeys list':
    'Usage: npm run --silent cli -- journeys list --project <project-id> [--json] [--api <url>]\n',
  run: `Usage: npm run --silent cli -- run --project <project-id> --journey <journey-id> [--wait-seconds <n>] [--json] [--api <url>]

Starts exactly one request for that journey, prints the run id as soon as the service accepts it,
and waits for the final result. No accessibility scan, comparison or report is requested.
The start request is never repeated. If its answer is lost, the exit code is 3: check the Runs
page of the web interface before trying again.
`,
  'journeys export': `Usage: npm run --silent cli -- journeys export --project <project-id> --journey <journey-id> --output <file.json> [--json] [--api <url>]

Writes the journey's definition (name, description, viewport and steps) to a NEW file. Ids, timestamps,
runs, screenshots, baselines and the project's address are not included. An existing file is never replaced.
`,
  'journeys import': `Usage: npm run --silent cli -- journeys import --project <destination-project-id> --file <file.json> [--apply] [--json] [--api <url>]

Without --apply this only validates the file against the destination project and shows what would be
created; nothing is saved. With --apply it creates one new journey with new ids and prints its id. It
never changes or replaces an existing journey and never runs anything. If the answer to --apply is lost
the exit code is 3: inspect the project before importing again.
`,
  status:
    'Usage: npm run --silent cli -- status --run <run-id> [--json] [--api <url>]\n\nExit 0 means the query worked; read the reported run state for the journey result.\n',
};

export function helpText(topic: CommandName | undefined): string {
  return topic === undefined ? USAGE : TOPICS[topic];
}

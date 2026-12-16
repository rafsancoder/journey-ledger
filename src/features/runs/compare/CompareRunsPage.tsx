import { useEffect, useState } from 'react';
import { isTerminalRun, pairProblem } from '../../../../shared/runComparison.ts';
import type { RunSummary, TestRun } from '../../../../shared/types.ts';
import { ApiError, getRun, listRuns } from '../../../api/client';
import { useLoad } from '../../../api/useLoad';
import { compareHref } from '../../../app/routes';
import { EmptyState } from '../../../components/EmptyState';
import { LoadFailure, Loading } from '../../../components/LoadStates';
import { Notice } from '../../../components/Notice';
import { buttonSecondary, controlClass } from '../../../components/styles';
import { formatDateTime } from '../../../data/format';
import { ExportComparison } from './ExportComparison';
import type { ExportPair } from './ExportComparison';
import { RunComparisonView } from './RunComparisonView';

/**
 * Compare two saved runs of one journey. Read-only: this page only reads saved records. It never
 * starts a run, approves a baseline, captures a screenshot or creates a comparison record.
 *
 * The selection lives in the address (`#/runs/compare?a=<id>&b=<id>`), so a refresh or a shared
 * link shows the same pair. An unavailable selection is explained, never replaced by another run.
 */

const STATUS_WORDS: Record<RunSummary['status'], string> = {
  passed: 'Passed',
  failed: 'Failed',
  error: 'Error',
  interrupted: 'Interrupted',
  running: 'Running',
};

function optionLabel(run: RunSummary): string {
  return `${run.journeyName} · ${formatDateTime(run.startedAt)} · ${STATUS_WORDS[run.status]} · ${run.viewport === 'mobile' ? 'Mobile' : 'Desktop'} · ${run.id}`;
}

// ------------------------------------------------------------------------- loading the pair

type Side = { ok: true; run: TestRun } | { ok: false; error: Error };
interface PairResult {
  key: string;
  a: Side;
  b: Side;
}

/**
 * Loads exactly the two selected runs. The result is stored together with the key it was loaded
 * for and is only used while that key is still the current selection, so a slow answer for an
 * earlier pair can never be shown next to the current labels.
 */
function usePair(a: string | null, b: string | null, enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<PairResult | null>(null);
  const key = enabled && a !== null && b !== null ? `${a}|${b}|${attempt}` : null;

  useEffect(() => {
    if (key === null || a === null || b === null) return;
    let stale = false;
    const side = (promise: Promise<TestRun>): Promise<Side> =>
      promise.then(
        (run): Side => ({ ok: true, run }),
        (error: unknown): Side => ({
          ok: false,
          error: error instanceof Error ? error : new Error(String(error)),
        }),
      );
    void Promise.all([side(getRun(a)), side(getRun(b))]).then(([sa, sb]) => {
      if (!stale) setSettled({ key, a: sa, b: sb });
    });
    return () => {
      stale = true;
    };
  }, [key, a, b]);

  const retry = () => setAttempt((n) => n + 1);
  if (key === null) return { state: 'idle' as const, retry };
  if (settled === null || settled.key !== key)
    return { state: 'loading' as const, retry };
  return { state: 'ready' as const, result: settled, retry };
}

// ------------------------------------------------------------------------------- selectors

function RunSelect({
  id,
  label,
  value,
  runs,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  runs: RunSummary[];
  onChange: (id: string | null) => void;
}) {
  // A value that is not among the options is shown as "Choose a run", never as another run.
  const shown = value !== null && runs.some((r) => r.id === value) ? value : '';
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <select
        id={id}
        value={shown}
        onChange={(event) =>
          onChange(event.target.value === '' ? null : event.target.value)
        }
        className={controlClass}
      >
        <option value="">Choose a run</option>
        {runs.map((run) => (
          <option key={run.id} value={run.id}>
            {optionLabel(run)}
          </option>
        ))}
      </select>
    </div>
  );
}

function setSelection(a: string | null, b: string | null) {
  window.location.hash = compareHref(a, b);
}

// ------------------------------------------------------------------------------------ page

export function CompareRunsPage({
  a,
  b,
  invalid,
}: {
  a: string | null;
  b: string | null;
  invalid: ('a' | 'b')[];
}) {
  const list = useLoad(listRuns);
  const [cleared, setCleared] = useState<string | null>(null);

  const requested = a !== null && b !== null && a !== b && invalid.length === 0;
  const pair = usePair(a, b, requested);

  if (list.status === 'loading') return <Loading what="saved runs" />;
  if (list.status === 'error') {
    return <LoadFailure what="saved runs" error={list.error} onRetry={list.retry} />;
  }

  const finished = list.data.filter((r) => isTerminalRun(r.status));
  const byJourney = new Map<string, number>();
  for (const run of finished) {
    byJourney.set(run.journeyId, (byJourney.get(run.journeyId) ?? 0) + 1);
  }
  const canCompareSomething = [...byJourney.values()].some((n) => n >= 2);

  const chosenA = finished.find((r) => r.id === a) ?? null;
  // Run B can only be a different run of the same journey. Until Run A is chosen, any is offered.
  const optionsB = chosenA
    ? finished.filter(
        (r) =>
          r.id !== chosenA.id &&
          r.projectId === chosenA.projectId &&
          r.journeyId === chosenA.journeyId,
      )
    : finished;
  // Run A can be any finished run that has at least one other finished run of its journey.
  const optionsA = finished.filter((r) => (byJourney.get(r.journeyId) ?? 0) >= 2);

  const changeA = (next: string | null) => {
    const nextRun = finished.find((r) => r.id === next);
    const currentB = finished.find((r) => r.id === b);
    const compatible =
      nextRun &&
      currentB &&
      nextRun.projectId === currentB.projectId &&
      nextRun.journeyId === currentB.journeyId &&
      nextRun.id !== currentB.id;
    if (b !== null && !compatible) {
      setCleared(
        'Run B was cleared because it is not a different run of the same journey as the new Run A. Choose Run B again.',
      );
      setSelection(next, null);
    } else {
      setCleared(null);
      setSelection(next, b);
    }
  };
  const changeB = (next: string | null) => {
    setCleared(null);
    setSelection(a, next);
  };
  const swap = () => {
    setCleared(null);
    setSelection(b, a);
  };

  // Problems with the link itself, before anything is loaded.
  const linkProblems: string[] = [];
  for (const name of invalid) {
    linkProblems.push(
      `The link's Run ${name.toUpperCase()} value is not a valid run id. Choose the run below.`,
    );
  }
  if (a !== null && b !== null && a === b) {
    linkProblems.push('Run A and Run B are the same run. Choose two different runs.');
  }

  let body;
  let exportPair: ExportPair | null = null;
  if (!requested) {
    body = (
      <p className="rounded-card border border-border bg-surface p-4 text-sm text-muted">
        Choose Run A and Run B to compare them. Both must be finished runs of the same
        saved journey.
      </p>
    );
  } else if (pair.state === 'loading' || pair.state === 'idle') {
    body = <Loading what="the two runs" />;
  } else {
    const { a: sa, b: sb } = pair.result;
    const missing = (label: string, id: string, side: typeof sa) =>
      side.ok
        ? null
        : side.error instanceof ApiError && side.error.status === 404
          ? `Run ${label} (${id}) was not found. It may not exist on this computer, or the link may be wrong.`
          : `Run ${label} (${id}) could not be loaded: ${side.error instanceof ApiError ? side.error.message : 'something unexpected went wrong.'}`;
    const problems = [missing('A', a, sa), missing('B', b, sb)].filter(
      (x): x is string => x !== null,
    );
    if (problems.length > 0) {
      body = (
        <div className="space-y-3">
          <Notice tone="error" title="These runs cannot be compared">
            {problems.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Notice>
          <button type="button" onClick={pair.retry} className={buttonSecondary}>
            Try again
          </button>
        </div>
      );
    } else if (sa.ok && sb.ok) {
      const problem = pairProblem(sa.run, sb.run);
      if (!problem) exportPair = { a: sa.run.id, b: sb.run.id };
      body = problem ? (
        <Notice tone="error" title="These runs cannot be compared">
          <p>{problem.message}</p>
        </Notice>
      ) : (
        // Keyed by the pair, so nothing from an earlier pair survives a change of selection.
        <RunComparisonView
          key={`${sa.run.id}|${sb.run.id}`}
          runA={sa.run}
          runB={sb.run}
        />
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <a
          href="#/runs"
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
        >
          ← All runs
        </a>
      </div>

      <p className="text-sm text-muted">
        Compare two saved runs of the same journey, side by side. This page only reads
        saved results: opening it never runs a journey, approves a baseline or captures a
        screenshot. Run A and Run B are just the two you choose; neither is a baseline.
      </p>

      {!canCompareSomething ? (
        <EmptyState
          title="You need two finished runs of the same journey"
          icon="runs"
          action={{ label: 'Choose a journey to run', href: '#/journeys' }}
        >
          <p>
            Runs that are still in progress cannot be compared, and a journey imported
            from a file is a new journey with its own runs.
          </p>
        </EmptyState>
      ) : (
        <section aria-labelledby="choose-heading" className="space-y-3">
          <h2 id="choose-heading" className="text-base font-semibold">
            Choose two runs
          </h2>
          <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
            <RunSelect
              id="run-a"
              label="Run A"
              value={a}
              runs={optionsA}
              onChange={changeA}
            />
            <button
              type="button"
              onClick={swap}
              disabled={a === null || b === null}
              className={buttonSecondary}
            >
              Swap runs
            </button>
            <RunSelect
              id="run-b"
              label="Run B"
              value={b}
              runs={optionsB}
              onChange={changeB}
            />
          </div>
          {cleared ? (
            <p role="status" className="text-sm font-medium text-sev-moderate">
              {cleared}
            </p>
          ) : null}
        </section>
      )}

      {linkProblems.length > 0 ? (
        <Notice tone="error" title="This link cannot be used as it is">
          {linkProblems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      ) : null}

      {canCompareSomething ? body : null}

      {canCompareSomething ? <ExportComparison pair={exportPair} /> : null}
    </div>
  );
}

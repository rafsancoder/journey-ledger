import type { RunSummary } from '../../../shared/types.ts';
import { listRuns } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, formatDuration } from '../../data/format';
import { ScanBadge } from '../accessibility/labels';
import { buttonSecondary } from '../../components/styles';
import { compareHref } from '../../app/routes';
import { evidenceNote } from './Evidence';

const hasRunning = (runs: RunSummary[]) => runs.some((r) => r.status === 'running');

export function RunSummaryCard({ run }: { run: RunSummary }) {
  return (
    <li className="rounded-card border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">
            <a
              href={`#/runs/${run.id}`}
              className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] text-ink underline decoration-border-strong underline-offset-2 hover:decoration-accent"
            >
              {run.journeyName}
              <span className="sr-only">, started {formatDateTime(run.startedAt)}</span>
            </a>
          </h2>
          <p className="mt-1 text-sm text-muted">
            {run.projectName} · {run.viewport === 'mobile' ? 'Mobile' : 'Desktop'}{' '}
            viewport
          </p>
        </div>
        <StatusBadge status={run.status} />
      </div>
      <p className="mt-2 text-sm">
        {run.passedSteps} of {run.stepCount} steps passed
        {run.failedStep ? (
          <span className="text-fail"> · failed at step {run.failedStep}</span>
        ) : null}
      </p>
      {run.error ? <p className="mt-1 text-sm text-muted">{run.error.message}</p> : null}
      {evidenceNote(run.evidence, run.status === 'running') ? (
        <p className="mt-1 text-sm font-medium text-sev-moderate">
          {evidenceNote(run.evidence, run.status === 'running')}
        </p>
      ) : null}
      {run.accessibility ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          Accessibility: <ScanBadge status={run.accessibility.status} />
        </p>
      ) : null}
      <p className="mt-2 text-xs text-muted">
        <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
        {run.durationMs === undefined
          ? ' · in progress'
          : ` · ${formatDuration(run.durationMs)}`}
      </p>
    </li>
  );
}

const loadRuns = () => listRuns();

export function RunsPage() {
  const state = usePolledLoad('runs', loadRuns, hasRunning);

  if (state.status === 'loading') return <Loading what="test runs" />;
  if (state.status === 'error') {
    return <LoadFailure what="test runs" error={state.error} onRetry={state.retry} />;
  }

  const runs = state.data;
  if (runs.length === 0) {
    return (
      <EmptyState
        title="No runs yet"
        icon="runs"
        action={{ label: 'Choose a journey to run', href: '#/journeys' }}
      >
        <p>
          Open Test Journeys and press Run journey. Each run is saved on this computer
          with the result of every step.
        </p>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {runs.length} {runs.length === 1 ? 'run' : 'runs'}, newest first. Saved on this
          computer.
        </p>
        <a href={compareHref()} className={buttonSecondary}>
          Compare runs
        </a>
      </div>
      <ul className="space-y-3">
        {runs.map((run) => (
          <RunSummaryCard key={run.id} run={run} />
        ))}
      </ul>
    </div>
  );
}

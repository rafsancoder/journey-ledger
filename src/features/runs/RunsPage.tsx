import { useState } from 'react';
import type { RunSummary } from '../../../shared/types.ts';
import { listRuns } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { compareHref } from '../../app/routes';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { PageToolbar } from '../../components/PageToolbar';
import { buttonSecondary, controlClass } from '../../components/styles';
import { RunList } from './RunList';

const hasRunning = (runs: RunSummary[]) => runs.some((r) => r.status === 'running');

const loadRuns = () => listRuns();

const OUTCOMES: { value: string; label: string }[] = [
  { value: '', label: 'Any journey result' },
  { value: 'passed', label: 'Passed' },
  { value: 'failed', label: 'Failed' },
  { value: 'error', label: 'Error' },
  { value: 'interrupted', label: 'Interrupted' },
  { value: 'running', label: 'Running' },
];

/** Whether a run matches the typed text: journey, project, or any part of its id. */
export function runMatches(run: RunSummary, text: string): boolean {
  const needle = text.trim().toLowerCase();
  if (!needle) return true;
  return [run.journeyName, run.projectName, run.id].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

export function RunsPage() {
  const state = usePolledLoad('runs', loadRuns, hasRunning);
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState('');

  if (state.status === 'loading') return <Loading what="runs" />;
  if (state.status === 'error') {
    return <LoadFailure what="runs" error={state.error} onRetry={state.retry} />;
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
          Open Journeys and press Run journey. Each run is saved on this computer with the
          result of every step.
        </p>
      </EmptyState>
    );
  }

  const shown = runs.filter(
    (run) => runMatches(run, query) && (outcome === '' || run.status === outcome),
  );
  const filtering = query.trim() !== '' || outcome !== '';

  return (
    <div className="space-y-5">
      <PageToolbar
        summary={
          filtering
            ? `${shown.length} of ${runs.length} runs, newest first`
            : `${runs.length} ${runs.length === 1 ? 'run' : 'runs'}, newest first`
        }
      >
        <a href={compareHref()} className={buttonSecondary}>
          Compare runs
        </a>
      </PageToolbar>

      {runs.length > 1 ? (
        <form
          role="search"
          aria-label="Filter runs"
          onSubmit={(event) => event.preventDefault()}
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]"
        >
          <label className="block text-sm font-medium">
            <span className="sr-only">Search runs</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by journey, project or run id"
              className={controlClass}
            />
          </label>
          <label className="block text-sm font-medium">
            <span className="sr-only">Journey result</span>
            <select
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              className={controlClass}
            >
              {OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </form>
      ) : null}

      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
          No runs match this filter.{' '}
          <button
            type="button"
            className="font-medium text-accent underline"
            onClick={() => {
              setQuery('');
              setOutcome('');
            }}
          >
            Clear filters
          </button>
        </p>
      ) : (
        <div className="overflow-hidden rounded-card border border-border bg-surface">
          <RunList runs={shown} />
        </div>
      )}
    </div>
  );
}

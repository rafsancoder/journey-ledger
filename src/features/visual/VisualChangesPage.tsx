import { getVisualOverview } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Panel } from '../../components/Panel';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../data/format';
import {
  coverageLine,
  formatPercent,
  functionalPhrase,
  VisualBadge,
  visualPhrase,
} from './labels';

/**
 * Visual Changes: which runs have visual results, recent comparisons, and baseline history.
 * Each run keeps its functional status next to its visual state; they are different questions.
 */
export function VisualChangesPage() {
  const state = useLoad(getVisualOverview);
  if (state.status === 'loading') return <Loading what="visual changes" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="visual changes" error={state.error} onRetry={state.retry} />
    );
  }
  const { runs, comparisons, baselines } = state.data;

  if (runs.length === 0 && baselines.length === 0) {
    return (
      <EmptyState
        title="No visual results yet"
        icon="visual"
        action={{ label: 'Open Test Runs', href: '#/runs' }}
      >
        <p>
          Run a journey, open the run, and approve a screenshot as a baseline. Later runs
          of the same journey can then be compared with it.
        </p>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <Panel
        title="Runs with screenshots"
        description="Most recent first. The functional result and the visual result are separate."
      >
        <ul className="divide-y divide-border">
          {runs.map((r) => (
            <li key={r.runId} className="space-y-1 px-4 py-3 text-sm sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={`#/runs/${r.runId}`}
                  className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                >
                  {r.journeyName}
                </a>
                <span className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={r.runStatus as never} />
                  <VisualBadge state={r.summary.overall} />
                </span>
              </div>
              <p className="text-muted">
                {r.projectName} · {r.viewport} ·{' '}
                <time dateTime={r.startedAt}>{formatDateTime(r.startedAt)}</time>
              </p>
              <p>
                {functionalPhrase(r.runStatus)} · {visualPhrase(r.summary)}
              </p>
              <p className="text-xs text-muted">{coverageLine(r.summary)}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="Recent comparisons"
        description="Each comparison is saved and never rewritten."
      >
        {comparisons.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">
            No comparisons yet. Approve a baseline, run the journey again, and compare.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {comparisons.map(({ comparison: c, journeyName, projectName, viewport }) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5"
              >
                <span className="min-w-0">
                  <a
                    href={`#/visual-changes/${c.id}`}
                    className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                  >
                    {journeyName}, step {c.candidate.stepPosition}
                  </a>
                  <span className="block text-muted">
                    {projectName} · {viewport} · against baseline v{c.baseline.version} ·{' '}
                    <time dateTime={c.createdAt}>{formatDateTime(c.createdAt)}</time>
                    {c.differingPixels !== undefined
                      ? ` · ${c.differingPixels} px (${formatPercent(c.differencePercent ?? 0)})`
                      : ''}
                  </span>
                </span>
                <VisualBadge state={c.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Baselines"
        description="Every approved version is kept. Only the newest approval for a step is active."
      >
        {baselines.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">
            No baselines approved yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {baselines.map(({ baseline: b, isActive }) => (
              <li key={b.id} className="px-4 py-3 text-sm sm:px-5">
                <p className="font-medium">
                  {b.labels.journeyName}, step {b.labels.stepPosition} · v{b.version}
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${isActive ? 'bg-pass-soft text-pass' : 'bg-idle-soft text-idle'}`}
                  >
                    {isActive ? 'Active' : 'Replaced'}
                  </span>
                </p>
                <p className="text-muted">
                  {b.labels.projectName} · {b.scope.viewport} · approved{' '}
                  <time dateTime={b.approvedAt}>{formatDateTime(b.approvedAt)}</time>
                  {b.note ? ` · “${b.note}”` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

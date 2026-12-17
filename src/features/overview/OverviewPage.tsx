import { loadWorkspaceWithRuns } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { Hero3D } from '../../components/Hero3D';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { Panel } from '../../components/Panel';
import { StatusBadge } from '../../components/StatusBadge';
import { SummaryCard } from '../../components/SummaryCard';
import { formatDateTime } from '../../data/format';
import { SCAN_STATUS_LABELS } from '../../../shared/accessibility.ts';
import { VisualBadge } from '../visual/labels';

function NotAvailable({ children }: { children: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">{children}</p>;
}

export function OverviewPage() {
  const state = useLoad(loadWorkspaceWithRuns);

  if (state.status === 'loading') return <Loading what="your workspace" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="your workspace" error={state.error} onRetry={state.retry} />
    );
  }

  const { projects, journeys, runs, visual } = state.data;
  const recentComparisons = visual.comparisons.slice(0, 5);
  // Scan figures come from saved run summaries only. A scan that did not complete has no
  // findings count, so it is never counted as "zero findings".
  const scannedRuns = runs.filter((r) => r.accessibility !== undefined);
  const latestCompleted = scannedRuns.find(
    (r) => r.accessibility?.status === 'completed' && r.accessibility.counts,
  );
  const latestCounts = latestCompleted?.accessibility?.counts;
  const count = (status: string) => runs.filter((r) => r.status === status).length;
  const runCaption =
    runs.length === 0
      ? 'No runs yet'
      : [
          ['passed', count('passed')],
          ['failed', count('failed')],
          ['error', count('error')],
          ['interrupted', count('interrupted')],
          ['running', count('running')],
        ]
          .filter(([, n]) => Number(n) > 0)
          .map(([label, n]) => `${n} ${label}`)
          .join(' · ');

  if (projects.length === 0) {
    return (
      <EmptyState
        title="Welcome to JourneyLedger"
        icon="overview"
        action={{ label: 'Create your first project', href: '#/projects/new' }}
      >
        <p>
          Start by adding a project (a web app running on your own computer), then
          describe the journeys a user takes through it.
        </p>
        <p>Everything you create is saved on this computer only.</p>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <Hero3D />
      <Notice tone="info" title="What works today">
        <p>
          You can create projects and journeys, run them in Chromium against approved
          local targets, and see each run's saved step results and screenshots, approve
          baselines and compare later runs with them, run an optional accessibility scan
          of a journey's final page, and export a run as an evidence report.
        </p>
      </Notice>

      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="sr-only">
          Summary
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Projects"
            value={projects.length}
            caption="saved on this computer"
            icon="projects"
          />
          <SummaryCard
            label="Test journeys"
            value={journeys.length}
            caption="saved on this computer"
            icon="journeys"
          />
          <SummaryCard
            label="Journey runs"
            value={runs.length === 0 ? null : runs.length}
            caption={runCaption}
            icon="runs"
          />
          <SummaryCard
            label="Accessibility findings"
            value={latestCounts ? latestCounts.violationRules : null}
            caption={
              latestCounts
                ? `rules with violations in the latest completed scan (${scannedRuns.length} scanned ${scannedRuns.length === 1 ? 'run' : 'runs'})`
                : scannedRuns.length === 0
                  ? 'No scans run yet'
                  : `${scannedRuns.length} scanned ${scannedRuns.length === 1 ? 'run' : 'runs'}, none completed`
            }
            icon="accessibility"
          />
        </dl>
      </section>

      <Panel title="Recent test runs">
        {runs.length === 0 ? (
          <NotAvailable>
            No runs yet. Open Test Journeys and press Run journey.
          </NotAvailable>
        ) : (
          <ul className="divide-y divide-border">
            {runs.slice(0, 5).map((run) => (
              <li
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5"
              >
                <a
                  href={`#/runs/${run.id}`}
                  className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                >
                  {run.journeyName}
                </a>
                <span className="flex items-center gap-3 text-muted">
                  <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
                  <StatusBadge status={run.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Visual changes">
          {recentComparisons.length === 0 ? (
            <NotAvailable>
              {visual.baselines.length === 0
                ? 'No baselines approved yet. Open a passed run, review a screenshot, and approve it as a baseline.'
                : 'No comparisons yet. Run a journey again and compare it with its baselines.'}
            </NotAvailable>
          ) : (
            <ul className="divide-y divide-border">
              {recentComparisons.map(({ comparison: c, journeyName }) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5"
                >
                  <a
                    href={`#/visual-changes/${c.id}`}
                    className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                  >
                    {journeyName}, step {c.candidate.stepPosition}
                  </a>
                  <VisualBadge state={c.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Accessibility overview">
          {scannedRuns.length === 0 ? (
            <NotAvailable>
              No accessibility scans have been run. Tick “Include accessibility scan” when
              you run a journey.
            </NotAvailable>
          ) : (
            <ul className="divide-y divide-border">
              {scannedRuns.slice(0, 5).map((run) => (
                <li
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5"
                >
                  <a
                    href={`#/accessibility/${run.id}`}
                    className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                  >
                    {run.journeyName}
                  </a>
                  <span className="text-muted">
                    {run.accessibility
                      ? SCAN_STATUS_LABELS[run.accessibility.status]
                      : ''}
                    {run.accessibility?.counts
                      ? `: ${run.accessibility.counts.violationRules} rules with violations`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

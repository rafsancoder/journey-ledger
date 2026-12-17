import { loadWorkspaceWithRuns } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';
import { RunList } from '../runs/RunList';
import { attentionItems, plural } from './overviewModel';
import { SummaryCard } from '../../components/SummaryCard';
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

  const attention = attentionItems(runs);
  const reviewRun = visual.runs[0];
  const firstProject = projects[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm text-muted shadow-card">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-pass" />
          <span>
            <span className="font-medium text-ink">Local workspace</span> · saved on this
            computer · runs approved local targets only
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <a href="#/journeys/new" className={buttonPrimary}>
            <Icon name="journeys" className="size-4" />
            New journey
          </a>
          <a href="#/welcome" className={buttonSecondary}>
            Watch the demo
          </a>
        </div>
      </div>

      <details className="group rounded-card border border-border bg-surface px-4 py-3 text-sm shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">
          <span>
            <span className="text-ink">Start with a journey.</span>{' '}
            <span className="font-normal text-muted">
              Pick a project, add steps, press Run journey, then review the evidence.
            </span>
          </span>
          <span className="shrink-0 text-accent underline group-open:hidden">
            What can it do?
          </span>
          <span className="hidden shrink-0 text-accent underline group-open:inline">
            Hide
          </span>
        </summary>
        <div className="mt-3 space-y-2 border-t border-border pt-3 text-muted">
          <p>
            You can create projects and journeys, run them in Chromium against approved
            local targets, and see each run's saved step results and screenshots, approve
            baselines and compare later runs with them, run an optional accessibility scan
            of a journey's final page, compare two saved runs, and export a run or a
            comparison as an evidence report.
          </p>
          <p>
            Limits: Chromium only, three step types (navigate, click, assert text), one
            run at a time, and screenshots show the visible viewport only. Targets are
            limited to your own computer; this is not a tool for testing public websites.
          </p>
        </div>
      </details>

      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="sr-only">
          Summary
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <SummaryCard
            label="Projects"
            value={projects.length}
            caption={
              projects
                .slice(0, 2)
                .map((p) => p.name)
                .join(', ') +
              (projects.length > 2 ? ` and ${projects.length - 2} more` : '')
            }
            icon="projects"
          />
          <SummaryCard
            label="Journeys"
            value={journeys.length}
            caption={`across ${plural(new Set(journeys.map((j) => j.projectId)).size, 'project')}`}
            icon="journeys"
          />
          <SummaryCard
            label="Runs"
            value={runs.length === 0 ? null : runs.length}
            caption={runCaption}
            icon="runs"
          />
          <SummaryCard
            label="Latest accessibility scan"
            value={latestCounts ? latestCounts.violationRules : null}
            unit={
              latestCounts
                ? latestCounts.violationRules === 1
                  ? 'rule with violations'
                  : 'rules with violations'
                : undefined
            }
            caption={
              latestCompleted && latestCounts
                ? `${latestCompleted.journeyName}, ${formatDateTime(latestCompleted.startedAt)}`
                : scannedRuns.length === 0
                  ? 'No scans run yet'
                  : `${plural(scannedRuns.length, 'scanned run')}, none completed`
            }
            icon="accessibility"
          />
        </dl>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Recent runs">
          {runs.length === 0 ? (
            <NotAvailable>No runs yet. Open Journeys and press Run journey.</NotAvailable>
          ) : (
            <>
              <RunList runs={runs.slice(0, 6)} />
              <div className="border-t border-border px-4 py-3 text-sm sm:px-5">
                <a
                  href="#/runs"
                  className="inline-flex min-h-11 items-center font-medium text-accent underline"
                >
                  All {plural(runs.length, 'run')}
                </a>
              </div>
            </>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Needs attention">
            {attention.length === 0 ? (
              <NotAvailable>
                {runs.length === 0
                  ? 'Nothing to review yet.'
                  : 'No failed runs, missing screenshots or scan problems in your saved runs.'}
              </NotAvailable>
            ) : (
              <ul className="divide-y divide-border">
                {attention.map((item) => (
                  <li key={item.key} className="space-y-1.5 px-4 py-3 text-sm sm:px-5">
                    <p>{item.text}</p>
                    <a
                      href={item.href}
                      className="inline-flex min-h-11 items-center font-medium text-accent underline"
                    >
                      {item.action}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Visual changes">
            {recentComparisons.length === 0 ? (
              <div className="space-y-3 px-4 py-4 text-sm sm:px-5">
                <p className="font-medium">
                  {visual.baselines.length === 0
                    ? 'No approved baseline yet.'
                    : 'No comparisons yet.'}
                </p>
                <p className="text-muted">
                  {visual.baselines.length === 0
                    ? 'A baseline is a screenshot you approve as the reference. Later runs of the same journey are compared with it. Nothing is approved until you do it.'
                    : 'Run a journey again and compare it with its baselines.'}
                </p>
                <a
                  href={
                    reviewRun
                      ? `#/runs/${reviewRun.runId}`
                      : firstProject
                        ? '#/visual-changes'
                        : '#/runs'
                  }
                  className={buttonSecondary}
                >
                  Review screenshots
                </a>
              </div>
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
        </div>
      </div>
    </div>
  );
}

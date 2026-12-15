import { loadWorkspaceWithRuns } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { StatusBadge } from '../../components/StatusBadge';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';
import { RunJourneyButton } from '../runs/RunJourneyButton';
import { runDisabledReason } from '../runs/runTarget';
import { STEP_TYPE_LABELS } from './stepDraft';

export function JourneysPage() {
  const state = useLoad(loadWorkspaceWithRuns);

  if (state.status === 'loading') return <Loading what="journeys" />;
  if (state.status === 'error') {
    return <LoadFailure what="journeys" error={state.error} onRetry={state.retry} />;
  }

  const { projects, journeys, runs, runner } = state.data;
  if (projects.length === 0) {
    return (
      <EmptyState
        title="Create a project first"
        icon="journeys"
        action={{ label: 'Create a project', href: '#/projects/new' }}
      >
        <p>
          Every journey belongs to a project, so you need at least one before adding
          journeys.
        </p>
      </EmptyState>
    );
  }
  if (journeys.length === 0) {
    return (
      <EmptyState
        title="No journeys yet"
        icon="journeys"
        action={{ label: 'Create your first journey', href: '#/journeys/new' }}
      >
        <p>
          A journey is an ordered list of steps a user takes: open a page, click
          something, check some text.
        </p>
      </EmptyState>
    );
  }

  const projectById = new Map(projects.map((project) => [project.id, project]));
  // Runs arrive newest first, so the first match per journey is its latest run.
  const latestRun = new Map<string, (typeof runs)[number]>();
  for (const run of runs)
    if (!latestRun.has(run.journeyId)) latestRun.set(run.journeyId, run);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {journeys.length} {journeys.length === 1 ? 'journey' : 'journeys'}, saved on
          this computer. Press Run journey to execute one in Chromium.
        </p>
        <a href="#/journeys/new" className={buttonPrimary}>
          New journey
        </a>
      </div>

      <ul className="space-y-3">
        {journeys.map((journey) => {
          const last = latestRun.get(journey.id);
          return (
            <li
              key={journey.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="min-w-0">
                <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
                  {journey.name}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {projectById.get(journey.projectId)?.name ?? 'Unknown project'} ·{' '}
                  {journey.viewport === 'mobile' ? 'Mobile' : 'Desktop'} viewport
                </p>
                {journey.description ? (
                  <p className="mt-2 text-sm whitespace-pre-line text-muted">
                    {journey.description}
                  </p>
                ) : null}
                <p className="mt-2 text-sm">
                  {journey.steps.length} {journey.steps.length === 1 ? 'step' : 'steps'}:{' '}
                  <span className="text-muted">
                    {journey.steps.map((step) => STEP_TYPE_LABELS[step.type]).join(' → ')}
                  </span>
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <StatusBadge status={last ? last.status : 'not-run'} />
                  <span>
                    {last ? (
                      <>
                        <a
                          href={`#/runs/${last.id}`}
                          className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                        >
                          Latest run
                        </a>{' '}
                        ·{' '}
                      </>
                    ) : (
                      'No runs yet · '
                    )}
                    Updated{' '}
                    <time dateTime={journey.updatedAt}>
                      {formatDateTime(journey.updatedAt)}
                    </time>
                  </span>
                </p>
              </div>
              <div className="flex flex-col items-start gap-3 sm:items-end">
                <RunJourneyButton
                  journeyId={journey.id}
                  journeyName={journey.name}
                  disabledReason={runDisabledReason(
                    projectById.get(journey.projectId),
                    runner,
                  )}
                />
                <a
                  href={`#/journeys/${journey.id}`}
                  aria-label={`Edit journey ${journey.name}`}
                  className={buttonSecondary}
                >
                  Edit
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

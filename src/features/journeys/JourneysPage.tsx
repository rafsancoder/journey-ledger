import { useState } from 'react';
import { loadWorkspaceWithRuns } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { useHash } from '../../app/useHash';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { PageToolbar } from '../../components/PageToolbar';
import { StatusBadge } from '../../components/StatusBadge';
import { Timestamp } from '../../components/Timestamp';
import { buttonPrimary, buttonSecondary, controlClass } from '../../components/styles';
import { RunJourneyButton } from '../runs/RunJourneyButton';
import { blockedTarget, runDisabledReason } from '../runs/runTarget';
import { STEP_TYPE_LABELS } from './stepDraft';

function projectFromHash(hash: string): string {
  const at = hash.indexOf('?');
  return at < 0 ? '' : (new URLSearchParams(hash.slice(at + 1)).get('project') ?? '');
}

export function JourneysPage() {
  const state = useLoad(loadWorkspaceWithRuns);
  const hash = useHash();
  const [query, setQuery] = useState('');
  const projectFilter = projectFromHash(hash);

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

  const needle = query.trim().toLowerCase();
  const shown = journeys.filter((journey) => {
    if (projectFilter && journey.projectId !== projectFilter) return false;
    if (!needle) return true;
    const project = projectById.get(journey.projectId)?.name ?? '';
    return [journey.name, journey.description ?? '', project].some((text) =>
      text.toLowerCase().includes(needle),
    );
  });
  const filtering = projectFilter !== '' || needle !== '';

  return (
    <div className="space-y-5">
      <PageToolbar
        summary={
          filtering
            ? `${shown.length} of ${journeys.length} journeys`
            : `${journeys.length} ${journeys.length === 1 ? 'journey' : 'journeys'}`
        }
      >
        <a href="#/journeys/new" className={buttonPrimary}>
          New journey
        </a>
      </PageToolbar>

      {journeys.length > 1 || projects.length > 1 ? (
        <form
          role="search"
          aria-label="Filter journeys"
          onSubmit={(event) => event.preventDefault()}
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]"
        >
          <label className="block text-sm font-medium">
            <span className="sr-only">Search journeys</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, description or project"
              className={controlClass}
            />
          </label>
          {projects.length > 1 ? (
            <label className="block text-sm font-medium">
              <span className="sr-only">Project</span>
              <select
                value={projectFilter}
                onChange={(event) => {
                  window.location.hash = event.target.value
                    ? `#/journeys?project=${event.target.value}`
                    : '#/journeys';
                }}
                className={controlClass}
              >
                <option value="">All projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </form>
      ) : null}

      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
          No journeys match this filter.{' '}
          <button
            type="button"
            className="font-medium text-accent underline"
            onClick={() => {
              setQuery('');
              window.location.hash = '#/journeys';
            }}
          >
            Clear filters
          </button>
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((journey) => {
            const last = latestRun.get(journey.id);
            const project = projectById.get(journey.projectId);
            return (
              <li
                key={journey.id}
                className="rounded-card border border-border bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                  <div className="min-w-0 flex-1 basis-80">
                    <h2 className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">
                      {journey.name}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                      <span>{project?.name ?? 'Unknown project'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="rounded-full bg-idle-soft px-2 py-0.5 text-xs font-medium text-idle">
                        {journey.viewport === 'mobile' ? 'Mobile' : 'Desktop'} viewport
                      </span>
                    </p>
                    {journey.description ? (
                      <p
                        className="mt-2 line-clamp-2 text-sm text-muted"
                        title={journey.description}
                      >
                        {journey.description}
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm">
                      <span className="font-medium">
                        {journey.steps.length}{' '}
                        {journey.steps.length === 1 ? 'step' : 'steps'}:
                      </span>{' '}
                      <span className="text-muted">
                        {journey.steps
                          .map((step) => STEP_TYPE_LABELS[step.type])
                          .join(' → ')}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0 text-sm sm:text-right">
                    <p className="text-xs font-medium text-muted">Last run</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 sm:justify-end">
                      <StatusBadge status={last ? last.status : 'not-run'} />
                      {last ? (
                        <Timestamp iso={last.startedAt} className="text-xs text-muted" />
                      ) : (
                        <span className="text-xs text-muted">No runs yet</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`#/journeys/${journey.id}`}
                      aria-label={`Edit journey ${journey.name}`}
                      className={buttonSecondary}
                    >
                      Edit
                    </a>
                    {last ? (
                      <a
                        href={`#/runs/${last.id}`}
                        aria-label={`Details of the latest run of ${journey.name}`}
                        className={buttonSecondary}
                      >
                        Latest run
                      </a>
                    ) : null}
                  </div>
                  <RunJourneyButton
                    journeyId={journey.id}
                    journeyName={journey.name}
                    disabledReason={runDisabledReason(project, runner)}
                    blocked={blockedTarget(project, runner)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import { loadWorkspace } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';

export function ProjectsPage() {
  const state = useLoad(loadWorkspace);

  if (state.status === 'loading') return <Loading what="projects" />;
  if (state.status === 'error') {
    return <LoadFailure what="projects" error={state.error} onRetry={state.retry} />;
  }

  const { projects, journeys } = state.data;
  if (projects.length === 0) {
    return (
      <EmptyState
        title="No projects yet"
        icon="projects"
        action={{ label: 'Create your first project', href: '#/projects/new' }}
      >
        <p>
          A project is one local web app you want to test, for example your site running
          at http://localhost:3000.
        </p>
        <p>Projects are saved on this computer only.</p>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {projects.length} {projects.length === 1 ? 'project' : 'projects'}, saved on
          this computer.
        </p>
        <a href="#/projects/new" className={buttonPrimary}>
          New project
        </a>
      </div>

      <ul className="space-y-3">
        {projects.map((project) => {
          const count = journeys.filter(
            (journey) => journey.projectId === project.id,
          ).length;
          return (
            <li
              key={project.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="min-w-0">
                <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
                  {project.name}
                </h2>
                <p className="mt-1">
                  <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs break-all">
                    {project.baseUrl}
                  </code>
                </p>
                {project.description ? (
                  <p className="mt-2 text-sm whitespace-pre-line text-muted">
                    {project.description}
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-muted">
                  {count} {count === 1 ? 'journey' : 'journeys'} · Updated{' '}
                  <time dateTime={project.updatedAt}>
                    {formatDateTime(project.updatedAt)}
                  </time>
                </p>
              </div>
              <a
                href={`#/projects/${project.id}`}
                aria-label={`Edit project ${project.name}`}
                className={buttonSecondary}
              >
                Edit
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

import { loadWorkspace } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { CopyButton } from '../../components/CopyButton';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { PageToolbar } from '../../components/PageToolbar';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { Timestamp } from '../../components/Timestamp';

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
    <div className="space-y-5">
      <PageToolbar
        summary={`${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`}
      >
        <a href="#/projects/new" className={buttonPrimary}>
          New project
        </a>
      </PageToolbar>

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => {
          const count = journeys.filter(
            (journey) => journey.projectId === project.id,
          ).length;
          return (
            <li
              key={project.id}
              className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-5"
            >
              <h2 className="text-lg leading-snug font-semibold [overflow-wrap:anywhere]">
                {project.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 rounded-control bg-canvas px-2 py-1 font-mono text-xs break-all">
                  {project.baseUrl}
                </code>
                <CopyButton
                  value={project.baseUrl}
                  label={`Copy the address of ${project.name}`}
                />
              </div>
              {project.description ? (
                <p
                  className="mt-3 line-clamp-3 text-sm whitespace-pre-line text-muted"
                  title={project.description}
                >
                  {project.description}
                </p>
              ) : null}
              <p className="mt-auto pt-4 text-sm text-muted">
                <span className="font-medium text-ink">
                  {count} {count === 1 ? 'journey' : 'journeys'}
                </span>{' '}
                · Updated <Timestamp iso={project.updatedAt} />
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {count > 0 ? (
                  <a
                    href={`#/journeys?project=${project.id}`}
                    aria-label={`View journeys of ${project.name}`}
                    className={buttonPrimary}
                  >
                    View journeys
                  </a>
                ) : (
                  <a
                    href="#/journeys/new"
                    aria-label={`Add a journey to ${project.name}`}
                    className={buttonPrimary}
                  >
                    Add a journey
                  </a>
                )}
                <a
                  href={`#/projects/${project.id}`}
                  aria-label={`Edit project ${project.name}`}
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

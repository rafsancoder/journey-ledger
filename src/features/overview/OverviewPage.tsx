import { loadWorkspace } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { Panel } from '../../components/Panel';
import { SummaryCard } from '../../components/SummaryCard';

function NotAvailable({ children }: { children: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">{children}</p>;
}

export function OverviewPage() {
  const state = useLoad(loadWorkspace);

  if (state.status === 'loading') return <Loading what="your workspace" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="your workspace" error={state.error} onRetry={state.retry} />
    );
  }

  const { projects, journeys } = state.data;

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
      <Notice tone="info" title="What works today">
        <p>
          You can create and edit projects and journeys; they are saved locally. Running
          journeys, screenshots and accessibility scans are not available yet.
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
            value={null}
            caption="No runs yet"
            icon="runs"
          />
          <SummaryCard
            label="Accessibility findings"
            value={null}
            caption="No scans run yet"
            icon="accessibility"
          />
        </dl>
      </section>

      <Panel title="Recent test runs">
        <NotAvailable>No runs yet. Running journeys is planned for Day 4.</NotAvailable>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Visual changes">
          <NotAvailable>
            No comparisons are available yet. Screenshots and baselines are planned for
            Days 5 and 6.
          </NotAvailable>
        </Panel>
        <Panel title="Accessibility overview">
          <NotAvailable>
            No accessibility scans have been run. Scanning is planned for Day 7.
          </NotAvailable>
        </Panel>
      </div>
    </div>
  );
}

import { AppShell } from './app/AppShell';
import { useHash } from './app/useHash';
import { LandingPage } from './features/landing/LandingPage';
import type { AppLocation } from './app/routes';
import { AccessibilityPage } from './features/accessibility/AccessibilityPage';
import { FindingsPage } from './features/accessibility/FindingsPage';
import { JourneyCreatePage, JourneyEditPage } from './features/journeys/JourneyFormPage';
import { JourneysPage } from './features/journeys/JourneysPage';
import { OverviewPage } from './features/overview/OverviewPage';
import { ProjectCreatePage, ProjectEditPage } from './features/projects/ProjectFormPage';
import { ProjectsPage } from './features/projects/ProjectsPage';
import { ReportDetailPage } from './features/reports/ReportDetailPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { CompareRunsPage } from './features/runs/compare/CompareRunsPage';
import { RunDetailPage } from './features/runs/RunDetailPage';
import { RunsPage } from './features/runs/RunsPage';
import { ComparisonDetailPage } from './features/visual/ComparisonDetailPage';
import { VisualChangesPage } from './features/visual/VisualChangesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

function renderPage(location: AppLocation | undefined) {
  if (!location) return <NotFoundPage />;
  const { route, view } = location;

  switch (route.id) {
    case 'overview':
      return <OverviewPage />;
    case 'projects':
      if (view.kind === 'new') return <ProjectCreatePage />;
      if (view.kind === 'edit') return <ProjectEditPage key={view.id} id={view.id} />;
      return <ProjectsPage />;
    case 'journeys':
      if (view.kind === 'new') return <JourneyCreatePage />;
      if (view.kind === 'edit') return <JourneyEditPage key={view.id} id={view.id} />;
      return <JourneysPage />;
    case 'runs':
      if (view.kind === 'compare')
        return <CompareRunsPage a={view.a} b={view.b} invalid={view.invalid} />;
      if (view.kind === 'detail') return <RunDetailPage key={view.id} id={view.id} />;
      return <RunsPage />;
    case 'visual-changes':
      if (view.kind === 'detail')
        return <ComparisonDetailPage key={view.id} id={view.id} />;
      return <VisualChangesPage />;
    case 'accessibility':
      if (view.kind === 'detail') return <FindingsPage key={view.id} id={view.id} />;
      return <AccessibilityPage />;
    case 'reports':
      if (view.kind === 'detail') return <ReportDetailPage key={view.id} id={view.id} />;
      return <ReportsPage />;
    default:
      return <PlaceholderPage route={route} />;
  }
}

/** The welcome page has its own full-width layout; every other hash is the application. */
export function App() {
  const hash = useHash();
  if (hash === '#/welcome') return <LandingPage />;
  return <AppShell>{renderPage}</AppShell>;
}

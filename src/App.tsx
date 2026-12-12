import { AppShell } from './app/AppShell';
import type { RouteDef } from './app/routes';
import { OverviewPage } from './features/overview/OverviewPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

function renderPage(route: RouteDef | undefined) {
  if (!route) return <NotFoundPage />;
  if (route.id === 'overview') return <OverviewPage />;
  return <PlaceholderPage route={route} />;
}

export function App() {
  return <AppShell>{renderPage}</AppShell>;
}

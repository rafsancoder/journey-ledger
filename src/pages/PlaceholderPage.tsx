import type { RouteDef } from '../app/routes';
import { EmptyState } from '../components/EmptyState';

/** Shown for sections that have no Day 2 interface. Honest about what does not exist yet. */
export function PlaceholderPage({ route }: { route: RouteDef }) {
  return (
    <EmptyState
      title={`${route.title}: planned for a later milestone`}
      icon={route.icon}
      action={{ label: 'Back to Overview', href: '#/' }}
    >
      <p>
        This section is not built yet. There is no data and nothing to configure here.
      </p>
      {route.plannedFor ? <p>{route.plannedFor}</p> : null}
    </EmptyState>
  );
}

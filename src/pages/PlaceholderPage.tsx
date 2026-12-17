import type { RouteDef } from '../app/routes';
import { EmptyState } from '../components/EmptyState';

/** Shown for a section that has no interface yet. Honest about what does not exist. */
export function PlaceholderPage({ route }: { route: RouteDef }) {
  return (
    <EmptyState
      title={`${route.title} is not available yet`}
      icon={route.icon}
      action={{ label: 'Back to Overview', href: '#/' }}
    >
      <p>
        There is nothing to configure here yet, and no data is stored for it. This page is
        kept so that older links still work.
      </p>
      {route.plannedFor ? <p>{route.plannedFor}</p> : null}
    </EmptyState>
  );
}

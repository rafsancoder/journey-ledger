import { EmptyState } from '../components/EmptyState';

/** Shown when the URL hash matches no route, e.g. a mistyped address. */
export function NotFoundPage() {
  return (
    <EmptyState
      title="This page does not exist"
      icon="alert"
      action={{ label: 'Go to Overview', href: '#/' }}
    >
      <p>The address does not match any section of JourneyLedger.</p>
    </EmptyState>
  );
}

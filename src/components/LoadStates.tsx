import { ApiError } from '../api/client';
import { buttonSecondary } from './styles';
import { Notice } from './Notice';

/** Shown while a page's data is loading. `role="status"` lets screen readers announce it. */
export function Loading({ what }: { what: string }) {
  return (
    <p
      role="status"
      className="rounded-card border border-border bg-surface px-5 py-10 text-center text-sm text-muted"
    >
      Loading {what}…
    </p>
  );
}

/** Shown when loading failed. Never shows an empty list in place of an error. */
export function LoadFailure({
  what,
  error,
  onRetry,
}: {
  what: string;
  error: Error;
  onRetry: () => void;
}) {
  const detail =
    error instanceof ApiError ? error.message : 'Something unexpected went wrong.';
  return (
    <div className="space-y-4">
      <Notice tone="error" title={`Could not load ${what}`}>
        <p>{detail}</p>
      </Notice>
      <button type="button" onClick={onRetry} className={buttonSecondary}>
        Try again
      </button>
    </div>
  );
}

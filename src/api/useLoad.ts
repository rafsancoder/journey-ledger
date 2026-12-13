import { useEffect, useState } from 'react';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'ready'; data: T; retry: () => void };

type Settled<T> =
  | { load: () => Promise<T>; attempt: number; data: T; error?: undefined }
  | { load: () => Promise<T>; attempt: number; error: Error; data?: undefined };

/**
 * Run an async loader when the component mounts (and again on `retry`).
 *
 * `load` must be a stable function (defined at module level or wrapped in `useCallback`),
 * otherwise it would reload on every render. "Loading" is derived by comparing the settled
 * result with the current request, so no state is set synchronously inside the effect.
 */
export function useLoad<T>(load: () => Promise<T>): LoadState<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setSettled({ load, attempt, data });
      },
      (error: unknown) => {
        if (!cancelled) {
          setSettled({
            load,
            attempt,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  const retry = () => setAttempt((n) => n + 1);

  if (settled === null || settled.load !== load || settled.attempt !== attempt) {
    return { status: 'loading' };
  }
  if (settled.error) return { status: 'error', error: settled.error, retry };
  return { status: 'ready', data: settled.data as T, retry };
}

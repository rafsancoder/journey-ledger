import { useEffect, useState } from 'react';
import type { LoadState } from './useLoad';

/** How often an active run is re-read. Simple polling, no websockets. */
export const POLL_INTERVAL_MS = 1000;

type Settled<T> =
  | { key: string; attempt: number; data: T; error?: undefined }
  | { key: string; attempt: number; error: Error; data?: undefined };

/**
 * Like `useLoad`, but keeps re-loading every second while `isActive(data)` is true, and stops
 * when it turns false, when the component unmounts, or when `key` changes.
 *
 * `load` must be stable for a given `key` (use `useCallback`). A failed poll stops polling and
 * shows the error with a retry, rather than silently showing stale data as if it were current.
 */
export function usePolledLoad<T>(
  key: string,
  load: () => Promise<T>,
  isActive: (data: T) => boolean,
): LoadState<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      try {
        const data = await load();
        if (cancelled) return;
        setSettled({ key, attempt, data });
        if (isActive(data)) timer = setTimeout(() => void tick(), POLL_INTERVAL_MS);
      } catch (error: unknown) {
        if (cancelled) return;
        setSettled({
          key,
          attempt,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    };
    void tick();

    return () => {
      cancelled = true; // a response arriving after unmount is ignored
      clearTimeout(timer);
    };
  }, [key, load, isActive, attempt]);

  const retry = () => setAttempt((n) => n + 1);
  if (settled === null || settled.key !== key || settled.attempt !== attempt) {
    return { status: 'loading' };
  }
  if (settled.error) return { status: 'error', error: settled.error, retry };
  return { status: 'ready', data: settled.data as T, retry };
}

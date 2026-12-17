import { useId, useState } from 'react';
import { ApiError, startRun } from '../../api/client';
import { ContextHelp } from '../../components/ContextHelp';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import type { BlockedTarget } from './runTarget';

/**
 * Starts a run of the SAVED version of a journey and opens its result page, which updates
 * itself while the run is in progress. The button disables itself as soon as it is pressed so
 * an accidental double click cannot start two runs; the service also refuses a second run
 * while one is active, and its message is shown here if that happens.
 *
 * Accessibility scanning is an explicit, per-run choice and is OFF by default. With
 * `scan="choice"` (the default) a labelled checkbox lets the person turn it on for this run.
 * With `scan="always"` the button starts a NEW run with scanning on (used from a run that was
 * not scanned); it never changes the earlier run.
 */
export function RunJourneyButton({
  journeyId,
  journeyName,
  disabledReason,
  scan = 'choice',
  blocked,
}: {
  journeyId: string;
  journeyName: string;
  /** When set, the button is disabled and this explains why (for example an unapproved target). */
  disabledReason?: string | undefined;
  scan?: 'choice' | 'always';
  /** Set when the reason is an unapproved target, so it can be explained in friendlier words. */
  blocked?: BlockedTarget | undefined;
}) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withScan, setWithScan] = useState(false);
  const noteId = useId();
  const scanHintId = useId();
  const scanId = useId();

  const scanning = scan === 'always' || withScan;

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const run = await startRun(journeyId, { accessibility: scanning });
      window.location.hash = `#/runs/${run.id}`; // leaves this page; no state to reset
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : 'The run could not be started.',
      );
      setStarting(false);
    }
  };

  const note = disabledReason ?? error;
  const always = scan === 'always';
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-end">
        {scan === 'choice' ? (
          <label
            htmlFor={scanId}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium"
          >
            <input
              id={scanId}
              type="checkbox"
              checked={withScan}
              onChange={(event) => setWithScan(event.target.checked)}
              disabled={starting || disabledReason !== undefined}
              aria-describedby={scanHintId}
              className="size-5"
            />
            Include accessibility scan
          </label>
        ) : null}
        <button
          type="button"
          onClick={() => void start()}
          disabled={starting || disabledReason !== undefined}
          aria-label={
            always
              ? `Start a new run of ${journeyName} with accessibility scan`
              : `Run journey ${journeyName}`
          }
          aria-describedby={note ? noteId : undefined}
          className={`${always ? buttonSecondary : buttonPrimary} disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {starting
            ? 'Starting…'
            : always
              ? 'New run with accessibility scan'
              : 'Run journey'}
        </button>
      </div>
      {scan === 'choice' ? (
        <div id={scanHintId} className="sm:text-right">
          <ContextHelp summary="About the scan">
            <p>
              Scans the page the last step ends on, once, after the steps pass. Off by
              default.
            </p>
          </ContextHelp>
        </div>
      ) : null}
      {blocked ? (
        <div
          id={noteId}
          className="max-w-md rounded-control border border-sev-moderate/40 bg-sev-moderate-soft px-3 py-2.5 text-left text-sm text-sev-moderate"
        >
          <p className="font-semibold">Target not approved</p>
          <p className="mt-0.5">
            JourneyLedger only runs journeys against addresses the person who starts the
            service has approved. This project points at {blocked.origin}.
          </p>
          <p className="mt-1.5">
            <a
              href={`#/projects/${blocked.projectId}`}
              className="inline-flex min-h-11 items-center font-medium underline"
            >
              Review the project's address
            </a>
          </p>
          <details className="mt-1.5">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium underline">
              Technical details
            </summary>
            <p className="mt-1 text-xs">{disabledReason}</p>
          </details>
        </div>
      ) : note ? (
        <p
          id={noteId}
          role={error ? 'alert' : undefined}
          className={`max-w-sm text-xs ${error ? 'text-fail' : 'text-muted'}`}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

import { useId, useState } from 'react';
import { ApiError, startRun } from '../../api/client';
import { buttonPrimary, buttonSecondary } from '../../components/styles';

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
}: {
  journeyId: string;
  journeyName: string;
  /** When set, the button is disabled and this explains why (for example an unapproved target). */
  disabledReason?: string | undefined;
  scan?: 'choice' | 'always';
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
      {scan === 'choice' ? (
        <div className="flex max-w-xs flex-col gap-1 sm:items-end">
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
          <p id={scanHintId} className="text-xs text-muted sm:text-right">
            Scans the page the last step ends on, once. Off by default.
          </p>
        </div>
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
      {note ? (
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

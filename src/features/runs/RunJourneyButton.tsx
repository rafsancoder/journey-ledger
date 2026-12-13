import { useId, useState } from 'react';
import { ApiError, startRun } from '../../api/client';
import { buttonPrimary } from '../../components/styles';

/**
 * Starts a run of the SAVED version of a journey and opens its result page, which updates
 * itself while the run is in progress. The button disables itself as soon as it is pressed so
 * an accidental double click cannot start two runs; the service also refuses a second run
 * while one is active, and its message is shown here if that happens.
 */
export function RunJourneyButton({
  journeyId,
  journeyName,
  disabledReason,
}: {
  journeyId: string;
  journeyName: string;
  /** When set, the button is disabled and this explains why (for example an unapproved target). */
  disabledReason?: string | undefined;
}) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const run = await startRun(journeyId);
      window.location.hash = `#/runs/${run.id}`; // leaves this page; no state to reset
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : 'The run could not be started.',
      );
      setStarting(false);
    }
  };

  const note = disabledReason ?? error;
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button
        type="button"
        onClick={() => void start()}
        disabled={starting || disabledReason !== undefined}
        aria-label={`Run journey ${journeyName}`}
        aria-describedby={note ? noteId : undefined}
        className={`${buttonPrimary} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {starting ? 'Starting…' : 'Run journey'}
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

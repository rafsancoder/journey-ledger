import { useState } from 'react';
import { ApiError, generateReport } from '../../api/client';
import { buttonPrimary } from '../../components/styles';

/**
 * "Generate report" for a finished run. It asks the service to build a report from evidence that
 * is already recorded; nothing is run, captured, compared or scanned. On success the report page
 * opens. On failure the reason is shown here and nothing is published.
 */
export function GenerateReportButton({
  runId,
  label = 'Generate report',
}: {
  runId: string;
  label?: string;
}) {
  const [state, setState] = useState<
    { status: 'idle' } | { status: 'working' } | { status: 'error'; message: string }
  >({ status: 'idle' });

  const onClick = async () => {
    setState({ status: 'working' });
    try {
      const record = await generateReport({ runId });
      window.location.hash = `/reports/${record.id}`;
    } catch (error) {
      setState({
        status: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'The report could not be generated.',
      });
    }
  };

  return (
    <div>
      <button
        type="button"
        className={buttonPrimary}
        onClick={() => void onClick()}
        disabled={state.status === 'working'}
        aria-describedby="report-hint"
      >
        {state.status === 'working' ? 'Generating report…' : label}
      </button>
      <p id="report-hint" className="mt-2 text-xs text-muted">
        Builds a report from the evidence already recorded for this run. It does not run
        the journey again, take screenshots, compare images, scan the page or approve a
        baseline.
      </p>
      <div role="status" aria-live="polite">
        {state.status === 'working' ? (
          <p className="mt-2 text-sm text-muted">Collecting the recorded evidence…</p>
        ) : null}
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="mt-2 text-sm font-medium text-fail">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}

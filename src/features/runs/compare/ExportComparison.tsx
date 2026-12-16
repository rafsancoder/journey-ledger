import { useState } from 'react';
import type { ReportRecord } from '../../../../shared/report.ts';
import { ApiError, generateComparisonReport, reportFileUrl } from '../../../api/client';
import { buttonPrimary } from '../../../components/styles';

export interface ExportPair {
  a: string;
  b: string;
}

type Outcome = ExportPair &
  (
    | { status: 'working' }
    | { status: 'done'; record: ReportRecord }
    | { status: 'error'; message: string }
    | { status: 'unconfirmed' }
  );

/**
 * "Export comparison": packages the comparison of the pair that was selected WHEN THE BUTTON WAS
 * PRESSED into an offline report. The pair is captured at that moment and sent as explicit ids,
 * and the outcome below is labelled with that pair, so changing the selection afterwards never
 * relabels it or attaches it to a different pair. The export only reads saved records.
 *
 * `pair` is the current selection when it is an eligible, loaded pair, otherwise null.
 */
export function ExportComparison({ pair }: { pair: ExportPair | null }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const working = outcome?.status === 'working';

  const start = async () => {
    if (pair === null || working) return;
    const exported: ExportPair = { a: pair.a, b: pair.b }; // captured now, in this order
    setOutcome({ ...exported, status: 'working' });
    try {
      const record = await generateComparisonReport({
        runA: exported.a,
        runB: exported.b,
      });
      setOutcome({ ...exported, status: 'done', record });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'unreachable') {
        // The request may have reached the service: never guess, never retry on its own.
        setOutcome({ ...exported, status: 'unconfirmed' });
      } else {
        setOutcome({
          ...exported,
          status: 'error',
          message:
            error instanceof ApiError
              ? error.message
              : 'The comparison could not be exported.',
        });
      }
    }
  };

  return (
    <section
      aria-labelledby="export-heading"
      className="space-y-3 rounded-card border border-border bg-surface p-4 sm:p-5"
    >
      <h2 id="export-heading" className="text-base font-semibold">
        Export comparison
      </h2>
      <p id="export-hint" className="text-sm text-muted">
        Packages this comparison of Run A and Run B, in this order, into an offline report
        you can download (HTML, Markdown, a manifest and copies of the saved screenshots).
        It only reads saved records: it does not run a journey, take screenshots, compare
        images or approve a baseline.
      </p>
      <button
        type="button"
        className={buttonPrimary}
        onClick={() => void start()}
        disabled={pair === null || working}
        aria-describedby="export-hint"
      >
        {working ? 'Exporting comparison…' : 'Export comparison'}
      </button>
      {pair === null ? (
        <p className="text-sm text-muted">
          Choose two finished runs of the same journey to enable the export.
        </p>
      ) : null}
      <div role="status" aria-live="polite">
        {outcome?.status === 'working' ? (
          <p className="text-sm text-muted">
            Packaging the comparison of Run A <code>{outcome.a}</code> and Run B{' '}
            <code>{outcome.b}</code>…
          </p>
        ) : null}
        {outcome?.status === 'done' ? (
          <div className="space-y-1 text-sm">
            <p className="font-medium text-pass">
              Comparison exported for Run A <code className="break-all">{outcome.a}</code>{' '}
              and Run B <code className="break-all">{outcome.b}</code>.
            </p>
            {outcome.record.evidenceCoverage === 'incomplete' ? (
              <p className="text-sev-moderate">
                Ready, but {outcome.record.warnings.length} recorded image
                {outcome.record.warnings.length === 1 ? ' was' : 's were'} not available.
                The report says which; nothing was substituted.
              </p>
            ) : null}
            <p className="flex flex-wrap gap-x-4">
              <a
                className="inline-flex min-h-11 items-center font-medium text-accent underline"
                href={`#/reports/${outcome.record.id}`}
              >
                Open the report
              </a>
              <a
                className="inline-flex min-h-11 items-center font-medium text-accent underline"
                href={reportFileUrl(outcome.record.id, 'package.zip')}
                download={outcome.record.package.fileName}
              >
                Download .zip
              </a>
            </p>
          </div>
        ) : null}
      </div>
      {outcome?.status === 'error' ? (
        <p role="alert" className="text-sm font-medium text-fail">
          Run A <code className="break-all">{outcome.a}</code> and Run B{' '}
          <code className="break-all">{outcome.b}</code> were not exported:{' '}
          {outcome.message} Nothing was published.
        </p>
      ) : null}
      {outcome?.status === 'unconfirmed' ? (
        <p role="alert" className="text-sm font-medium text-sev-moderate">
          The service did not confirm the export of Run A{' '}
          <code className="break-all">{outcome.a}</code> and Run B{' '}
          <code className="break-all">{outcome.b}</code>. A report may or may not have
          been created. Check{' '}
          <a className="underline" href="#/reports">
            Reports
          </a>{' '}
          before exporting again; no second export was started automatically.
        </p>
      ) : null}
    </section>
  );
}

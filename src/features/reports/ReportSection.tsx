import type { TestRun } from '../../../shared/types.ts';
import { listReports } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { formatDateTime } from '../../data/format';
import { GenerateReportButton } from './GenerateReportButton';
import { ReportStateBadge, reportStateOf } from './labels';

const loadReports = () => listReports();

/** On the run page: generate a report for a finished run, and reopen the ones already made. */
export function ReportSection({ run }: { run: TestRun }) {
  const state = useLoad(loadReports);
  const mine =
    state.status === 'ready'
      ? state.data.filter(
          (report) => report.kind !== 'comparison' && report.runId === run.id,
        )
      : [];
  return (
    <section aria-labelledby="report-heading" className="space-y-3">
      <h2 id="report-heading" className="text-base font-semibold">
        Evidence report
      </h2>
      <div className="rounded-card border border-border bg-surface p-4 sm:p-5">
        {run.status === 'running' ? (
          <p className="text-sm">
            A report can be generated once this run has finished. It is not available
            while the run, or its clean-up, is still in progress.
          </p>
        ) : (
          <GenerateReportButton runId={run.id} />
        )}
        {state.status === 'ready' && mine.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Reports already made for this run</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {mine.map((report) => (
                <li key={report.id} className="flex flex-wrap items-center gap-2">
                  <a
                    href={`#/reports/${report.id}`}
                    className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] font-medium text-accent underline"
                  >
                    Report generated {formatDateTime(report.createdAt)}
                  </a>
                  <ReportStateBadge state={reportStateOf(report)} />
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted">
              Generating again makes a new report. Earlier reports are never changed.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

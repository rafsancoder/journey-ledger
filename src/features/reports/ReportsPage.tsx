import { listReports } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../data/format';
import { formatBytes, ReportStateBadge, reportStateOf } from './labels';

const loadReports = () => listReports();

/** Reports, newest first. A report is one run's evidence, frozen when it was generated. */
export function ReportsPage() {
  const state = useLoad(loadReports);
  if (state.status === 'loading') return <Loading what="reports" />;
  if (state.status === 'error') {
    return <LoadFailure what="reports" error={state.error} onRetry={state.retry} />;
  }
  if (state.data.length === 0) {
    return (
      <EmptyState
        title="No reports yet"
        icon="reports"
        action={{ label: 'Open Test Runs', href: '#/runs' }}
      >
        <p>
          Open a finished run and press “Generate report”. A report collects what was
          recorded for that run into a package you can download and open without
          JourneyLedger.
        </p>
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      <Notice tone="info" title="What a report is">
        <p>
          A frozen copy of one run’s recorded evidence, or of the comparison of two runs.
          Generating a report never runs the journey again, and later baselines, edits or
          scans never change an existing report.
        </p>
      </Notice>
      <ul className="space-y-3">
        {state.data.map((report) => {
          const kind = reportStateOf(report);
          return (
            <li
              key={report.id}
              className="rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">
                    <a
                      href={`#/reports/${report.id}`}
                      className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] text-ink underline decoration-border-strong underline-offset-2 hover:decoration-accent"
                    >
                      {report.kind === 'comparison' ? 'Comparison: ' : ''}
                      {report.journeyName}
                      <span className="sr-only">
                        , report generated {formatDateTime(report.createdAt)}
                      </span>
                    </a>
                  </h2>
                  <p className="mt-1 text-sm text-muted">{report.projectName}</p>
                </div>
                <ReportStateBadge state={kind} />
              </div>
              {report.kind === 'comparison' && report.comparison ? (
                <p className="mt-2 text-sm">
                  Run A{' '}
                  <a
                    href={`#/runs/${report.comparison.runA.id}`}
                    className="font-mono text-xs text-accent underline"
                  >
                    {report.comparison.runA.id}
                  </a>
                  <span className="text-muted"> ({report.comparison.runA.status})</span>
                  {' · '}Run B{' '}
                  <a
                    href={`#/runs/${report.comparison.runB.id}`}
                    className="font-mono text-xs text-accent underline"
                  >
                    {report.comparison.runB.id}
                  </a>
                  <span className="text-muted"> ({report.comparison.runB.status})</span>
                  <span className="text-muted">
                    {' · '}report generated{' '}
                    <time dateTime={report.createdAt}>
                      {formatDateTime(report.createdAt)}
                    </time>
                  </span>
                </p>
              ) : (
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  Run result: <StatusBadge status={report.runStatus} />
                  <span className="text-muted">
                    · run started{' '}
                    <time dateTime={report.runStartedAt}>
                      {formatDateTime(report.runStartedAt)}
                    </time>{' '}
                    · report generated{' '}
                    <time dateTime={report.createdAt}>
                      {formatDateTime(report.createdAt)}
                    </time>
                  </span>
                </p>
              )}
              <p className="mt-1 text-xs text-muted">
                {report.assetCount} image{report.assetCount === 1 ? '' : 's'} ·{' '}
                {formatBytes(report.package.byteSize)} ·{' '}
                {kind === 'error'
                  ? 'the package file is no longer on disk'
                  : kind === 'warning'
                    ? `${report.warnings.length} evidence gap${report.warnings.length === 1 ? '' : 's'}`
                    : 'no evidence gaps'}{' '}
                {report.kind === 'comparison' ? null : (
                  <>
                    ·{' '}
                    <a
                      href={`#/runs/${report.runId}`}
                      className="font-medium text-accent underline"
                    >
                      Open the run
                    </a>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

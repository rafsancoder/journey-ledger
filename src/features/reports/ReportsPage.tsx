import { listReports, reportFileUrl } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { ContextHelp } from '../../components/ContextHelp';
import { PageToolbar } from '../../components/PageToolbar';
import { ShortId, shortId } from '../../components/ShortId';
import { Timestamp } from '../../components/Timestamp';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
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
        action={{ label: 'Open Runs', href: '#/runs' }}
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
    <div className="space-y-5">
      <PageToolbar
        summary={
          <>
            <p>
              {state.data.length} {state.data.length === 1 ? 'report' : 'reports'}, newest
              first.
            </p>
            <ContextHelp summary="What a report is" className="mt-1">
              <p>
                A frozen copy of one run’s recorded evidence, or of the comparison of two
                runs. Previewing or downloading a report opens the saved file. It never
                runs the journey again and never regenerates the report; later baselines,
                edits or scans do not change it.
              </p>
            </ContextHelp>
          </>
        }
      />
      <ul className="space-y-3">
        {state.data.map((report) => {
          const kind = reportStateOf(report);
          const isComparison = report.kind === 'comparison' && report.comparison;
          const gaps = report.warnings.length;
          return (
            <li
              key={report.id}
              className="rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted">
                    {isComparison ? 'Comparison of two runs' : 'Single run'}
                  </p>
                  <h2 className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">
                    {isComparison ? 'Comparison: ' : ''}
                    {report.journeyName}
                    <span className="sr-only">
                      , report generated {formatDateTime(report.createdAt)}
                    </span>
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">
                    {report.projectName} · report <ShortId id={report.id} copy /> ·
                    created <Timestamp iso={report.createdAt} />
                  </p>
                </div>
                <ReportStateBadge state={kind} />
              </div>

              <div className="mt-3 text-sm">
                {isComparison && report.comparison ? (
                  <p>
                    Run A{' '}
                    <a
                      href={`#/runs/${report.comparison.runA.id}`}
                      className="inline-flex min-h-8 items-center font-mono text-xs text-accent underline"
                    >
                      {shortId(report.comparison.runA.id)}
                    </a>
                    <span className="text-muted"> ({report.comparison.runA.status})</span>
                    {' · '}Run B{' '}
                    <a
                      href={`#/runs/${report.comparison.runB.id}`}
                      className="inline-flex min-h-8 items-center font-mono text-xs text-accent underline"
                    >
                      {shortId(report.comparison.runB.id)}
                    </a>
                    <span className="text-muted"> ({report.comparison.runB.status})</span>
                  </p>
                ) : (
                  <p className="flex flex-wrap items-center gap-2">
                    Run result: <StatusBadge status={report.runStatus} />
                    <span className="text-muted">
                      · run <ShortId id={report.runId} /> started{' '}
                      <Timestamp iso={report.runStartedAt} />
                    </span>
                  </p>
                )}
                <p className="mt-1 text-xs text-muted">
                  {report.assetCount} image{report.assetCount === 1 ? '' : 's'} ·{' '}
                  {formatBytes(report.package.byteSize)} ·{' '}
                  {kind === 'error'
                    ? 'the package file is no longer on disk'
                    : gaps > 0
                      ? `${gaps} evidence gap${gaps === 1 ? '' : 's'}`
                      : 'no evidence gaps'}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`#/reports/${report.id}`}
                  aria-label={`Preview report ${report.journeyName}`}
                  className={buttonPrimary}
                >
                  Preview
                </a>
                {report.packageAvailable ? (
                  <a
                    href={reportFileUrl(report.id, 'package.zip')}
                    download={report.package.fileName}
                    aria-label={`Download report ${report.journeyName}`}
                    className={buttonSecondary}
                  >
                    Download
                  </a>
                ) : null}
                {isComparison ? null : (
                  <a
                    href={`#/runs/${report.runId}`}
                    aria-label={`Open the run of ${report.journeyName}`}
                    className={buttonSecondary}
                  >
                    Open the run
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

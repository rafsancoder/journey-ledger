import type { RunSummary } from '../../../shared/types.ts';
import { listRuns } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { ContextHelp } from '../../components/ContextHelp';
import { PageToolbar } from '../../components/PageToolbar';
import { ShortId } from '../../components/ShortId';
import { Timestamp } from '../../components/Timestamp';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { plural } from '../overview/overviewModel';
import { StatusBadge } from '../../components/StatusBadge';
import { ScanBadge, scanPhrase } from './labels';

const hasUnfinished = (runs: RunSummary[]) =>
  runs.some(
    (r) =>
      r.status === 'running' ||
      r.accessibility?.status === 'running' ||
      r.accessibility?.status === 'pending',
  );

const loadRuns = () => listRuns();

/**
 * Accessibility: the runs that were started with a scan, newest first. The journey result and
 * the scan result sit side by side because they answer different questions, and neither one
 * changes the other.
 */
export function AccessibilityPage() {
  const state = usePolledLoad('accessibility', loadRuns, hasUnfinished);
  if (state.status === 'loading') return <Loading what="accessibility scans" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="accessibility scans" error={state.error} onRetry={state.retry} />
    );
  }

  const scanned = state.data.filter((run) => run.accessibility !== undefined);
  const notScanned = state.data.length - scanned.length;

  if (scanned.length === 0) {
    return (
      <EmptyState
        title="No accessibility scans yet"
        icon="accessibility"
        action={{ label: 'Choose a journey to run', href: '#/journeys' }}
      >
        <p>
          On Journeys, tick “Include accessibility scan” and press Run journey. The scan
          checks the page the last step ends on, once, after the steps have succeeded.
        </p>
        {notScanned > 0 ? (
          <p>
            {notScanned} existing {notScanned === 1 ? 'run was' : 'runs were'} made
            without a scan.
          </p>
        ) : null}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-5">
      <PageToolbar
        summary={
          <>
            <p>
              {scanned.length} {scanned.length === 1 ? 'run' : 'runs'} with a scan, newest
              first.
              {notScanned > 0
                ? ` ${notScanned} other ${notScanned === 1 ? 'run was' : 'runs were'} not scanned.`
                : ''}
            </p>
            <ContextHelp summary="What a scan covers" className="mt-1">
              <p>
                One automated axe-core scan of the main document at the end of a
                successful journey. It is not a full-site crawl or a WCAG audit; manual
                review is still needed, and a scan with no recorded violations is not
                proof of accessibility.
              </p>
              <p>
                Counts are for that run's scan only. They are never added together across
                runs, and a rule can list the same element more than once.
              </p>
            </ContextHelp>
          </>
        }
      />
      <ul className="space-y-3">
        {scanned.map((run) => {
          const scan = run.accessibility;
          if (!scan) return null;
          const counts = scan.status === 'completed' ? scan.counts : undefined;
          return (
            <li
              key={run.id}
              className="rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">
                    {run.journeyName}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {run.projectName} · {run.viewport === 'mobile' ? 'Mobile' : 'Desktop'}{' '}
                    · run <ShortId id={run.id} /> ·{' '}
                    <Timestamp iso={scan.startedAt ?? run.startedAt} />
                    {scan.startedAt ? ' (scan started)' : ' (run started)'}
                  </p>
                </div>
                <ScanBadge status={scan.status} />
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-control bg-canvas px-3 py-2.5">
                  <dt className="text-xs font-medium text-muted">Journey result</dt>
                  <dd className="mt-1">
                    <StatusBadge status={run.status} />
                  </dd>
                </div>
                <div className="rounded-control bg-canvas px-3 py-2.5">
                  <dt className="text-xs font-medium text-muted">
                    Rules with violations
                  </dt>
                  <dd className="mt-1">
                    {counts ? (
                      <>
                        <span
                          className={`text-2xl font-semibold tabular-nums ${counts.violationRules > 0 ? 'text-sev-serious' : ''}`}
                        >
                          {counts.violationRules}
                        </span>
                        <span className="ml-2 text-xs text-muted">
                          {plural(
                            counts.violationNodeEntries,
                            'node entry',
                            'node entries',
                          )}
                        </span>
                      </>
                    ) : (
                      <span className="text-sm text-muted">No result recorded</span>
                    )}
                  </dd>
                </div>
                <div className="rounded-control bg-canvas px-3 py-2.5">
                  <dt className="text-xs font-medium text-muted">To review manually</dt>
                  <dd className="mt-1">
                    {counts ? (
                      <>
                        <span className="text-2xl font-semibold tabular-nums">
                          {counts.needsReviewRules}
                        </span>
                        <span className="ml-2 text-xs text-muted">
                          {counts.needsReviewRules === 1 ? 'rule' : 'rules'}
                        </span>
                      </>
                    ) : (
                      <span className="text-sm text-muted">No result recorded</span>
                    )}
                  </dd>
                </div>
              </dl>
              {counts ? null : (
                <p className="mt-2 text-sm text-muted">{scanPhrase(scan)}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`#/accessibility/${run.id}`}
                  aria-label={`View findings for ${run.journeyName}, run ${run.id.slice(0, 8)}`}
                  className={buttonPrimary}
                >
                  View findings
                </a>
                <a
                  href={`#/runs/${run.id}`}
                  aria-label={`Open the run of ${run.journeyName}, run ${run.id.slice(0, 8)}`}
                  className={buttonSecondary}
                >
                  Open run
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

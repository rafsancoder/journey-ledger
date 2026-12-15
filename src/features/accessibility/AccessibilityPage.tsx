import type { RunSummary } from '../../../shared/types.ts';
import { listRuns } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../data/format';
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
          On Test Journeys, tick “Include accessibility scan” and press Run journey. The
          scan checks the page the last step ends on, once, after the steps have
          succeeded.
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
    <div className="space-y-4">
      <Notice tone="info" title="What a scan covers">
        <p>
          One automated axe-core scan of the main document at the end of a successful
          journey. It is not a full-site crawl or a WCAG audit; manual review is still
          needed.
        </p>
      </Notice>
      <p className="text-sm text-muted">
        {scanned.length} {scanned.length === 1 ? 'run' : 'runs'} with a scan, newest
        first.
        {notScanned > 0
          ? ` ${notScanned} other ${notScanned === 1 ? 'run was' : 'runs were'} not scanned.`
          : ''}
      </p>
      <ul className="space-y-3">
        {scanned.map((run) => {
          const scan = run.accessibility;
          if (!scan) return null;
          return (
            <li
              key={run.id}
              className="rounded-card border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">
                    <a
                      href={`#/accessibility/${run.id}`}
                      className="inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] text-ink underline decoration-border-strong underline-offset-2 hover:decoration-accent"
                    >
                      {run.journeyName}
                      <span className="sr-only">
                        , scan findings for the run started{' '}
                        {formatDateTime(run.startedAt)}
                      </span>
                    </a>
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {run.projectName} · {run.viewport === 'mobile' ? 'Mobile' : 'Desktop'}{' '}
                    viewport
                  </p>
                </div>
                <ScanBadge status={scan.status} />
              </div>
              <p className="mt-2 text-sm">{scanPhrase(scan)}</p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                Journey result: <StatusBadge status={run.status} />
                <span>
                  ·{' '}
                  <time dateTime={scan.startedAt ?? run.startedAt}>
                    {formatDateTime(scan.startedAt ?? run.startedAt)}
                  </time>
                  {scan.startedAt ? ' (scan started)' : ' (run started)'} ·{' '}
                  <a
                    href={`#/runs/${run.id}`}
                    className="font-medium text-accent underline"
                  >
                    Open the run
                  </a>
                </span>
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

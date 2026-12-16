import { useCallback, useEffect, useState } from 'react';
import type { ReportDetail } from '../../../shared/report.ts';
import { getReport, reportFileUrl } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { StatusBadge } from '../../components/StatusBadge';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';
import { formatBytes, ReportStateBadge, reportStateOf } from './labels';

type Tab = 'html' | 'markdown';

/** The report's Markdown, shown as plain text (never rendered), so what you read is what ships. */
function MarkdownText({ id }: { id: string }) {
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'ready'; text: string } | { status: 'error' }
  >({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    fetch(reportFileUrl(id, 'report.md')).then(
      async (response) => {
        if (cancelled) return;
        if (!response.ok) return setState({ status: 'error' });
        setState({ status: 'ready', text: await response.text() });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id]);
  if (state.status === 'loading') return <p className="text-sm text-muted">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="text-sm font-medium text-fail">
        report.md could not be read from the local service.
      </p>
    );
  }
  return (
    <pre
      tabIndex={0}
      aria-label="report.md, as plain text"
      className="max-h-[70vh] overflow-auto rounded-card border border-border bg-surface p-3 text-xs whitespace-pre-wrap break-words"
    >
      {state.text}
    </pre>
  );
}

function ReportView({ detail }: { detail: ReportDetail }) {
  const { record } = detail;
  const [tab, setTab] = useState<Tab>('html');
  const kind = reportStateOf({
    packageAvailable: detail.packageAvailable,
    evidenceCoverage: record.evidenceCoverage,
  });
  const previewable = detail.model !== null || (detail.comparisonModel ?? null) !== null;
  const pair = record.kind === 'comparison' ? record.comparison : undefined;
  return (
    <div className="space-y-6">
      <div>
        <a
          href="#/reports"
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
        >
          ← All reports
        </a>
      </div>

      <section className="rounded-card border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">
              {pair ? 'Comparison: ' : ''}
              {record.journeyName}
            </h2>
            <p className="mt-1 text-sm text-muted">{record.projectName}</p>
          </div>
          <ReportStateBadge state={kind} />
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {pair ? (
            <>
              {(
                [
                  ['Run A', pair.runA],
                  ['Run B', pair.runB],
                ] as const
              ).map(([label, ref]) => (
                <div key={label}>
                  <dt className="text-muted">{label}</dt>
                  <dd>
                    <a
                      href={`#/runs/${ref.id}`}
                      className="font-mono text-xs font-medium text-accent underline break-all"
                    >
                      {ref.id}
                    </a>{' '}
                    <span className="text-muted">
                      ({ref.status}, started {formatDateTime(ref.startedAt)})
                    </span>
                  </dd>
                </div>
              ))}
            </>
          ) : (
            <div>
              <dt className="text-muted">Run result</dt>
              <dd>
                <StatusBadge status={record.runStatus} />
              </dd>
            </div>
          )}
          {pair ? null : (
            <div>
              <dt className="text-muted">Run started</dt>
              <dd>
                <time dateTime={record.runStartedAt}>
                  {formatDateTime(record.runStartedAt)}
                </time>
              </dd>
            </div>
          )}
          <div>
            <dt className="text-muted">Report generated</dt>
            <dd>
              <time dateTime={record.createdAt}>{formatDateTime(record.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Report ID</dt>
            <dd className="font-mono text-xs break-all">{record.id}</dd>
          </div>
          <div>
            <dt className="text-muted">Package</dt>
            <dd>
              {record.assetCount} image{record.assetCount === 1 ? '' : 's'} ·{' '}
              {formatBytes(record.package.byteSize)}
            </dd>
          </div>
          {pair ? null : (
            <div>
              <dt className="text-muted">Run</dt>
              <dd>
                <a
                  href={`#/runs/${record.runId}`}
                  className="font-medium text-accent underline"
                >
                  Open the run
                </a>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {kind === 'error' ? (
        <Notice tone="error" title="The report package is no longer on disk">
          <p>
            The record is kept, but the package file was removed or moved. It cannot be
            downloaded. Generate a new report from the run to get a fresh package.
          </p>
        </Notice>
      ) : null}
      {kind === 'warning' ? (
        <Notice tone="info" title="Ready, but some evidence was not available">
          <p>
            These recorded items could not be included. Nothing was substituted, and the
            recorded results are unchanged:
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {record.warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <section aria-labelledby="download-heading" className="space-y-3">
        <h2 id="download-heading" className="text-base font-semibold">
          Download
        </h2>
        <div className="rounded-card border border-border bg-surface p-4 sm:p-5">
          {detail.packageAvailable ? (
            <a
              className={buttonPrimary}
              href={reportFileUrl(record.id, 'package.zip')}
              download={record.package.fileName}
            >
              Download report package (.zip)
            </a>
          ) : (
            <p className="text-sm font-medium text-fail">Download is not available.</p>
          )}
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li>Extract the whole ZIP into a folder.</li>
            <li>
              Open <code>index.html</code> in a browser, or <code>report.md</code> in a
              Markdown viewer.
            </li>
            <li>
              Keep <code>index.html</code>, <code>report.md</code>,{' '}
              <code>manifest.json</code> and the <code>assets</code> folder together. The
              images are separate files in <code>assets</code>.
            </li>
          </ol>
          <p className="mt-2 text-xs text-muted">
            The HTML needs no internet connection, scripts or running JourneyLedger.
            Documentation links in it are ordinary web links that need internet.
          </p>
        </div>
      </section>

      <section aria-labelledby="preview-heading" className="space-y-3">
        <h2 id="preview-heading" className="text-base font-semibold">
          Preview
        </h2>
        {previewable ? (
          <>
            <div
              role="group"
              aria-label="Preview format"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                className={buttonSecondary}
                aria-pressed={tab === 'html'}
                onClick={() => setTab('html')}
              >
                HTML report{tab === 'html' ? ' (showing)' : ''}
              </button>
              <button
                type="button"
                className={buttonSecondary}
                aria-pressed={tab === 'markdown'}
                onClick={() => setTab('markdown')}
              >
                Markdown text{tab === 'markdown' ? ' (showing)' : ''}
              </button>
            </div>
            {tab === 'html' ? (
              // Sandboxed with NO script, form or popup permission. `allow-same-origin` only lets the
              // report's own images load from the service; the report also forbids scripts by CSP.
              <iframe
                title="Report preview (static HTML, scripts disabled)"
                src={reportFileUrl(record.id, 'index.html')}
                sandbox="allow-same-origin"
                className="h-[70vh] w-full rounded-card border border-border bg-white"
              />
            ) : (
              <MarkdownText id={record.id} />
            )}
          </>
        ) : (
          <Notice tone="error" title="The report files are no longer on disk">
            <p>The preview needs the stored report files, which could not be read.</p>
          </Notice>
        )}
      </section>
    </div>
  );
}

export function ReportDetailPage({ id }: { id: string }) {
  const load = useCallback(() => getReport(id), [id]);
  const state = useLoad(load);
  if (state.status === 'loading') return <Loading what="the report" />;
  if (state.status === 'error') {
    return <LoadFailure what="the report" error={state.error} onRetry={state.retry} />;
  }
  return <ReportView detail={state.data} />;
}

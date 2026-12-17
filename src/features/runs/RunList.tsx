import type { RunSummary } from '../../../shared/types.ts';
import { ShortId } from '../../components/ShortId';
import { StatusBadge } from '../../components/StatusBadge';
import { Timestamp } from '../../components/Timestamp';
import { formatDuration } from '../../data/format';
import { missingEvidence, plural, scanCell, shortId } from '../overview/overviewModel';

const SCAN_TEXT: Record<string, string> = {
  findings: 'text-muted',
  problem: 'text-sev-serious',
  info: 'text-muted',
  'not-requested': 'text-muted',
};

function Cell({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-2 md:col-span-1' : ''}`}>
      <p className="text-xs font-medium text-muted md:sr-only">{label}</p>
      {children}
    </div>
  );
}

/**
 * One row per saved run: the journey, its functional outcome, the separate accessibility-scan state, and
 * when it started. On wide screens the rows line up as columns; on narrow screens each row stacks and
 * every value keeps its label. Full names are never truncated, and the full run id is in the link.
 */
export function RunList({ runs }: { runs: RunSummary[] }) {
  return (
    <div>
      <div
        aria-hidden="true"
        className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)_5.5rem] gap-4 border-b border-border px-5 py-2 text-xs font-medium text-muted md:grid"
      >
        <span>Journey</span>
        <span>Journey result</span>
        <span>Accessibility scan</span>
        <span>Started</span>
        <span />
      </div>
      <ul className="divide-y divide-border">
        {runs.map((run) => {
          const scan = scanCell(run);
          const missing = missingEvidence(run);
          const steps = `${run.passedSteps} of ${plural(run.stepCount, 'step')} passed`;
          return (
            <li
              key={run.id}
              className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 text-sm sm:px-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)_5.5rem] md:items-center md:gap-4"
            >
              <Cell label="Journey" wide>
                <p className="font-medium [overflow-wrap:anywhere]">{run.journeyName}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {run.projectName} · {run.viewport === 'mobile' ? 'Mobile' : 'Desktop'} ·
                  run <ShortId id={run.id} />
                </p>
              </Cell>
              <Cell label="Journey result">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={run.status} />
                  <span className="text-xs text-muted">
                    {steps}
                    {run.durationMs ? ` · ${formatDuration(run.durationMs)}` : ''}
                  </span>
                </div>
                {missing ? (
                  <p className="mt-1 text-xs text-sev-serious">{missing}</p>
                ) : null}
              </Cell>
              <Cell label="Accessibility scan">
                <p className={SCAN_TEXT[scan.kind]}>{scan.label}</p>
                {scan.kind === 'findings' ? (
                  <p
                    className={`text-xs ${scan.violations > 0 ? 'font-semibold text-sev-serious' : 'text-muted'}`}
                  >
                    {scan.detail}
                    {scan.violations > 0 ? ` · ${scan.nodeEntries}` : ''}
                  </p>
                ) : null}
              </Cell>
              <Cell label="Started" wide>
                <Timestamp iso={run.startedAt} className="text-muted" />
              </Cell>
              <div className="col-span-2 md:col-span-1 md:text-right">
                <a
                  href={`#/runs/${run.id}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-4 font-medium text-accent hover:bg-canvas"
                  aria-label={`Details for ${run.journeyName}, run ${shortId(run.id)}`}
                >
                  Details
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

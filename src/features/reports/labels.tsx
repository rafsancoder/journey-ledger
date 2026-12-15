import type { ReportListItem } from '../../../shared/report.ts';

/**
 * The state of a stored report, in words (never colour alone):
 * - error: its package is no longer on disk, so it cannot be downloaded;
 * - warning: it is ready but some recorded evidence was not available when it was made;
 * - ready: it is ready and nothing was missing.
 */
export type ReportState = 'ready' | 'warning' | 'error';

export function reportStateOf(
  item: Pick<ReportListItem, 'packageAvailable' | 'evidenceCoverage'>,
): ReportState {
  if (!item.packageAvailable) return 'error';
  return item.evidenceCoverage === 'incomplete' ? 'warning' : 'ready';
}

const STATE_TEXT: Record<ReportState, string> = {
  ready: 'Ready',
  warning: 'Ready, evidence incomplete',
  error: 'Package missing',
};

const STATE_CLASS: Record<ReportState, string> = {
  ready: 'border-pass/40 bg-pass-soft text-pass',
  warning: 'border-sev-moderate/50 bg-canvas text-sev-moderate',
  error: 'border-fail/40 bg-fail-soft text-fail',
};

export function ReportStateBadge({ state }: { state: ReportState }) {
  return (
    <span
      className={`inline-flex items-center rounded-control border px-2 py-0.5 text-xs font-semibold ${STATE_CLASS[state]}`}
    >
      {STATE_TEXT[state]}
    </span>
  );
}

export const formatBytes = (n: number): string =>
  n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

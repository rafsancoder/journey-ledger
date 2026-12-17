import type {
  AxeImpact,
  ScanStatus,
  ScanSummary,
} from '../../../shared/accessibility.ts';
import { impactLabel, SCAN_STATUS_LABELS } from '../../../shared/accessibility.ts';
import { Icon, type IconName } from '../../components/Icon';

/**
 * Wording and badges for accessibility scan results. Every status is spelled out in text with an
 * icon; colour is only a supplement. A scan that was skipped, timed out, failed or was
 * interrupted never looks like "no problems": it has its own label and no counts.
 */

const STATUS_STYLES: Record<ScanStatus, { icon: IconName; classes: string }> = {
  pending: { icon: 'dash', classes: 'bg-idle-soft text-idle' },
  running: { icon: 'info', classes: 'bg-accent-soft text-accent' },
  // Completion is neutral: it says the scan ran, not that the page is free of problems.
  completed: { icon: 'check', classes: 'bg-idle-soft text-idle' },
  skipped: { icon: 'dash', classes: 'bg-idle-soft text-idle' },
  timeout: { icon: 'alert', classes: 'bg-sev-serious-soft text-sev-serious' },
  error: { icon: 'alert', classes: 'bg-fail-soft text-fail' },
  interrupted: { icon: 'alert', classes: 'bg-sev-serious-soft text-sev-serious' },
};

export function ScanBadge({ status }: { status: ScanStatus }) {
  const { icon, classes } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${classes}`}
    >
      <Icon name={icon} className="size-3.5" />
      {SCAN_STATUS_LABELS[status]}
    </span>
  );
}

const IMPACT_CLASSES: Record<AxeImpact, string> = {
  critical: 'bg-sev-critical-soft text-sev-critical',
  serious: 'bg-sev-serious-soft text-sev-serious',
  moderate: 'bg-sev-moderate-soft text-sev-moderate',
  minor: 'bg-sev-minor-soft text-sev-minor',
};

/** `null` is an unspecified impact: shown as such, never defaulted to "minor". */
export function ImpactBadge({ impact }: { impact: AxeImpact | null }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
        impact === null ? 'bg-idle-soft text-idle' : IMPACT_CLASSES[impact]
      }`}
    >
      Impact: {impactLabel(impact)}
    </span>
  );
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * One honest line for a scan. Findings are counted as rules and as node entries (an element
 * listed under a rule); the same element can appear under several rules.
 */
export function scanPhrase(scan: ScanSummary): string {
  switch (scan.status) {
    case 'completed': {
      const c = scan.counts;
      if (!c) return 'Scan completed.';
      const review =
        c.needsReviewRules > 0 ? `, ${plural(c.needsReviewRules, 'rule')} to review` : '';
      if (c.violationRules === 0) {
        return `No automated violations detected in this scanned state${review}.`;
      }
      return `${plural(c.violationRules, 'rule')} with violations (${plural(c.violationNodeEntries, 'node entry', 'node entries')})${review}.`;
    }
    case 'running':
      return 'The scan is in progress.';
    case 'pending':
      return 'The scan has not started yet.';
    default:
      return scan.reason ?? 'The scan did not produce a result.';
  }
}

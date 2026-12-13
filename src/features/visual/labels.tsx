import type { VisualState, VisualSummary } from '../../../shared/visual.ts';
import { Icon, type IconName } from '../../components/Icon';

/**
 * Wording for visual states. Kept in one place so every screen says the same thing, and so
 * "unreviewed" or "not compared" can never be mistaken for a pass. A difference means a visual
 * change was detected; it is not necessarily a bug.
 */

const STATES: Record<VisualState, { label: string; icon: IconName; classes: string }> = {
  matched: { label: 'Matched', icon: 'check', classes: 'bg-pass-soft text-pass' },
  changed: {
    label: 'Visual change detected',
    icon: 'visual',
    classes: 'bg-sev-moderate-soft text-sev-moderate',
  },
  unreviewed: { label: 'Unreviewed', icon: 'dash', classes: 'bg-idle-soft text-idle' },
  'not-compared': {
    label: 'Not compared',
    icon: 'dash',
    classes: 'bg-idle-soft text-idle',
  },
  incompatible: {
    label: 'Not comparable',
    icon: 'alert',
    classes: 'bg-sev-serious-soft text-sev-serious',
  },
  error: { label: 'Comparison error', icon: 'alert', classes: 'bg-fail-soft text-fail' },
};

export const stateLabel = (state: VisualState): string => STATES[state].label;

/** Text + icon + colour, so the state never depends on colour alone. */
export function VisualBadge({ state }: { state: VisualState }) {
  const { label, icon, classes } = STATES[state];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${classes}`}
    >
      <Icon name={icon} className="size-3.5" />
      {label}
    </span>
  );
}

/** "Functional checks passed · visual changes detected": two separate results, side by side. */
export function functionalPhrase(runStatus: string): string {
  if (runStatus === 'passed') return 'Functional checks passed';
  if (runStatus === 'failed') return 'Functional checks failed';
  if (runStatus === 'running') return 'Run in progress';
  return 'Run did not finish normally';
}

export function visualPhrase(summary: VisualSummary): string {
  const { overall, counts, total } = summary;
  switch (overall) {
    case 'changed':
      return counts.changed === 1
        ? 'visual change detected'
        : `visual changes detected (${counts.changed} screenshots)`;
    case 'matched':
      return `all ${total} screenshot${total === 1 ? '' : 's'} matched within the configured tolerance`;
    case 'unreviewed':
      return `visual review incomplete (${counts.unreviewed} of ${total} unreviewed)`;
    case 'incompatible':
      return 'some screenshots could not be compared';
    case 'error':
      return 'a visual comparison failed to complete';
    case 'not-compared':
      return total === 0 ? 'no screenshots to compare' : 'not compared yet';
  }
}

/** One line that says how much of the run is covered, so "matched" is never overstated. */
export function coverageLine(summary: VisualSummary): string {
  const parts: [string, number][] = [
    ['matched', summary.counts.matched],
    ['changed', summary.counts.changed],
    ['unreviewed', summary.counts.unreviewed],
    ['not comparable', summary.counts.incompatible],
    ['errors', summary.counts.error],
    ['not compared', summary.counts['not-compared']],
  ];
  const shown = parts.filter(([, n]) => n > 0).map(([label, n]) => `${n} ${label}`);
  return `Coverage: ${summary.total} screenshot${summary.total === 1 ? '' : 's'} eligible${shown.length > 0 ? ` · ${shown.join(' · ')}` : ''}.`;
}

export const formatPercent = (value: number): string =>
  value === 0 ? '0%' : value < 0.01 ? '<0.01%' : `${value.toFixed(2)}%`;

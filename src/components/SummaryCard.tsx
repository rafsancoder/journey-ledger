import { Icon, type IconName } from './Icon';

export type SummaryTone = 'neutral' | 'pass' | 'fail' | 'warn';

interface SummaryCardProps {
  label: string;
  value: number;
  /** Supporting text, e.g. "of 8 journeys". Gives each number meaning beyond colour. */
  caption: string;
  icon: IconName;
  tone?: SummaryTone;
}

const TONE_CLASSES: Record<SummaryTone, string> = {
  neutral: 'bg-accent-soft text-accent',
  pass: 'bg-pass-soft text-pass',
  fail: 'bg-fail-soft text-fail',
  warn: 'bg-sev-moderate-soft text-sev-moderate',
};

/**
 * One overview figure. Renders a `<dt>`/`<dd>` pair inside a wrapping `<div>`, so it must
 * be placed inside a `<dl>`; this keeps the label/value relationship in the markup.
 */
export function SummaryCard({
  label,
  value,
  caption,
  icon,
  tone = 'neutral',
}: SummaryCardProps) {
  return (
    <div className="rounded-card border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <dt className="text-sm font-medium text-muted">{label}</dt>
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-control ${TONE_CLASSES[tone]}`}
        >
          <Icon name={icon} />
        </span>
      </div>
      <dd className="mt-3">
        <span className="block text-3xl font-semibold tabular-nums">{value}</span>
        <span className="mt-1 block text-sm text-muted">{caption}</span>
      </dd>
    </div>
  );
}

import { Icon, type IconName } from './Icon';

export type SummaryTone = 'neutral' | 'pass' | 'fail' | 'warn';

interface SummaryCardProps {
  label: string;
  /** `null` means "no data exists yet" (for example, no runs): shown as a dash, never as 0. */
  value: number | null;
  /** What the number counts, shown beside it, e.g. "rules with violations". */
  unit?: string | undefined;
  /** Supporting text that gives the number its scope. */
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
  unit,
  caption,
  icon,
  tone = 'neutral',
}: SummaryCardProps) {
  return (
    <div className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-4">
      <div className="flex items-center gap-2.5">
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-control ${TONE_CLASSES[tone]}`}
        >
          <Icon name={icon} className="size-4.5" />
        </span>
        <dt className="text-sm font-medium text-muted">{label}</dt>
      </div>
      <dd className="mt-3 flex flex-1 flex-col">
        <span className="flex flex-wrap items-baseline gap-x-2">
          {value === null ? (
            <>
              <span aria-hidden="true" className="text-stat font-semibold text-muted">
                –
              </span>
              <span className="sr-only">No data. </span>
            </>
          ) : (
            <span className="text-stat font-semibold tabular-nums">{value}</span>
          )}
          {unit && value !== null ? (
            <span className="text-sm font-medium text-ink">{unit}</span>
          ) : null}
        </span>
        <span className="mt-1.5 text-sm text-muted">{caption}</span>
      </dd>
    </div>
  );
}

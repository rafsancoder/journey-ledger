import type { Severity } from '../data/types';

const SEVERITY_STYLES: Record<Severity, { label: string; classes: string }> = {
  critical: { label: 'Critical', classes: 'bg-sev-critical-soft text-sev-critical' },
  serious: { label: 'Serious', classes: 'bg-sev-serious-soft text-sev-serious' },
  moderate: { label: 'Moderate', classes: 'bg-sev-moderate-soft text-sev-moderate' },
  minor: { label: 'Minor', classes: 'bg-sev-minor-soft text-sev-minor' },
};

/** Severity is always spelled out in text; colour is supplementary. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, classes } = SEVERITY_STYLES[severity];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      {label}
    </span>
  );
}

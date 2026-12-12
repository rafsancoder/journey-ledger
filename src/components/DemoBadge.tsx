import { Icon } from './Icon';

/** Marks content that is static sample data, never the result of a real run or scan. */
export function DemoBadge({ label = 'Demo data' }: { label?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
      <Icon name="info" className="size-3.5" />
      {label}
    </span>
  );
}

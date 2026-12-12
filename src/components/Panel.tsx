import { useId, type ReactNode } from 'react';
import { DemoBadge } from './DemoBadge';

interface PanelProps {
  title: string;
  description?: string;
  children: ReactNode;
}

/** Titled content block used by the overview sections. Always labelled as demo data. */
export function Panel({ title, description, children }: PanelProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-semibold">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-sm text-muted">{description}</p>
          ) : null}
        </div>
        <DemoBadge label="Demonstration data" />
      </div>
      {children}
    </section>
  );
}

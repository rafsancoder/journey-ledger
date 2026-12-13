import { useId, type ReactNode } from 'react';

interface PanelProps {
  title: string;
  description?: string;
  children: ReactNode;
}

/** Titled content block used by the overview sections. */
export function Panel({ title, description, children }: PanelProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-card border border-border bg-surface"
    >
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 id={headingId} className="text-base font-semibold">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

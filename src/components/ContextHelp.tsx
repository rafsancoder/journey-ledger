import type { ReactNode } from 'react';

/**
 * Short help that stays out of the way: a one-line summary that expands in place. Used for text that
 * explains scope or storage but is not needed on every visit.
 */
export function ContextHelp({
  summary,
  children,
  className = '',
}: {
  summary: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={`group text-sm ${className}`}>
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 font-medium text-accent underline-offset-2 hover:underline">
        <span
          aria-hidden="true"
          className="flex size-4 items-center justify-center rounded-full border border-current text-[10px] leading-none"
        >
          ?
        </span>
        {summary}
      </summary>
      <div className="mt-2 space-y-2 rounded-control border border-border bg-canvas px-3 py-2.5 text-muted">
        {children}
      </div>
    </details>
  );
}

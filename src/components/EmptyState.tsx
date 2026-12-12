import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  title: string;
  icon: IconName;
  children: ReactNode;
  /** Optional real link (never a dead button). */
  action?: { label: string; href: string };
}

export function EmptyState({ title, icon, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-idle-soft text-idle">
        <Icon name={icon} className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <div className="mt-2 max-w-md space-y-1 text-sm text-muted">{children}</div>
      {action ? (
        <a
          href={action.href}
          className="mt-6 inline-flex min-h-11 items-center rounded-control border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-canvas"
        >
          {action.label}
        </a>
      ) : null}
    </div>
  );
}

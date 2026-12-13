import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Tone = 'error' | 'success' | 'info';

const TONES: Record<Tone, { icon: IconName; classes: string }> = {
  error: { icon: 'alert', classes: 'border-fail/40 bg-fail-soft text-fail' },
  success: { icon: 'check', classes: 'border-pass/40 bg-pass-soft text-pass' },
  info: { icon: 'info', classes: 'border-accent/30 bg-accent-soft text-ink' },
};

/**
 * A message box. Errors use `role="alert"` (announced immediately); success uses
 * `role="status"` (announced politely). The icon and the title both carry the meaning, not
 * just the colour.
 */
export function Notice({
  tone,
  title,
  children,
}: {
  tone: Tone;
  title: string;
  children?: ReactNode;
}) {
  const { icon, classes } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : tone === 'success' ? 'status' : 'note'}
      className={`flex gap-3 rounded-card border p-4 text-sm ${classes}`}
    >
      <Icon name={icon} className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-1 text-ink">{children}</div> : null}
      </div>
    </div>
  );
}

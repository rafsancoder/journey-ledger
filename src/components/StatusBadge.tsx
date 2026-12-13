import type { RunStatus } from '../data/types';
import { Icon, type IconName } from './Icon';

const STATUS_STYLES: Record<
  RunStatus,
  { label: string; icon: IconName; classes: string }
> = {
  passed: { label: 'Passed', icon: 'check', classes: 'bg-pass-soft text-pass' },
  failed: { label: 'Failed', icon: 'close', classes: 'bg-fail-soft text-fail' },
  'not-run': { label: 'Not run', icon: 'dash', classes: 'bg-idle-soft text-idle' },
  running: { label: 'Running', icon: 'runs', classes: 'bg-accent-soft text-accent' },
  error: {
    label: 'Error',
    icon: 'alert',
    classes: 'bg-sev-serious-soft text-sev-serious',
  },
  interrupted: {
    label: 'Interrupted',
    icon: 'alert',
    classes: 'bg-sev-moderate-soft text-sev-moderate',
  },
  skipped: { label: 'Skipped', icon: 'dash', classes: 'bg-idle-soft text-idle' },
  pending: { label: 'Pending', icon: 'dash', classes: 'bg-idle-soft text-idle' },
};

/** Status is conveyed by the text label and icon shape as well as colour. */
export function StatusBadge({ status }: { status: RunStatus }) {
  const { label, icon, classes } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full whitespace-nowrap px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      <Icon name={icon} className="size-3.5" />
      {label}
    </span>
  );
}

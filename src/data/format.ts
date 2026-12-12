/**
 * Format a duration in milliseconds as a short human string.
 * 0 -> "n/a" (a run that never executed has no duration), 48200 -> "48s", 72000 -> "1m 12s".
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'n/a';
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 1) return '<1s';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

/**
 * Format an ISO timestamp as e.g. "10 Dec 2026, 14:32 UTC".
 * Always UTC so output does not depend on the viewer's machine.
 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  const formatted = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date);
  return `${formatted} UTC`;
}

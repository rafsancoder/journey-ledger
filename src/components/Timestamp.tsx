import { formatDateTime } from '../data/format';

/** A saved time, always shown in UTC with the exact value available on hover. */
export function Timestamp({ iso, className = '' }: { iso: string; className?: string }) {
  return (
    <time dateTime={iso} title={`${iso} (UTC)`} className={className}>
      {formatDateTime(iso)}
    </time>
  );
}

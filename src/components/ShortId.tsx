import { CopyButton } from './CopyButton';

/** The first eight characters of an id: enough to tell records apart. The full id stays in the tooltip and is copyable. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function ShortId({
  id,
  copy = false,
  label = 'id',
}: {
  id: string;
  copy?: boolean;
  label?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-xs" title={id}>
        {shortId(id)}
      </span>
      {copy ? <CopyButton value={id} label={`Copy the full ${label} ${id}`} /> : null}
    </span>
  );
}

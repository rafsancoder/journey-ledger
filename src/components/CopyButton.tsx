import { useState } from 'react';

/**
 * Copies a value that is already shown on the page (an address or an id). It reports failure
 * instead of pretending: the clipboard can be refused, for example in an insecure context.
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2000);
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={label}
      className="inline-flex min-h-8 items-center rounded-full border border-border-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-canvas"
    >
      <span aria-live="polite">
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
      </span>
    </button>
  );
}

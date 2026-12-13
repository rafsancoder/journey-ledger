/** Shared class strings for form controls and buttons, so every screen looks the same. */

const buttonBase =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

export const buttonPrimary = `${buttonBase} bg-accent text-white hover:bg-accent-hover`;
export const buttonSecondary = `${buttonBase} border border-border-strong bg-surface text-ink hover:bg-canvas`;
export const buttonDanger = `${buttonBase} border border-border-strong bg-surface text-fail hover:bg-fail-soft`;

export const controlClass =
  'block min-h-11 w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted aria-[invalid=true]:border-fail aria-[invalid=true]:bg-fail-soft/40';

import { useId, type ReactNode } from 'react';

export interface ControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

interface FieldProps {
  label: string;
  /** Short guidance and an example, shown under the label. */
  hint?: string;
  error?: string | undefined;
  optional?: boolean;
  /** Render the actual control; spread the given props onto it. */
  children: (control: ControlProps) => ReactNode;
}

/**
 * A labelled form field. It wires the label, hint and error message to the control with
 * `htmlFor` / `aria-describedby` / `aria-invalid`, so the message is announced with the field.
 */
export function Field({ label, hint, error, optional = false, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
        {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="mt-0.5 mb-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : (
        <div className="mb-1.5" />
      )}
      {children({
        id,
        'aria-describedby': describedBy === '' ? undefined : describedBy,
        'aria-invalid': error ? true : undefined,
      })}
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-fail">
          {error}
        </p>
      ) : null}
    </div>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import type { CaptureEnvironment } from '../../../shared/types.ts';
import type { StepVisual } from '../../../shared/visual.ts';
import { ApiError, approveBaseline, artifactUrl } from '../../api/client';
import { Notice } from '../../components/Notice';
import { buttonPrimary, buttonSecondary, controlClass } from '../../components/styles';
import { formatDateTime } from '../../data/format';

/**
 * The review step before a baseline is approved. It shows exactly what will become the
 * reference, and whether it creates the first baseline or replaces the active one. Nothing is
 * approved until the button here is pressed; no run, comparison or pass approves anything.
 */
export function ApprovalReview({
  runId,
  step,
  projectName,
  journeyName,
  viewport,
  environment,
  onApproved,
  onCancel,
}: {
  runId: string;
  step: StepVisual;
  projectName: string;
  journeyName: string;
  viewport: string;
  environment: CaptureEnvironment | undefined;
  onApproved: () => void;
  onCancel: () => void;
}) {
  const noteId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  // The button that opened this review is replaced by it, so move focus here (not to <body>).
  useEffect(() => {
    sectionRef.current?.focus();
  }, []);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = step.activeBaseline;
  const artifactId = step.artifactId;
  if (!artifactId) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await approveBaseline({
        runId,
        stepId: step.stepId,
        artifactId,
        expectedActiveVersionId: active?.id ?? null,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      onApproved();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'The baseline could not be saved. Try again.',
      );
      setBusy(false);
    }
  };

  const env = environment;
  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={`Review step ${step.position} before approving it as a baseline`}
      className="mt-3 space-y-3 rounded-card border border-accent/40 bg-accent-soft/40 p-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-accent"
    >
      <h4 className="font-semibold">Approve step {step.position} as a baseline?</h4>
      <p>
        {active ? (
          <>
            This <strong>replaces baseline v{active.version}</strong> (approved{' '}
            <time dateTime={active.approvedAt}>{formatDateTime(active.approvedAt)}</time>
            ). Version {active.version} and its image are kept, and earlier comparisons
            still show it.
          </>
        ) : (
          <>
            This creates the <strong>first baseline</strong> for this step. Later runs of
            the same journey will be compared with it.
          </>
        )}
      </p>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        <div>
          <dt className="text-muted">Project</dt>
          <dd>{projectName}</dd>
        </div>
        <div>
          <dt className="text-muted">Journey</dt>
          <dd>{journeyName}</dd>
        </div>
        <div>
          <dt className="text-muted">Step</dt>
          <dd>
            {step.position} ({step.stepType})
          </dd>
        </div>
        <div>
          <dt className="text-muted">Viewport</dt>
          <dd>
            {env
              ? `${viewport} ${env.viewport.width}×${env.viewport.height} CSS px, scale ${env.deviceScaleFactor}`
              : viewport}
          </dd>
        </div>
        {env ? (
          <div className="sm:col-span-2">
            <dt className="text-muted">Capture conditions</dt>
            <dd>
              {env.browserName} {env.browserVersion} · {env.os} · {env.locale} ·{' '}
              {env.timezoneId} · {env.colorScheme} colour scheme · animations{' '}
              {env.settings.animations}, caret {env.settings.caret}
            </dd>
          </div>
        ) : null}
      </dl>
      <figure>
        <a
          href={artifactUrl(artifactId)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block max-w-full"
        >
          <img
            src={artifactUrl(artifactId)}
            alt={`Candidate screenshot after step ${step.position}, proposed as the baseline`}
            className="block h-auto max-h-80 w-auto max-w-full rounded-card border border-border-strong bg-canvas object-contain"
          />
          <span className="sr-only"> (opens the original image in a new tab)</span>
        </a>
        <figcaption className="mt-1 text-xs text-muted">
          The screenshot that will become the baseline. Only approve it if it shows what
          the page should look like.
        </figcaption>
      </figure>
      <div>
        <label htmlFor={noteId} className="mb-1 block font-medium">
          Note (optional)
        </label>
        <textarea
          id={noteId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          className={controlClass}
        />
        <p className="mt-1 text-xs text-muted">
          Saved with the baseline. JourneyLedger has no accounts, so it records when the
          baseline was approved but not who approved it.
        </p>
      </div>
      {error ? (
        <Notice tone="error" title="Not approved">
          <p>{error}</p>
        </Notice>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          className={buttonPrimary}
        >
          {busy
            ? 'Approving…'
            : active
              ? 'Approve as new baseline version'
              : 'Approve as baseline'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className={buttonSecondary}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}

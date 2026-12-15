import { useCallback, useEffect, useRef, useState } from 'react';
import type { TestRun } from '../../../shared/types.ts';
import type { RunVisual, StepVisual } from '../../../shared/visual.ts';
import { ApiError, compareRun, getRunVisual } from '../../api/client';
import { Notice } from '../../components/Notice';
import { buttonPrimary, buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';
import { ApprovalReview } from './ApprovalReview';
import {
  coverageLine,
  functionalPhrase,
  formatPercent,
  VisualBadge,
  visualPhrase,
} from './labels';

type Loaded =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; visual: RunVisual };

/**
 * Visual review on the run details page. The functional result of the run is shown first and is
 * never changed by anything here; the visual result is a separate line with its own coverage.
 */
export function VisualSection({ run }: { run: TestRun }) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (run.status === 'running') return;
    let cancelled = false;
    getRunVisual(run.id).then(
      (visual) => {
        if (!cancelled) setLoaded({ status: 'ready', visual });
      },
      (e: unknown) => {
        if (!cancelled) {
          setLoaded({
            status: 'error',
            message:
              e instanceof ApiError ? e.message : 'Could not load the visual state.',
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [run.id, run.status, tick]);

  if (run.status === 'running') return null;

  const compare = async (stepId?: string) => {
    setBusy(true);
    setProblem(null);
    setMessage(null);
    try {
      const { results } = await compareRun(run.id, stepId);
      const compared = results.filter((r) => r.kind === 'compared').length;
      setMessage(
        compared === 0
          ? 'Nothing could be compared. See the reasons beside each step.'
          : `${compared} comparison${compared === 1 ? '' : 's'} saved.`,
      );
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'The comparison could not be run.');
    }
    reload();
    setBusy(false);
  };

  return (
    <section aria-labelledby="visual-heading" className="space-y-3">
      <h2 id="visual-heading" tabIndex={-1} className="text-base font-semibold">
        Visual comparison
      </h2>
      {loaded.status === 'loading' ? (
        <p role="status" className="text-sm text-muted">
          Loading visual state…
        </p>
      ) : loaded.status === 'error' ? (
        <Notice tone="error" title="Could not load the visual state">
          <p>{loaded.message}</p>
        </Notice>
      ) : loaded.visual.steps.length === 0 ? (
        <p className="text-sm text-muted">
          This run has no passed steps with screenshots, so there is nothing to review or
          compare.
        </p>
      ) : (
        <Body
          run={run}
          visual={loaded.visual}
          reviewing={reviewing}
          setReviewing={setReviewing}
          busy={busy}
          compare={compare}
          onApproved={() => {
            setReviewing(null);
            setMessage('Baseline approved.');
            reload();
          }}
        />
      )}
      {message ? (
        <p role="status" className="text-sm font-medium text-pass">
          {message}
        </p>
      ) : null}
      {problem ? (
        <Notice tone="error" title="Comparison failed to start">
          <p>{problem}</p>
        </Notice>
      ) : null}
    </section>
  );
}

const reviewTriggerId = (stepId: string) => `review-trigger-${stepId}`;

function Body({
  run,
  visual,
  reviewing,
  setReviewing,
  busy,
  compare,
  onApproved,
}: {
  run: TestRun;
  visual: RunVisual;
  reviewing: string | null;
  setReviewing: (id: string | null) => void;
  busy: boolean;
  compare: (stepId?: string) => Promise<void>;
  onApproved: () => void;
}) {
  const canCompareAny = visual.steps.some((s) => s.canCompare);
  // When a review closes, put keyboard focus back on the button that opened it.
  const lastReviewed = useRef<string | null>(null);
  useEffect(() => {
    if (reviewing !== null) {
      lastReviewed.current = reviewing;
      return;
    }
    const id = lastReviewed.current;
    if (id === null) return;
    lastReviewed.current = null;
    const trigger = document.getElementById(reviewTriggerId(id));
    // After an approval the step may no longer offer the button: fall back to the section heading.
    (trigger ?? document.getElementById('visual-heading'))?.focus();
  }, [reviewing]);
  return (
    <>
      <p className="text-sm font-medium">
        {functionalPhrase(run.status)} · {visualPhrase(visual.summary)}
      </p>
      <p className="text-xs text-muted">{coverageLine(visual.summary)}</p>
      <p className="text-xs text-muted">
        A visual change means the screenshot differs from the approved baseline. It is not
        necessarily a bug: it may be an intended change you can approve as a new baseline.
        Unreviewed screenshots have not been checked at all.
      </p>
      <div>
        <button
          type="button"
          disabled={busy || !canCompareAny}
          aria-describedby={canCompareAny ? undefined : 'compare-unavailable'}
          onClick={() => void compare()}
          className={buttonPrimary}
        >
          {busy ? 'Comparing…' : 'Compare run with baselines'}
        </button>
        {canCompareAny ? null : (
          <p id="compare-unavailable" className="mt-2 text-xs text-muted">
            Nothing to compare yet. A step can be compared once a screenshot from an
            earlier run has been approved as its baseline: approve one below, then run the
            journey again.
          </p>
        )}
      </div>
      <ul className="space-y-3">
        {visual.steps.map((step) => (
          <li
            key={step.stepId}
            className="rounded-card border border-border bg-surface p-4"
          >
            <Row
              run={run}
              step={step}
              busy={busy}
              compare={compare}
              reviewing={reviewing === step.stepId}
              startReview={() => setReviewing(step.stepId)}
            />
            {reviewing === step.stepId ? (
              <ApprovalReview
                runId={run.id}
                step={step}
                projectName={run.project.name}
                journeyName={run.journey.name}
                viewport={run.viewport}
                environment={run.evidence?.environment}
                onApproved={onApproved}
                onCancel={() => setReviewing(null)}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function Row({
  step,
  busy,
  compare,
  reviewing,
  startReview,
}: {
  run: TestRun;
  step: StepVisual;
  busy: boolean;
  compare: (stepId?: string) => Promise<void>;
  reviewing: boolean;
  startReview: () => void;
}) {
  const cmp = step.latestComparison;
  const baseline = step.activeBaseline;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          <span className="text-muted">Step {step.position} · </span>
          screenshot after step
        </h3>
        <VisualBadge state={step.state} />
      </div>
      {step.reason ? <p className="text-muted">{step.reason}</p> : null}
      {baseline ? (
        <p className="text-muted">
          Active baseline: v{baseline.version}, approved{' '}
          <time dateTime={baseline.approvedAt}>
            {formatDateTime(baseline.approvedAt)}
          </time>
          .
        </p>
      ) : null}
      {cmp && cmp.status !== 'error' && cmp.status !== 'incompatible' ? (
        <p className="text-muted">
          Compared with baseline v{cmp.baseline.version}: {cmp.differingPixels} of{' '}
          {cmp.totalPixels} pixels differ ({formatPercent(cmp.differencePercent ?? 0)}).
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {step.canApprove && !reviewing ? (
          <button
            type="button"
            id={reviewTriggerId(step.stepId)}
            onClick={startReview}
            className={buttonSecondary}
          >
            {baseline ? 'Review to replace baseline' : 'Review to approve as baseline'}
            <span className="sr-only"> for step {step.position}</span>
          </button>
        ) : null}
        {step.canCompare ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void compare(step.stepId)}
            className={buttonSecondary}
          >
            Compare with baseline
            <span className="sr-only"> for step {step.position}</span>
          </button>
        ) : null}
        {cmp ? (
          <a href={`#/visual-changes/${cmp.id}`} className={buttonSecondary}>
            View comparison
            <span className="sr-only"> for step {step.position}</span>
          </a>
        ) : null}
      </div>
      {!step.canApprove && step.approveBlockedReason ? (
        <p className="text-xs text-muted">
          Cannot be approved: {step.approveBlockedReason}
        </p>
      ) : null}
    </div>
  );
}

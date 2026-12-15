import { useCallback } from 'react';
import type { StepResult, TestRun } from '../../../shared/types.ts';
import { summariseEvidence, VIEWPORT_SIZES } from '../../../shared/types.ts';
import { getRun } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { StatusBadge } from '../../components/StatusBadge';
import { buttonSecondary } from '../../components/styles';
import { compareHref } from '../../app/routes';
import { formatDateTime, formatDuration } from '../../data/format';
import { STEP_TYPE_LABELS } from '../journeys/stepDraft';
import { AccessibilitySection } from '../accessibility/AccessibilitySection';
import { ReportSection } from '../reports/ReportSection';
import { VisualSection } from '../visual/VisualSection';
import { EvidenceSection, evidenceNote, StepEvidence } from './Evidence';

const isRunning = (run: TestRun) => run.status === 'running';

/** Scroll to a section heading and move keyboard focus there. (Links would break the hash router.) */
function jumpTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.scrollIntoView?.({ block: 'start' });
  el.focus({ preventScroll: true });
}

const SECTION_JUMPS: readonly { id: string; label: string }[] = [
  { id: 'steps-heading', label: 'Steps' },
  { id: 'visual-heading', label: 'Visual comparison' },
  { id: 'a11y-heading', label: 'Accessibility' },
  { id: 'report-heading', label: 'Evidence report' },
];

/** What the step was asked to do, as plain text. React escapes it; nothing here is HTML. */
function StepInput({ step }: { step: StepResult }) {
  const s = step.step;
  return (
    <dl className="mt-1 space-y-0.5 text-sm">
      {s.type === 'navigate' ? (
        <div className="flex gap-2">
          <dt className="text-muted">Path</dt>
          <dd className="font-mono break-all">{s.path}</dd>
        </div>
      ) : (
        <div className="flex gap-2">
          <dt className="text-muted">Selector</dt>
          <dd className="font-mono break-all">{s.selector}</dd>
        </div>
      )}
      {s.type === 'assert-text' ? (
        <div className="flex gap-2">
          <dt className="text-muted">Expected text</dt>
          <dd className="font-mono break-all whitespace-pre-wrap">{s.expectedText}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function StepRow({ step, run }: { step: StepResult; run: TestRun }) {
  const failed = step.status === 'failed';
  return (
    <li
      className={`rounded-card border p-4 ${failed ? 'border-fail/50 bg-fail-soft/40' : 'border-border bg-surface'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          <span className="text-muted">Step {step.position} · </span>
          {STEP_TYPE_LABELS[step.step.type]}
        </h3>
        <div className="flex items-center gap-3">
          {step.durationMs !== undefined ? (
            <span className="text-xs text-muted">{formatDuration(step.durationMs)}</span>
          ) : null}
          <StatusBadge status={step.status} />
        </div>
      </div>
      <StepInput step={step} />
      {step.message ? (
        <p className={`mt-2 text-sm ${failed ? 'font-medium text-fail' : 'text-muted'}`}>
          {step.message}
        </p>
      ) : null}
      <StepEvidence run={run} step={step} />
    </li>
  );
}

function RunView({ run }: { run: TestRun }) {
  const size = VIEWPORT_SIZES[run.viewport];
  const failedStep = run.steps.find((s) => s.status === 'failed');
  // "Passed · screenshots incomplete": the result and the evidence are reported separately.
  const note = evidenceNote(summariseEvidence(run), run.status === 'running');
  return (
    <div className="space-y-6">
      <div>
        <a
          href="#/runs"
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
        >
          ← All runs
        </a>
      </div>

      <section className="rounded-card border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">
              {run.journey.name}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {run.project.name} · {run.project.baseUrl}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <StatusBadge status={run.status} />
            {note ? (
              <span className="text-xs font-medium text-sev-moderate">{note}</span>
            ) : null}
          </div>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Started</dt>
            <dd>
              <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Duration</dt>
            <dd>
              {run.durationMs === undefined
                ? 'In progress'
                : formatDuration(run.durationMs)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Viewport</dt>
            <dd>
              {run.viewport === 'mobile' ? 'Mobile' : 'Desktop'} ({size.width}×
              {size.height} px window)
            </dd>
          </div>
          <div>
            <dt className="text-muted">Browser</dt>
            <dd>Chromium, headless</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted">
          This is a viewport-sized browser window, not a real phone. The result shows the
          project and journey as they were when the run started; later edits do not change
          it.
        </p>
      </section>

      {run.status === 'running' ? (
        <Notice tone="info" title="Running">
          <p>
            This page updates by itself. You can leave it and come back from Test Runs.
          </p>
        </Notice>
      ) : null}
      {run.status === 'passed' ? (
        <Notice tone="success" title="Passed">
          <p>All {run.steps.length} steps succeeded.</p>
        </Notice>
      ) : null}
      {run.status === 'failed' && failedStep ? (
        <Notice tone="error" title={`Failed at step ${failedStep.position}`}>
          <p>{failedStep.message}</p>
        </Notice>
      ) : null}
      {run.status === 'error' || run.status === 'interrupted' ? (
        <Notice
          tone="error"
          title={
            run.status === 'interrupted'
              ? 'Interrupted'
              : 'The run could not be completed'
          }
        >
          <p>{run.error?.message}</p>
          <p className="mt-1 text-muted">
            This is not a failed assertion: the journey's steps did not get a fair test.
          </p>
        </Notice>
      ) : null}

      <nav
        aria-label="Sections of this run"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted">Jump to:</span>
        {SECTION_JUMPS.map((section) => (
          <button
            key={section.id}
            type="button"
            onClick={() => jumpTo(section.id)}
            className="min-h-11 rounded-control px-2 font-medium text-accent underline hover:text-accent-hover"
          >
            {section.label}
          </button>
        ))}
      </nav>

      <section aria-labelledby="steps-heading">
        <h2 id="steps-heading" className="mb-3 text-base font-semibold">
          Steps, in order
        </h2>
        <ol className="space-y-3">
          {run.steps.map((step) => (
            <StepRow key={step.stepId} step={step} run={run} />
          ))}
        </ol>
      </section>

      <EvidenceSection run={run} />

      <VisualSection run={run} />

      <AccessibilitySection run={run} />

      <ReportSection run={run} />

      {run.notes.length > 0 ? (
        <section aria-labelledby="notes-heading">
          <h2 id="notes-heading" className="mb-2 text-base font-semibold">
            Notes
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {run.notes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <a href={`#/journeys/${run.journeyId}`} className={buttonSecondary}>
          Open this journey
        </a>
        {run.status === 'running' ? null : (
          <a href={compareHref(run.id)} className={buttonSecondary}>
            Compare with another run
          </a>
        )}
      </div>
    </div>
  );
}

export function RunDetailPage({ id }: { id: string }) {
  const load = useCallback(() => getRun(id), [id]);
  const state = usePolledLoad(id, load, isRunning);

  if (state.status === 'loading') return <Loading what="the run" />;
  if (state.status === 'error') {
    return <LoadFailure what="the run" error={state.error} onRetry={state.retry} />;
  }
  return <RunView run={state.data} />;
}

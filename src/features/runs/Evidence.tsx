import { useState } from 'react';
import type {
  EvidenceSummary,
  ScreenshotRecord,
  StepResult,
  TestRun,
} from '../../../shared/types.ts';
import { summariseEvidence } from '../../../shared/types.ts';
import { artifactUrl } from '../../api/client';
import { Notice } from '../../components/Notice';
import { buttonSecondary } from '../../components/styles';
import { formatDateTime, formatDuration } from '../../data/format';

/**
 * Screenshot evidence on the run details page.
 *
 * A screenshot shows what the page looked like at one moment. It is NOT compared with anything:
 * the screenshots are only compared with approved baselines in the separate visual section, so nothing here says "matches".
 */

const viewportLabel = (viewport: string) =>
  viewport === 'mobile' ? 'Mobile' : 'Desktop';

/** Short text for list rows: only says something when evidence is missing or incomplete. */
export function evidenceNote(evidence: EvidenceSummary, running: boolean): string | null {
  if (running) return null;
  if (evidence.status === 'none') return 'No screenshots (older run)';
  if (evidence.status === 'incomplete') {
    return `Screenshots incomplete (${evidence.captured} of ${evidence.expected})`;
  }
  return null;
}

/** One screenshot (or one capture problem) belonging to a step. */
function ScreenshotItem({ shot, run }: { shot: ScreenshotRecord; run: TestRun }) {
  const [broken, setBroken] = useState(false);
  const step = run.steps.find((s) => s.stepId === shot.stepId);
  const label = `${shot.kind === 'failure' ? 'Failure screenshot' : 'Screenshot after step'} ${shot.position}`;
  const viewport = viewportLabel(run.viewport);

  if (shot.status !== 'captured') {
    return (
      <div className="mt-3 rounded-card border border-sev-moderate/40 bg-sev-moderate-soft/40 p-3 text-sm">
        <p className="font-medium">
          {shot.status === 'skipped' ? 'Screenshot skipped' : 'Screenshot failed'}
          {shot.kind === 'failure' ? ' (failure capture)' : ''}
        </p>
        <p className="mt-1 text-muted">{shot.reason ?? 'No reason was recorded.'}</p>
      </div>
    );
  }

  const src = artifactUrl(shot.id);
  const width = shot.width ?? 0;
  const height = shot.height ?? 0;
  return (
    <figure className="mt-3">
      <figcaption className="mb-2 text-sm">
        <span
          className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${shot.kind === 'failure' ? 'bg-fail-soft text-fail' : 'bg-idle-soft text-idle'}`}
        >
          {shot.kind === 'failure' ? 'Failure screenshot' : 'After step'}
        </span>
        <span className="text-muted">
          Captured{' '}
          <time dateTime={shot.capturedAt}>{formatDateTime(shot.capturedAt)}</time> ·{' '}
          {viewport} viewport
          {width > 0 ? ` · ${width}×${height} px` : ''}
        </span>
      </figcaption>
      {broken ? (
        <Notice tone="error" title="The image file is missing">
          <p>
            The record exists but the PNG could not be loaded from this computer's
            artifact folder. It may have been moved or deleted. The step result above is
            unaffected.
          </p>
        </Notice>
      ) : (
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block max-w-full rounded-card border border-border-strong focus-visible:outline-2"
        >
          <img
            src={src}
            alt={`${label}, ${step ? `${step.step.type} step` : 'step'}, ${viewport.toLowerCase()} viewport`}
            {...(width > 0 ? { width, height } : {})}
            loading="lazy"
            onError={() => setBroken(true)}
            className="block h-auto max-h-96 w-auto max-w-full rounded-card bg-canvas object-contain"
          />
          <span className="sr-only"> (opens the original image in a new tab)</span>
        </a>
      )}
      {broken ? null : (
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonSecondary}
          >
            Open original
            <span className="sr-only">, {label.toLowerCase()}, opens in a new tab</span>
          </a>
          <a href={artifactUrl(shot.id, true)} download className={buttonSecondary}>
            Download PNG
            <span className="sr-only">, {label.toLowerCase()}</span>
          </a>
        </div>
      )}
    </figure>
  );
}

/** The evidence attached to one step: its screenshot, or the reason there is none. */
export function StepEvidence({ run, step }: { run: TestRun; step: StepResult }) {
  const shots = run.evidence?.screenshots.filter((s) => s.stepId === step.stepId) ?? [];
  if (shots.length === 0) {
    if (!run.evidence) return null; // older run: explained once, in the evidence section
    if (step.status === 'skipped' || step.status === 'pending') return null;
    if (step.status === 'running') return null;
    return (
      <p className="mt-3 text-sm text-muted">
        No screenshot was recorded for this step
        {run.status === 'error' || run.status === 'interrupted'
          ? ' because the run did not finish normally.'
          : '.'}
      </p>
    );
  }
  return (
    <>
      {shots.map((shot) => (
        <ScreenshotItem key={shot.id} shot={shot} run={run} />
      ))}
    </>
  );
}

function Row({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-mono break-words">{value ?? 'Not recorded'}</dd>
    </div>
  );
}

/** Completeness of the screenshots, kept apart from the journey result above it. */
export function EvidenceSection({ run }: { run: TestRun }) {
  const summary = summariseEvidence(run);
  const running = run.status === 'running';
  const env = run.evidence?.environment;
  const settings = env?.settings;

  let headline: string;
  if (summary.status === 'none') {
    headline = 'Screenshots were not captured for this run.';
  } else if (running) {
    headline = `Screenshots appear here as each step finishes (${summary.captured} so far).`;
  } else if (summary.expected === 0) {
    headline = 'No steps were executed, so there are no screenshots.';
  } else if (summary.status === 'complete') {
    headline = `Screenshots complete: ${summary.captured} of ${summary.expected} executed steps.`;
  } else {
    headline = `Screenshots incomplete: ${summary.captured} of ${summary.expected} executed steps.`;
  }

  return (
    <section aria-labelledby="evidence-heading" className="space-y-3">
      <h2 id="evidence-heading" className="text-base font-semibold">
        Screenshot evidence
      </h2>
      <p
        className={`text-sm ${summary.status === 'incomplete' && !running ? 'font-medium text-sev-moderate' : ''}`}
      >
        {headline}
      </p>
      <p className="text-xs text-muted">
        This is what the page looked like. A screenshot is compared with a baseline only
        after you approve one and run a comparison (see Visual comparison below). The
        journey result above does not depend on the screenshots, and the screenshots do
        not prove the page is correct.
      </p>

      {env && settings ? (
        <details className="rounded-card border border-border bg-surface p-4 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">
            Capture settings and environment
          </summary>
          <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <Row
              label="Viewport"
              value={`${viewportLabel(env.viewport.name)} ${env.viewport.width}×${env.viewport.height} CSS px`}
            />
            <Row label="Device scale factor" value={String(env.deviceScaleFactor)} />
            <Row
              label="Format and area"
              value={`${settings.format.toUpperCase()}, ${settings.scope} only (not the full page)`}
            />
            <Row
              label="Image scale"
              value={`${settings.scale} (one image pixel per CSS pixel)`}
            />
            <Row label="Text caret" value={settings.caret} />
            <Row label="Animations" value={`${settings.animations} (left running)`} />
            <Row label="Capture time limit" value={formatDuration(settings.timeoutMs)} />
            <Row
              label="Browser"
              value={`${env.browserName}${env.browserVersion ? ` ${env.browserVersion}` : ''}`}
            />
            <Row label="Playwright" value={env.playwrightVersion} />
            <Row label="Operating system" value={env.os} />
            <Row label="Locale" value={env.locale} />
            <Row label="Time zone" value={env.timezoneId} />
            <Row label="Colour scheme" value={env.colorScheme} />
            <Row label="JourneyLedger revision" value={env.journeyLedgerRevision} />
            <Row label="Tested application revision" value="Unknown" />
          </dl>
          <p className="mt-3 text-xs text-muted">
            Recorded from this run. Images made on another computer or browser version may
            differ slightly (fonts, rendering); they are not guaranteed to be identical.
          </p>
        </details>
      ) : null}
    </section>
  );
}

import { useMemo, useState, type ReactNode } from 'react';
import type { ScanCounts } from '../../../../shared/accessibility.ts';
import {
  compareRuns,
  evidenceForStep,
  OUTCOME_LABELS,
  outcomeOf,
  outcomeSentence,
  type Agreement,
  type CountDelta,
  type RunFacts,
  type ScanFacts,
  type StepKind,
  type StepOutcome,
  type StepRow,
} from '../../../../shared/runComparison.ts';
import type { ScreenshotRecord, TestRun } from '../../../../shared/types.ts';
import { artifactUrl } from '../../../api/client';
import { Icon, type IconName } from '../../../components/Icon';
import { Notice } from '../../../components/Notice';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDateTime, formatDuration } from '../../../data/format';
import { ScanBadge } from '../../accessibility/labels';

/**
 * The comparison itself. It is given two saved runs and shows what they recorded. It has no
 * buttons that change anything: its links only open other read-only pages or saved images.
 */

const OUTCOME_STYLES: Record<StepOutcome, { icon: IconName; classes: string }> = {
  passed: { icon: 'check', classes: 'bg-pass-soft text-pass' },
  failed: { icon: 'close', classes: 'bg-fail-soft text-fail' },
  skipped: { icon: 'dash', classes: 'bg-idle-soft text-idle' },
  'not-reached': { icon: 'dash', classes: 'bg-idle-soft text-idle' },
  unavailable: { icon: 'alert', classes: 'bg-sev-moderate-soft text-sev-moderate' },
  absent: {
    icon: 'dash',
    classes: 'border border-dashed border-border-strong text-muted',
  },
};

function OutcomeBadge({ outcome }: { outcome: StepOutcome }) {
  const { icon, classes } = OUTCOME_STYLES[outcome];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${classes}`}
    >
      <Icon name={icon} className="size-3.5" />
      {OUTCOME_LABELS[outcome]}
    </span>
  );
}

const KIND_LABELS: Record<StepKind, string> = {
  matching: 'Same step',
  changed: 'Step definition changed',
  reordered: 'Moved to another position',
  'only-a': 'Only in Run A',
  'only-b': 'Only in Run B',
};

const AGREEMENT_WORDS: Record<Agreement, string> = {
  same: 'Same',
  different: 'Different',
  unknown: 'Unknown',
};

const viewportWord = (v: string) => (v === 'mobile' ? 'Mobile' : 'Desktop');

// ------------------------------------------------------------------------------- run cards

function RunCard({
  label,
  facts,
  runId,
}: {
  label: 'A' | 'B';
  facts: RunFacts;
  runId: string;
}) {
  return (
    <section
      aria-labelledby={`run-${label}-heading`}
      className="min-w-0 rounded-card border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`run-${label}-heading`} className="text-base font-semibold">
          Run {label}
        </h3>
        <StatusBadge status={facts.status} />
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div>
          <dt className="text-muted">Run id</dt>
          <dd className="font-mono break-all">{facts.id}</dd>
        </div>
        <div>
          <dt className="text-muted">Started</dt>
          <dd>
            <time dateTime={facts.startedAt}>{formatDateTime(facts.startedAt)}</time>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Viewport</dt>
          <dd>
            {viewportWord(facts.viewport)} ({facts.viewportSize.width}×
            {facts.viewportSize.height} px window)
          </dd>
        </div>
        <div>
          <dt className="text-muted">Steps</dt>
          <dd>
            {facts.passedSteps} passed, {facts.failedSteps} failed, {facts.skippedSteps}{' '}
            skipped, {facts.notReachedSteps} not reached (of {facts.stepCount})
          </dd>
        </div>
        <div>
          <dt className="text-muted">Recorded duration</dt>
          <dd>
            {facts.durationMs === null
              ? 'Not recorded'
              : formatDuration(facts.durationMs)}
          </dd>
        </div>
      </dl>
      {facts.error ? (
        <p className="mt-2 text-sm text-fail">
          {facts.status === 'interrupted' ? 'Interrupted' : 'Run error'}:{' '}
          {facts.error.message}
        </p>
      ) : null}
      <a
        href={`#/runs/${runId}`}
        className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
      >
        Open Run {label} details
        <span className="sr-only">
          , including its comparison with its own approved baseline, if any
        </span>
      </a>
    </section>
  );
}

// -------------------------------------------------------------------- interpretation notes

function AgreementLine({
  title,
  agreement,
  children,
}: {
  title: string;
  agreement: Agreement;
  children: ReactNode;
}) {
  return (
    <li className="rounded-card border border-border bg-surface p-4 text-sm">
      <p className="font-semibold">
        {title}: <span>{AGREEMENT_WORDS[agreement]}</span>
      </p>
      <div className="mt-1 text-muted">{children}</div>
    </li>
  );
}

function Interpretation({ cmp }: { cmp: ReturnType<typeof compareRuns> }) {
  const { definition, context } = cmp;
  const shown = context.fields;
  return (
    <section aria-labelledby="interpret-heading" className="space-y-3">
      <h2 id="interpret-heading" className="text-base font-semibold">
        Can these runs be read side by side?
      </h2>
      <ul className="space-y-2">
        <AgreementLine
          title="Journey definition (what the browser was told to do)"
          agreement={definition.execution}
        >
          {definition.execution === 'same' ? (
            <p>
              Both runs saved the same address, viewport and step actions in the same
              order.
            </p>
          ) : (
            <ul className="list-disc space-y-1 pl-5">
              {definition.differences.map((d) => (
                <li key={d}>{d}</li>
              ))}
              <li>See the step list below for each step that differs.</li>
            </ul>
          )}
          {definition.informational.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {definition.informational.map((d) => (
                <li key={d}>{d} (does not change what the browser does)</li>
              ))}
            </ul>
          ) : null}
        </AgreementLine>
        <AgreementLine
          title="Capture and browser context (affects how screenshots look)"
          agreement={context.screenshots}
        >
          {context.screenshots === 'same' ? (
            <p>The recorded context matches for every field that affects screenshots.</p>
          ) : context.screenshots === 'different' ? (
            <p>
              Some recorded context differs (see the details). Screenshots may look
              different for reasons unrelated to the page, such as browser version or
              fonts.
            </p>
          ) : (
            <p>
              Some context was not recorded in one or both runs, so it cannot be said to
              match. This is common for older runs.
            </p>
          )}
        </AgreementLine>
        <li className="rounded-card border border-border bg-surface p-4 text-sm">
          <p className="font-semibold">Tested application version: Not recorded</p>
          <p className="mt-1 text-muted">
            JourneyLedger does not know which version of the tested application each run
            used. A changed application is a normal reason to compare runs; nothing here
            says whether it changed.
          </p>
        </li>
      </ul>
      <details className="rounded-card border border-border bg-surface p-4 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">
          Recorded context and fingerprints
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left">
            <caption className="sr-only">Recorded context for Run A and Run B</caption>
            <thead>
              <tr className="text-muted">
                <th scope="col" className="py-1 pr-3 font-medium">
                  Field
                </th>
                <th scope="col" className="py-1 pr-3 font-medium">
                  Run A
                </th>
                <th scope="col" className="py-1 pr-3 font-medium">
                  Run B
                </th>
                <th scope="col" className="py-1 font-medium">
                  Agreement
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.key} className="border-t border-border align-top">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {f.label}
                  </th>
                  <td className="py-1 pr-3 font-mono break-words">
                    {f.a ?? 'Not recorded'}
                  </td>
                  <td className="py-1 pr-3 font-mono break-words">
                    {f.b ?? 'Not recorded'}
                  </td>
                  <td className="py-1">{AGREEMENT_WORDS[f.agreement]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-muted">
          Definition fingerprint (the same text used to match approved baselines; step
          ids, names and times are not part of it):
        </p>
        <p className="mt-1 font-mono text-xs break-all">Run A: {definition.canonicalA}</p>
        <p className="mt-1 font-mono text-xs break-all">Run B: {definition.canonicalB}</p>
      </details>
    </section>
  );
}

// ------------------------------------------------------------------------------------ steps

function StepList({
  rows,
  selectedId,
  onSelect,
}: {
  rows: StepRow[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ol className="space-y-2">
      {rows.map((row) => {
        const selected = row.stepId === selectedId;
        return (
          <li key={row.stepId}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(row.stepId)}
              className={`block min-h-11 w-full rounded-card border p-3 text-left text-sm focus-visible:outline-2 sm:p-4 ${selected ? 'border-accent bg-accent-soft/40' : row.outcomesDiffer ? 'border-sev-moderate/60 bg-surface' : 'border-border bg-surface'} hover:bg-canvas`}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                  <span className="text-muted">
                    {row.positionA !== null ? `A step ${row.positionA}` : 'Not in A'}
                    {' · '}
                    {row.positionB !== null ? `B step ${row.positionB}` : 'Not in B'}
                    {' · '}
                  </span>
                  {row.label}
                </span>
                <span className="text-xs font-medium text-muted">
                  {KIND_LABELS[row.kind]}
                </span>
              </span>
              <span className="mt-2 grid gap-2 sm:grid-cols-2">
                <span className="flex items-center gap-2">
                  <span className="text-xs font-semibold">Run A</span>
                  <OutcomeBadge outcome={row.aOutcome} />
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-xs font-semibold">Run B</span>
                  <OutcomeBadge outcome={row.bOutcome} />
                </span>
              </span>
              <span className="mt-2 block font-medium">{outcomeSentence(row)}</span>
              {row.definitionChanges.map((c) => (
                <span key={c} className="mt-1 block text-muted">
                  {c}
                </span>
              ))}
              {row.cautionDefinitionChanged ? (
                <span className="mt-1 block text-sev-moderate">
                  The step was defined differently, so these outcomes are not like for
                  like.
                </span>
              ) : null}
              {[row.a, row.b].map((s, i) =>
                s?.status === 'failed' && s.message ? (
                  <span key={i} className="mt-1 block text-fail">
                    Run {i === 0 ? 'A' : 'B'} failure: {s.message}
                  </span>
                ) : null,
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------------------------ screenshots

function Shot({ shot, label }: { shot: ScreenshotRecord; label: string }) {
  const [broken, setBroken] = useState(false);
  if (shot.status !== 'captured') {
    return (
      <p className="rounded-card border border-sev-moderate/40 bg-sev-moderate-soft/40 p-3 text-sm">
        <span className="font-medium">
          {shot.status === 'skipped' ? 'Screenshot skipped' : 'Screenshot failed'}
          {shot.kind === 'failure' ? ' (failure capture)' : ''}.
        </span>{' '}
        <span className="text-muted">{shot.reason ?? 'No reason was recorded.'}</span>
      </p>
    );
  }
  const src = artifactUrl(shot.id);
  const width = shot.width ?? 0;
  const height = shot.height ?? 0;
  return (
    <figure>
      <figcaption className="mb-2 text-sm">
        <span
          className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${shot.kind === 'failure' ? 'bg-fail-soft text-fail' : 'bg-idle-soft text-idle'}`}
        >
          {shot.kind === 'failure' ? 'Failure screenshot' : 'After step'}
        </span>
        <span className="text-muted">
          Captured{' '}
          <time dateTime={shot.capturedAt}>{formatDateTime(shot.capturedAt)}</time>
          {width > 0 ? ` · ${width}×${height} px` : ' · size not recorded'}
        </span>
      </figcaption>
      {broken ? (
        <Notice tone="error" title="The image file is missing">
          <p>
            The record exists but the image could not be loaded from this computer. No
            other image is shown in its place.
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
            alt={`${label}, ${shot.kind === 'failure' ? 'failure screenshot' : 'screenshot after the step'}`}
            {...(width > 0 ? { width, height } : {})}
            loading="lazy"
            onError={() => setBroken(true)}
            className="block h-auto max-h-96 w-auto max-w-full rounded-card bg-canvas object-contain"
          />
          <span className="sr-only"> (opens the original image in a new tab)</span>
        </a>
      )}
      {broken ? null : (
        <p className="mt-2 text-sm">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-accent underline"
          >
            Open original image
            <span className="sr-only"> for {label}, opens in a new tab</span>
          </a>
        </p>
      )}
    </figure>
  );
}

function ShotPane({ side, run, row }: { side: 'A' | 'B'; run: TestRun; row: StepRow }) {
  const step = side === 'A' ? row.a : row.b;
  const label = `Run ${side}, step ${step?.position ?? ''}`.trim();
  let content: ReactNode;
  if (step === null) {
    content = (
      <p className="text-sm text-muted">
        This step is not present in Run {side}, so it has no screenshot.
      </p>
    );
  } else {
    const evidence = evidenceForStep(run, step.stepId);
    if (evidence.state === 'no-evidence-record') {
      content = (
        <p className="text-sm text-muted">
          Run {side} has no screenshot record (an older run, saved before screenshots
          existed).
        </p>
      );
    } else if (evidence.state === 'none-recorded') {
      content = (
        <p className="text-sm text-muted">
          No screenshot was recorded for this step in Run {side}
          {step.status === 'skipped' || step.status === 'pending'
            ? ', which is expected because the step did not run'
            : ''}
          .
        </p>
      );
    } else {
      content = (
        <div className="space-y-4">
          {evidence.records.map((shot) => (
            <Shot key={shot.id} shot={shot} label={label} />
          ))}
        </div>
      );
    }
  }
  return (
    <div className="min-w-0 rounded-card border border-border bg-surface p-4">
      <h4 className="mb-2 text-sm font-semibold">
        Run {side}
        {step ? ` · step ${step.position}` : ''}
      </h4>
      {content}
    </div>
  );
}

// ------------------------------------------------------------------------------ accessibility

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

function ScanColumn({
  side,
  facts,
  runId,
  counts,
}: {
  side: 'A' | 'B';
  facts: ScanFacts;
  runId: string;
  counts: ScanCounts | null;
}) {
  return (
    <div className="min-w-0 rounded-card border border-border bg-surface p-4 text-sm">
      <h4 className="mb-2 font-semibold">Run {side}</h4>
      {facts.state === 'not-scanned' ? (
        <p>
          <span className="font-medium">Not scanned.</span> No accessibility scan was
          requested for this run, so there is no result. That is not the same as zero
          findings.
        </p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2">
            {facts.status ? <ScanBadge status={facts.status} /> : null}
          </p>
          {facts.state !== 'completed' ? (
            <p className="mt-2 text-muted">
              {facts.reason ?? 'There is no completed result, so no counts are shown.'}
            </p>
          ) : counts ? (
            <dl className="mt-2 space-y-1">
              <div>
                <dt className="text-muted">Rules with reported violations</dt>
                <dd>{counts.violationRules}</dd>
              </div>
              <div>
                <dt className="text-muted">
                  Recorded violation entries (elements, one per rule)
                </dt>
                <dd>{counts.violationNodeEntries}</dd>
              </div>
              <div>
                <dt className="text-muted">
                  Checks needing review (kept separate from violations)
                </dt>
                <dd>
                  {plural(counts.needsReviewRules, 'rule')},{' '}
                  {plural(counts.needsReviewNodeEntries, 'entry', 'entries')}
                </dd>
              </div>
              {counts.omittedNodeEntries > 0 ? (
                <div>
                  <dt className="text-muted">
                    Entries the engine reported but this record does not keep
                  </dt>
                  <dd>{counts.omittedNodeEntries} (the stored lists are incomplete)</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          {facts.engine ? (
            <p className="mt-2 text-xs text-muted">
              {facts.engine} · {facts.profileId}
            </p>
          ) : null}
        </>
      )}
      {facts.state !== 'not-scanned' ? (
        <a
          href={`#/accessibility/${runId}`}
          className="mt-2 inline-flex min-h-11 items-center font-medium text-accent underline"
        >
          See Run {side}&apos;s full findings
        </a>
      ) : null}
    </div>
  );
}

function deltaWords(d: CountDelta): string {
  if (d.difference === 0) return 'the same in both';
  return `${Math.abs(d.difference)} ${d.difference > 0 ? 'higher' : 'lower'} in Run B`;
}

function AccessibilityComparison({
  cmp,
  runA,
  runB,
}: {
  cmp: ReturnType<typeof compareRuns>;
  runA: TestRun;
  runB: TestRun;
}) {
  const acc = cmp.accessibility;
  return (
    <section aria-labelledby="a11y-compare-heading" className="space-y-3">
      <h2 id="a11y-compare-heading" className="text-base font-semibold">
        Accessibility results
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <ScanColumn side="A" facts={acc.a} runId={runA.id} counts={acc.a.counts} />
        <ScanColumn side="B" facts={acc.b} runId={runB.id} counts={acc.b.counts} />
      </div>
      {acc.comparable ? (
        <div className="rounded-card border border-border bg-surface p-4 text-sm">
          <p className="font-semibold">Recorded counts, compared</p>
          <ul className="mt-2 space-y-1">
            {acc.deltas.map((d) => (
              <li key={d.label}>
                {d.label}: {d.a} in Run A, {d.b} in Run B ({deltaWords(d)})
              </li>
            ))}
          </ul>
          {acc.reasons.map((r) => (
            <p key={r} className="mt-2 text-muted">
              {r}
            </p>
          ))}
        </div>
      ) : (
        <Notice tone="info" title="Counts are shown separately, not compared">
          <ul className="list-disc space-y-1 pl-5">
            {acc.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Notice>
      )}
      <p className="text-xs text-muted">
        A scan is an automated check of one page state, not an accessibility audit. A
        count that is lower or higher is not evidence that anything was fixed or newly
        broken: the same rule can appear for different elements, and different rules for
        the same one.
      </p>
    </section>
  );
}

// ------------------------------------------------------------------------------------- view

export function RunComparisonView({ runA, runB }: { runA: TestRun; runB: TestRun }) {
  const cmp = useMemo(() => compareRuns(runA, runB), [runA, runB]);
  const rows = cmp.steps.reliable ? cmp.steps.rows : [];
  // Default: the first step whose recorded outcomes differ, else the first failed step, else the first.
  const defaultId =
    rows.find((r) => r.outcomesDiffer)?.stepId ??
    rows.find((r) => r.aOutcome === 'failed' || r.bOutcome === 'failed')?.stepId ??
    rows[0]?.stepId ??
    '';
  const [picked, setPicked] = useState<string | null>(null);
  const selectedId =
    picked !== null && rows.some((r) => r.stepId === picked) ? picked : defaultId;
  const selected = rows.find((r) => r.stepId === selectedId);
  const differing = rows.filter((r) => r.outcomesDiffer).length;

  return (
    <div className="space-y-8">
      <section aria-labelledby="summary-heading" className="space-y-3">
        <h2 id="summary-heading" className="text-base font-semibold">
          What happened in each run
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <RunCard label="A" facts={cmp.a} runId={runA.id} />
          <RunCard label="B" facts={cmp.b} runId={runB.id} />
        </div>
        <p className="text-xs text-muted">
          Durations are what each run recorded. One pair of runs cannot show whether the
          journey became faster or slower.
        </p>
      </section>

      <Interpretation cmp={cmp} />

      <section aria-labelledby="steps-compare-heading" className="space-y-3">
        <h2 id="steps-compare-heading" className="text-base font-semibold">
          Step outcomes
        </h2>
        {cmp.steps.reliable ? (
          <>
            <p className="text-sm" role="status">
              {differing === 0
                ? 'Every step present in both runs has the same recorded outcome.'
                : `${plural(differing, 'step')} ${differing === 1 ? 'has' : 'have'} a different recorded outcome.`}{' '}
              <span className="text-muted">
                This shows that outcomes differ, not why. Choose a step to see its
                screenshots.
              </span>
            </p>
            <StepList rows={rows} selectedId={selectedId} onSelect={setPicked} />
          </>
        ) : (
          <>
            <Notice tone="error" title="Steps cannot be aligned">
              <p>{cmp.steps.reason}</p>
              <p className="mt-1">The recorded step lists are shown separately below.</p>
            </Notice>
            <div className="grid gap-3 md:grid-cols-2">
              {(
                [
                  ['A', runA],
                  ['B', runB],
                ] as const
              ).map(([side, run]) => (
                <div
                  key={side}
                  className="rounded-card border border-border bg-surface p-4 text-sm"
                >
                  <h3 className="font-semibold">Run {side}</h3>
                  <ol className="mt-2 space-y-1">
                    {run.steps.map((s) => (
                      <li key={`${s.position}`}>
                        {s.position}. {OUTCOME_LABELS[outcomeOf(s)]}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {selected ? (
        <section aria-labelledby="shots-heading" className="space-y-3">
          <h2 id="shots-heading" className="text-base font-semibold">
            Screenshots for the selected step
          </h2>
          <p className="text-sm text-muted [overflow-wrap:anywhere]">{selected.label}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ShotPane key={`a-${selected.stepId}`} side="A" run={runA} row={selected} />
            <ShotPane key={`b-${selected.stepId}`} side="B" run={runB} row={selected} />
          </div>
          <p className="text-xs text-muted">
            These are the saved images of each run, shown as they are. Nothing is
            recaptured, and no difference between the two images is calculated. This is
            not a baseline comparison: a baseline is an image you explicitly approved, and
            neither Run A nor Run B is one. Each run&apos;s own comparison with its
            approved baseline is on its details page.
          </p>
        </section>
      ) : null}

      <AccessibilityComparison cmp={cmp} runA={runA} runB={runB} />
    </div>
  );
}

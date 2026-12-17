import { useState } from 'react';
import type { VisualState } from '../../../shared/visual.ts';
import { getVisualOverview } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { ContextHelp } from '../../components/ContextHelp';
import { EmptyState } from '../../components/EmptyState';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { PageToolbar } from '../../components/PageToolbar';
import { ShortId } from '../../components/ShortId';
import { StatusBadge } from '../../components/StatusBadge';
import { Tabs } from '../../components/Tabs';
import { Timestamp } from '../../components/Timestamp';
import { buttonSecondary } from '../../components/styles';
import { EvidenceThumb } from './EvidenceThumb';
import { coverageLine, formatPercent, VisualBadge, visualPhrase } from './labels';

const STATE_WORD: Record<VisualState, string> = {
  unreviewed: 'Unreviewed',
  matched: 'Matched',
  changed: 'Changed',
  incompatible: 'Incompatible',
  error: 'Unavailable',
  'not-compared': 'Not compared',
};

/**
 * Visual Changes: saved screenshots with their review state, comparisons made against approved
 * baselines, and the baselines themselves. Opening a thumbnail only opens the saved evidence;
 * nothing here approves or compares anything.
 */
export function VisualChangesPage() {
  const state = useLoad(getVisualOverview);
  const [tab, setTab] = useState('review');
  if (state.status === 'loading') return <Loading what="visual changes" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="visual changes" error={state.error} onRetry={state.retry} />
    );
  }
  const { runs, comparisons, baselines } = state.data;

  if (runs.length === 0 && baselines.length === 0) {
    return (
      <EmptyState
        title="No screenshots to review yet"
        icon="visual"
        action={{ label: 'Open Runs', href: '#/runs' }}
      >
        <p>
          Run a journey and open the run. Each step saves a screenshot there, and you can
          approve one as the baseline that later runs are compared with.
        </p>
      </EmptyState>
    );
  }

  const activeBaselines = baselines.filter((b) => b.isActive).length;

  return (
    <div className="space-y-5">
      <PageToolbar
        summary={
          <ContextHelp summary="How visual review works">
            <p>
              A screenshot becomes a baseline only when you approve it on its run page.
              Later runs of the same journey, viewport and step are compared with the
              newest baseline. Functional results and visual results are separate.
            </p>
            <p>
              This is different from Compare runs, which puts two saved runs side by side
              without any baseline.
            </p>
          </ContextHelp>
        }
      >
        <a href="#/runs" className={buttonSecondary}>
          Open runs
        </a>
      </PageToolbar>

      <Tabs
        label="Visual changes sections"
        selected={tab}
        onSelect={setTab}
        tabs={[
          { id: 'review', label: 'Screenshots to review', count: runs.length },
          { id: 'comparisons', label: 'Saved comparisons', count: comparisons.length },
          { id: 'baselines', label: 'Approved baselines', count: baselines.length },
        ]}
      >
        {tab === 'review' ? (
          runs.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
              No saved screenshots yet. Run a journey to create some.
            </p>
          ) : (
            <ul className="space-y-3">
              {runs.map((r) => {
                const shots = r.shots ?? [];
                return (
                  <li
                    key={r.runId}
                    className="rounded-card border border-border bg-surface p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
                          {r.journeyName}
                        </h2>
                        <p className="mt-0.5 text-xs text-muted">
                          {r.projectName} ·{' '}
                          {r.viewport === 'mobile' ? 'Mobile' : 'Desktop'} · run{' '}
                          <ShortId id={r.runId} /> · <Timestamp iso={r.startedAt} />
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={r.runStatus as never} />
                        <VisualBadge state={r.summary.overall} />
                      </div>
                    </div>
                    {shots.length > 0 ? (
                      <ul className="mt-3 flex gap-3 overflow-x-auto pb-1">
                        {shots.map((s) => (
                          <li key={s.artifactId}>
                            <EvidenceThumb
                              artifactId={s.artifactId}
                              href={`#/runs/${r.runId}`}
                              caption={`Step ${s.stepPosition} · ${STATE_WORD[s.state]}`}
                              label={`step ${s.stepPosition} screenshot of ${r.journeyName}`}
                            />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-2 text-sm text-muted">
                      {visualPhrase(r.summary)}. {coverageLine(r.summary)}
                    </p>
                    <p className="mt-3">
                      <a
                        href={`#/runs/${r.runId}`}
                        aria-label={`Review screenshots of ${r.journeyName}, run ${r.runId.slice(0, 8)}`}
                        className={buttonSecondary}
                      >
                        Review screenshots
                      </a>
                    </p>
                  </li>
                );
              })}
            </ul>
          )
        ) : null}

        {tab === 'comparisons' ? (
          comparisons.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
              No comparisons yet. Approve a baseline, run the journey again, and compare.
              Each comparison is saved and never rewritten.
            </p>
          ) : (
            <ul className="space-y-3">
              {comparisons.map(
                ({ comparison: c, journeyName, projectName, viewport }) => (
                  <li
                    key={c.id}
                    className="rounded-card border border-border bg-surface p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
                          <a
                            href={`#/visual-changes/${c.id}`}
                            className="underline decoration-border-strong underline-offset-2 hover:decoration-accent"
                          >
                            {journeyName}, step {c.candidate.stepPosition}
                          </a>
                        </h2>
                        <p className="mt-0.5 text-xs text-muted">
                          {projectName} · {viewport === 'mobile' ? 'Mobile' : 'Desktop'} ·
                          against baseline v{c.baseline.version} ·{' '}
                          <Timestamp iso={c.createdAt} />
                          {c.differingPixels !== undefined
                            ? ` · ${c.differingPixels} px differ (${formatPercent(c.differencePercent ?? 0)})`
                            : ''}
                        </p>
                      </div>
                      <VisualBadge state={c.status} />
                    </div>
                    <ul className="mt-3 flex gap-3 overflow-x-auto pb-1">
                      <li>
                        <EvidenceThumb
                          artifactId={c.baseline.artifactId}
                          href={`#/visual-changes/${c.id}`}
                          caption={`Baseline v${c.baseline.version}`}
                          label={`baseline v${c.baseline.version} image of ${journeyName}`}
                        />
                      </li>
                      <li>
                        <EvidenceThumb
                          artifactId={c.candidate.artifactId}
                          href={`#/visual-changes/${c.id}`}
                          caption="This run"
                          label={`screenshot compared for ${journeyName}`}
                        />
                      </li>
                    </ul>
                  </li>
                ),
              )}
            </ul>
          )
        ) : null}

        {tab === 'baselines' ? (
          baselines.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
              No baselines approved yet. Open a run, review a screenshot, and approve it
              as a baseline. Nothing is approved automatically.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">
                {activeBaselines} active. Every approved version is kept; only the newest
                approval for a step is active.
              </p>
              <ul className="grid gap-3 md:grid-cols-2">
                {baselines.map(({ baseline: b, isActive }) => (
                  <li
                    key={b.id}
                    className="flex gap-4 rounded-card border border-border bg-surface p-4"
                  >
                    <EvidenceThumb
                      artifactId={b.imageArtifactId}
                      href={`#/runs/${b.source.runId}`}
                      caption={`v${b.version}`}
                      label={`baseline v${b.version} of ${b.labels.journeyName}`}
                    />
                    <div className="min-w-0 text-sm">
                      <p className="font-medium [overflow-wrap:anywhere]">
                        {b.labels.journeyName}, step {b.labels.stepPosition}
                      </p>
                      <p className="mt-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isActive ? 'bg-pass-soft text-pass' : 'bg-idle-soft text-idle'}`}
                        >
                          {isActive ? 'Active' : 'Replaced'}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {b.labels.projectName} ·{' '}
                        {b.scope.viewport === 'mobile' ? 'Mobile' : 'Desktop'} · approved{' '}
                        <Timestamp iso={b.approvedAt} />
                        {b.note ? ` · “${b.note}”` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        ) : null}
      </Tabs>
    </div>
  );
}

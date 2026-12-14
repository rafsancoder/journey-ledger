import { useCallback, useId, useState } from 'react';
import type {
  AccessibilityScan,
  AxeImpact,
  AxeRuleFinding,
} from '../../../shared/accessibility.ts';
import { describeTarget, safeGuidanceUrl } from '../../../shared/accessibility.ts';
import type { TestRun } from '../../../shared/types.ts';
import { artifactUrl, getRun } from '../../api/client';
import { usePolledLoad } from '../../api/usePolledLoad';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { Panel } from '../../components/Panel';
import { controlClass } from '../../components/styles';
import { formatDateTime, formatDuration } from '../../data/format';
import { StatusBadge } from '../../components/StatusBadge';
import { ImpactBadge, ScanBadge } from './labels';

type ImpactFilter = 'all' | AxeImpact | 'unspecified';

const FILTER_OPTIONS: { value: ImpactFilter; label: string }[] = [
  { value: 'all', label: 'All impacts' },
  { value: 'critical', label: 'Critical' },
  { value: 'serious', label: 'Serious' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'minor', label: 'Minor' },
  { value: 'unspecified', label: 'Not specified' },
];

const matches = (rule: AxeRuleFinding, filter: ImpactFilter): boolean =>
  filter === 'all' ||
  (filter === 'unspecified' ? rule.impact === null : rule.impact === filter);

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * One rule with its elements. Everything that came from the page or the engine (selectors, HTML
 * snippets, explanations) is rendered as TEXT by React: it is never inserted as HTML, so a hostile
 * page cannot put markup or script into this screen. The rule's help link is only a link when it
 * passes `safeGuidanceUrl`.
 */
export function FindingCard({ rule }: { rule: AxeRuleFinding }) {
  const link = safeGuidanceUrl(rule.helpUrl);
  const omitted = rule.nodeEntryCount - rule.nodes.length;
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="min-w-0 text-sm font-semibold">{rule.help || rule.id}</h4>
        <ImpactBadge impact={rule.impact} />
      </div>
      <p className="mt-1 text-xs text-muted">
        Rule <code className="font-mono">{rule.id}</code>
        {rule.tags.length > 0 ? ` · ${rule.tags.join(', ')}` : ''}
      </p>
      {rule.description ? <p className="mt-2 text-sm">{rule.description}</p> : null}
      <p className="mt-2 text-sm">
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-h-11 items-center font-medium text-accent underline"
          >
            Read the rule guidance
            <span className="sr-only"> for {rule.id} (opens in a new tab)</span>
          </a>
        ) : (
          <span className="text-muted">
            No safe guidance link is available for this rule.
          </span>
        )}
      </p>
      <p className="mt-1 text-sm font-medium">
        {plural(rule.nodeEntryCount, 'affected node entry', 'affected node entries')}
      </p>
      <ul className="mt-2 space-y-3">
        {rule.nodes.map((node, index) => (
          <li key={index} className="rounded-control border border-border bg-canvas p-3">
            <p className="text-xs text-muted">
              Target
              {node.impact !== rule.impact
                ? ` · impact ${node.impact ?? 'not specified'}`
                : ''}
            </p>
            <p className="font-mono text-sm break-all">{describeTarget(node.target)}</p>
            {node.html ? (
              <>
                <p className="mt-2 text-xs text-muted">HTML snippet (shown as text)</p>
                <pre className="overflow-x-auto rounded-control bg-surface p-2 font-mono text-xs break-all whitespace-pre-wrap">
                  <code>{node.html}</code>
                </pre>
              </>
            ) : null}
            {node.failureSummary ? (
              <>
                <p className="mt-2 text-xs text-muted">What the engine reported</p>
                <pre className="overflow-x-auto font-sans text-sm whitespace-pre-wrap">
                  {node.failureSummary}
                </pre>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {omitted > 0 ? (
        <p className="mt-2 text-xs text-muted">
          {plural(omitted, 'more node entry', 'more node entries')} reported by the engine{' '}
          {omitted === 1 ? 'is' : 'are'} not stored, to keep the record small.
        </p>
      ) : null}
    </li>
  );
}

function RuleSection({
  title,
  description,
  rules,
  filter,
  emptyText,
}: {
  title: string;
  description: string;
  rules: AxeRuleFinding[];
  filter: ImpactFilter;
  emptyText: string;
}) {
  const shown = rules.filter((rule) => matches(rule, filter));
  return (
    <Panel title={`${title} (${plural(rules.length, 'rule')})`} description={description}>
      <div className="p-4 sm:p-5">
        {rules.length === 0 ? (
          <p className="text-sm text-muted">{emptyText}</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-muted">
            No {title.toLowerCase()} match this impact filter ({rules.length} hidden).
          </p>
        ) : (
          <>
            {filter !== 'all' ? (
              <p className="mb-3 text-xs text-muted">
                Showing {shown.length} of {plural(rules.length, 'rule')}.
              </p>
            ) : null}
            <ul className="space-y-3">
              {shown.map((rule) => (
                <FindingCard key={rule.id} rule={rule} />
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}

function ScanDetails({ run, scan }: { run: TestRun; scan: AccessibilityScan }) {
  const shot = scan.nearbyScreenshotId
    ? run.evidence?.screenshots.find((s) => s.id === scan.nearbyScreenshotId)
    : undefined;
  return (
    <dl className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-2 sm:p-5">
      <div>
        <dt className="text-muted">Page scanned</dt>
        <dd className="font-mono break-all">{scan.pageUrl ?? 'Not reached'}</dd>
      </div>
      <div>
        <dt className="text-muted">Checkpoint</dt>
        <dd>
          {scan.checkpoint
            ? `After the final step (step ${scan.checkpoint.position}) and its screenshot attempt`
            : 'Not reached'}
        </dd>
      </div>
      <div>
        <dt className="text-muted">Viewport</dt>
        <dd>
          {scan.viewport.name === 'mobile' ? 'Mobile' : 'Desktop'} ({scan.viewport.width}×
          {scan.viewport.height} px window)
        </dd>
      </div>
      <div>
        <dt className="text-muted">Scan started and finished</dt>
        <dd>
          {scan.startedAt ? (
            <time dateTime={scan.startedAt}>{formatDateTime(scan.startedAt)}</time>
          ) : (
            'Did not start'
          )}
          {scan.completedAt ? (
            <>
              {' → '}
              <time dateTime={scan.completedAt}>{formatDateTime(scan.completedAt)}</time>
              {scan.durationMs !== undefined
                ? ` (${formatDuration(scan.durationMs)})`
                : ''}
            </>
          ) : null}
        </dd>
      </div>
      <div>
        <dt className="text-muted">Engine</dt>
        <dd>
          axe-core {scan.engine.version} · profile {scan.profile.id}
        </dd>
      </div>
      <div>
        <dt className="text-muted">Rule tags</dt>
        <dd className="font-mono text-xs break-words">{scan.profile.tags.join(', ')}</dd>
      </div>
      <div>
        <dt className="text-muted">Scope</dt>
        <dd>
          Main document only · iframes not entered · no elements excluded · no rules
          turned off
        </dd>
      </div>
      <div>
        <dt className="text-muted">Time budget</dt>
        <dd>
          {scan.budgetMs !== undefined
            ? `${scan.budgetMs / 1000} s (configured ${scan.profile.timeBudgetMs / 1000} s)`
            : `${scan.profile.timeBudgetMs / 1000} s configured`}
        </dd>
      </div>
      {shot && shot.status === 'captured' ? (
        <div className="sm:col-span-2">
          <dt className="text-muted">Nearby screenshot</dt>
          <dd>
            <a
              href={artifactUrl(shot.id)}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-11 items-center font-medium text-accent underline"
            >
              Open the screenshot after step {shot.position}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>{' '}
            <span className="text-muted">
              captured{' '}
              <time dateTime={shot.capturedAt}>{formatDateTime(shot.capturedAt)}</time>. A
              screenshot is nearby visual context only, not the same instant as the scan.
            </span>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

function StatusNotice({ scan }: { scan: AccessibilityScan }) {
  switch (scan.status) {
    case 'running':
    case 'pending':
      return (
        <Notice tone="info" title={scan.status === 'running' ? 'Scanning' : 'Waiting'}>
          <p>This page updates by itself when the scan finishes.</p>
        </Notice>
      );
    case 'skipped':
      return (
        <Notice tone="info" title="The scan was skipped">
          <p>{scan.reason}</p>
          <p className="mt-1 text-muted">
            Nothing was checked, so this is not a result and says nothing about the page.
          </p>
        </Notice>
      );
    case 'timeout':
    case 'error':
    case 'interrupted':
      return (
        <Notice
          tone="error"
          title={
            scan.status === 'timeout'
              ? 'The scan timed out'
              : scan.status === 'error'
                ? 'The scan failed'
                : 'The scan was interrupted'
          }
        >
          <p>{scan.reason}</p>
        </Notice>
      );
    default:
      return null;
  }
}

function FindingsView({ run, scan }: { run: TestRun; scan: AccessibilityScan }) {
  const [filter, setFilter] = useState<ImpactFilter>('all');
  const filterId = useId();
  const results = scan.results;
  const counts = results?.counts;

  return (
    <div className="space-y-6">
      <div>
        <a
          href="#/accessibility"
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
        >
          ← All accessibility scans
        </a>
      </div>

      <section
        aria-labelledby="scan-heading"
        className="rounded-card border border-border bg-surface"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="scan-heading" className="text-lg font-semibold">
              {run.journey.name}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {run.project.name} ·{' '}
              <a href={`#/runs/${run.id}`} className="font-medium text-accent underline">
                Open the run
              </a>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <ScanBadge status={scan.status} />
            <span className="flex items-center gap-2 text-xs text-muted">
              Journey result: <StatusBadge status={run.status} />
            </span>
          </div>
        </div>
        <ScanDetails run={run} scan={scan} />
      </section>

      <Notice tone="info" title="What this scan covers">
        <p>
          One automated scan of the main document of the page the journey ended on.
          Earlier pages, dialogs that were not open, and the contents of iframes were not
          checked. Automated checks find only some accessibility problems; a clean scan is
          not a WCAG audit or certification, so manual review is still needed.
        </p>
      </Notice>

      <StatusNotice scan={scan} />

      {results && counts ? (
        <>
          <section aria-labelledby="counts-heading" className="space-y-2">
            <h3 id="counts-heading" className="text-base font-semibold">
              Summary of this scan
            </h3>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryTile
                label="Violations"
                value={`${plural(counts.violationRules, 'rule')}`}
                detail={`${plural(counts.violationNodeEntries, 'node entry', 'node entries')}, ${plural(counts.violationUniqueTargets, 'distinct target')}`}
              />
              <SummaryTile
                label="Needs review"
                value={`${plural(counts.needsReviewRules, 'rule')}`}
                detail={`${plural(counts.needsReviewNodeEntries, 'node entry', 'node entries')}, ${plural(counts.needsReviewUniqueTargets, 'distinct target')}`}
              />
              <SummaryTile
                label="Passed"
                value={`${plural(counts.passedRules, 'rule')}`}
                detail="within the scanned scope"
              />
              <SummaryTile
                label="Not applicable"
                value={`${plural(counts.inapplicableRules, 'rule')}`}
                detail="nothing to check in this state"
              />
            </ul>
            <p className="text-xs text-muted">
              Node entries are counted per rule: the same element can be listed under
              several rules, so entries are not unique elements.
              {counts.omittedNodeEntries > 0
                ? ` ${counts.omittedNodeEntries} node entries reported by the engine are not stored.`
                : ''}
            </p>
          </section>

          {counts.violationRules === 0 ? (
            <Notice
              tone="success"
              title="No automated violations detected in this scanned state"
            >
              <p>
                This is not a claim that the page is accessible. Check the needs-review
                items below and test with a keyboard and a screen reader.
              </p>
            </Notice>
          ) : null}

          <div className="max-w-xs">
            <label htmlFor={filterId} className="mb-1 block text-sm font-medium">
              Filter by impact
            </label>
            <select
              id={filterId}
              value={filter}
              onChange={(event) => setFilter(event.target.value as ImpactFilter)}
              className={controlClass}
            >
              {FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <RuleSection
            title="Violations"
            description="Rules the engine found failing in this state. Each lists the elements concerned."
            rules={results.violations}
            filter={filter}
            emptyText="No automated violations detected in this scanned state."
          />
          <RuleSection
            title="Needs review"
            description="The engine could not decide these automatically. A person must look: they are neither passes nor failures."
            rules={results.needsReview}
            filter={filter}
            emptyText="Nothing was flagged for human review in this scanned state."
          />

          <Panel
            title="Passed and not applicable rules"
            description="Rule names only; passes are not an assurance about the whole page."
          >
            <div className="space-y-3 p-4 text-sm sm:p-5">
              <details>
                <summary className="min-h-11 cursor-pointer py-2 font-medium">
                  {plural(results.passes.length, 'passed rule')}
                </summary>
                <ul className="list-disc pl-5 text-muted">
                  {results.passes.map((rule) => (
                    <li key={rule.id}>
                      <code className="font-mono">{rule.id}</code>
                    </li>
                  ))}
                </ul>
              </details>
              <details>
                <summary className="min-h-11 cursor-pointer py-2 font-medium">
                  {plural(results.inapplicable.length, 'not applicable rule')}
                </summary>
                <ul className="list-disc pl-5 text-muted">
                  {results.inapplicable.map((rule) => (
                    <li key={rule.id}>
                      <code className="font-mono">{rule.id}</code>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function SummaryTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-xs text-muted">{detail}</p>
    </li>
  );
}

const isUnfinished = (run: TestRun) =>
  run.status === 'running' ||
  run.accessibility?.status === 'running' ||
  run.accessibility?.status === 'pending';

/** Findings for one run's scan. Reads the saved run; it never starts a scan or a browser. */
export function FindingsPage({ id }: { id: string }) {
  const load = useCallback(() => getRun(id), [id]);
  const state = usePolledLoad(id, load, isUnfinished);
  if (state.status === 'loading') return <Loading what="the accessibility scan" />;
  if (state.status === 'error') {
    return (
      <LoadFailure
        what="the accessibility scan"
        error={state.error}
        onRetry={state.retry}
      />
    );
  }
  const run = state.data;
  if (!run.accessibility) {
    return (
      <div className="space-y-4">
        <a
          href="#/accessibility"
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
        >
          ← All accessibility scans
        </a>
        <Notice tone="info" title="Accessibility was not scanned for this run.">
          <p>
            This run was started without the accessibility scan, so there is nothing to
            show.{' '}
            <a href={`#/runs/${run.id}`} className="font-medium text-accent underline">
              Open the run
            </a>{' '}
            to start a new run with scanning.
          </p>
        </Notice>
      </div>
    );
  }
  return <FindingsView run={run} scan={run.accessibility} />;
}

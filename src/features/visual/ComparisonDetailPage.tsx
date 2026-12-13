import { useCallback, useState } from 'react';
import type { TestRun } from '../../../shared/types.ts';
import type { ComparisonDetail, RunVisual } from '../../../shared/visual.ts';
import { artifactUrl, getComparison, getRun, getRunVisual } from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { buttonSecondary } from '../../components/styles';
import { formatDateTime } from '../../data/format';
import { ApprovalReview } from './ApprovalReview';
import { formatPercent, VisualBadge } from './labels';

interface Loaded {
  detail: ComparisonDetail;
  run: TestRun | null;
  visual: RunVisual | null;
}

async function loadAll(id: string): Promise<Loaded> {
  const detail = await getComparison(id);
  // The run (for capture conditions) and live visual state are extras: a failure to read them
  // must not hide the stored comparison itself.
  const [run, visual] = await Promise.all([
    getRun(detail.run.id).catch(() => null),
    getRunVisual(detail.run.id).catch(() => null),
  ]);
  return { detail, run, visual };
}

function ImagePane({
  title,
  artifactId,
  missingText,
  caption,
}: {
  title: string;
  artifactId: string | undefined;
  missingText: string;
  caption: string;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="text-sm">
        <span className="font-semibold">{title}</span>
        <span className="block text-xs text-muted">{caption}</span>
      </figcaption>
      {!artifactId ? (
        <p className="rounded-card border border-dashed border-border-strong p-4 text-sm text-muted">
          {missingText}
        </p>
      ) : broken ? (
        <Notice tone="error" title="The image file is missing">
          <p>
            The record exists but the PNG could not be loaded from this computer's
            artifact folder.
          </p>
        </Notice>
      ) : (
        <>
          <a
            href={artifactUrl(artifactId)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block max-w-full"
          >
            <img
              src={artifactUrl(artifactId)}
              alt={`${title} image`}
              loading="lazy"
              onError={() => setBroken(true)}
              className="block h-auto max-h-[28rem] w-auto max-w-full rounded-card border border-border-strong bg-canvas object-contain"
            />
            <span className="sr-only"> (opens the original image in a new tab)</span>
          </a>
          <div className="flex flex-wrap gap-2">
            <a
              href={artifactUrl(artifactId)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonSecondary}
            >
              Open original
              <span className="sr-only">, {title.toLowerCase()}, opens in a new tab</span>
            </a>
          </div>
        </>
      )}
    </figure>
  );
}

function Legend() {
  return (
    <ul
      className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted"
      aria-label="Difference image colours"
    >
      <li>
        <span
          aria-hidden="true"
          className="mr-1 inline-block size-3 rounded-sm bg-[#ff0000] align-middle"
        />
        Red: a counted difference
      </li>
      <li>
        <span
          aria-hidden="true"
          className="mr-1 inline-block size-3 rounded-sm bg-[#ffff00] align-middle"
        />
        Yellow: anti-aliasing differences that are ignored
      </li>
      <li>
        <span
          aria-hidden="true"
          className="mr-1 inline-block size-3 rounded-sm bg-[#d8d8d8] align-middle"
        />
        Faint grey: unchanged
      </li>
    </ul>
  );
}

function Detail({ data, reload }: { data: Loaded; reload: () => void }) {
  const { detail, run, visual } = data;
  const { comparison: c, baseline: b } = detail;
  const [reviewing, setReviewing] = useState(false);
  const step = visual?.steps.find((s) => s.stepId === c.candidate.stepId);
  const active = step?.activeBaseline;
  const isActive = active?.id === b.id;

  const headline =
    c.status === 'matched'
      ? 'Matched within the configured tolerance'
      : c.status === 'changed'
        ? 'Visual change detected'
        : c.status === 'incompatible'
          ? 'These images could not be compared'
          : 'The comparison could not be completed';

  return (
    <div className="space-y-6">
      <a
        href="#/visual-changes"
        className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
      >
        ← Visual Changes
      </a>

      <section className="space-y-3 rounded-card border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{headline}</h2>
            <p className="mt-1 text-sm text-muted">
              {detail.run.projectName} · {detail.run.journeyName} · step{' '}
              {c.candidate.stepPosition} · {detail.run.viewport} viewport
            </p>
          </div>
          <VisualBadge state={c.status} />
        </div>
        {c.status === 'changed' ? (
          <p className="text-sm">
            The screenshot differs from the approved baseline. That is not necessarily a
            bug: if the change is intended, approve this screenshot as the new baseline.
            The functional result of the run ({detail.run.status}) is separate and
            unchanged.
          </p>
        ) : null}
        {c.reason ? (
          <Notice
            tone="error"
            title={
              c.status === 'incompatible' ? 'Why it was not compared' : 'What went wrong'
            }
          >
            <p>{c.reason}</p>
          </Notice>
        ) : null}
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Compared</dt>
            <dd>
              <time dateTime={c.createdAt}>{formatDateTime(c.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Run</dt>
            <dd>
              <a className="text-accent underline" href={`#/runs/${detail.run.id}`}>
                Started {formatDateTime(detail.run.startedAt)}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Baseline used</dt>
            <dd>
              Version {b.version}, approved{' '}
              <time dateTime={b.approvedAt}>{formatDateTime(b.approvedAt)}</time>
              {isActive
                ? ' (still the active baseline)'
                : active
                  ? ` (since replaced by v${active.version})`
                  : ''}
            </dd>
          </div>
          {b.note ? (
            <div>
              <dt className="text-muted">Baseline note</dt>
              <dd className="break-words whitespace-pre-wrap">{b.note}</dd>
            </div>
          ) : null}
          {c.differingPixels !== undefined ? (
            <>
              <div>
                <dt className="text-muted">Differing pixels</dt>
                <dd>
                  {c.differingPixels} of {c.totalPixels} (
                  {formatPercent(c.differencePercent ?? 0)})
                </dd>
              </div>
              <div>
                <dt className="text-muted">Image size</dt>
                <dd>
                  {c.width}×{c.height} px
                </dd>
              </div>
            </>
          ) : null}
        </dl>
      </section>

      <section aria-labelledby="images-heading" className="space-y-3">
        <h2 id="images-heading" className="text-base font-semibold">
          Baseline, current and difference
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <ImagePane
            title={`Baseline v${b.version}`}
            artifactId={c.baseline.artifactId}
            missingText="No baseline image."
            caption={`Approved ${formatDateTime(b.approvedAt)}`}
          />
          <ImagePane
            title="Current"
            artifactId={c.candidate.artifactId}
            missingText="No current image."
            caption="The screenshot from this run"
          />
          <ImagePane
            title="Difference"
            artifactId={c.diffArtifactId}
            missingText={
              c.status === 'matched' || c.status === 'changed'
                ? 'No difference image was saved.'
                : 'No difference image: the images were not compared pixel by pixel.'
            }
            caption="Made from the two images; not a screenshot"
          />
        </div>
        {c.diffArtifactId ? <Legend /> : null}
      </section>

      <section aria-labelledby="settings-heading" className="space-y-2">
        <h2 id="settings-heading" className="text-base font-semibold">
          Settings used
        </h2>
        <dl className="grid gap-x-6 gap-y-2 rounded-card border border-border bg-surface p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Pixel sensitivity (threshold)</dt>
            <dd className="font-mono">{c.settings.threshold}</dd>
          </div>
          <div>
            <dt className="text-muted">Anti-aliasing counted as a difference</dt>
            <dd className="font-mono">{c.settings.includeAA ? 'yes' : 'no (ignored)'}</dd>
          </div>
          <div>
            <dt className="text-muted">Allowed differing pixels</dt>
            <dd className="font-mono">{c.settings.allowedDifferingPixels}</dd>
          </div>
          <div>
            <dt className="text-muted">Comparator</dt>
            <dd className="font-mono">
              {c.settings.comparator} {c.settings.comparatorVersion} ·{' '}
              {c.settings.pngLibrary} {c.settings.pngLibraryVersion}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-muted">
          Sensitivity says how different one pixel must be to count. The allowed count
          says how many counted pixels still pass. These are starting values, not
          universal ones. Rendering can vary between browsers, fonts, operating systems
          and display settings, so a match is not proof the page is correct.
        </p>
        {c.compatibility.notes.length > 0 ? (
          <ul className="list-disc pl-5 text-sm text-muted">
            {c.compatibility.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {step && step.canApprove ? (
        <section aria-labelledby="approve-heading" className="space-y-2">
          <h2 id="approve-heading" className="text-base font-semibold">
            Approve this screenshot
          </h2>
          {reviewing ? (
            <ApprovalReview
              runId={detail.run.id}
              step={step}
              projectName={detail.run.projectName}
              journeyName={detail.run.journeyName}
              viewport={detail.run.viewport}
              environment={run?.evidence?.environment}
              onApproved={() => {
                setReviewing(false);
                reload();
              }}
              onCancel={() => setReviewing(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setReviewing(true)}
              className={buttonSecondary}
            >
              {active
                ? 'Review to approve as new baseline version'
                : 'Review to approve as baseline'}
            </button>
          )}
          <p className="text-xs text-muted">
            Approving replaces the active baseline for future comparisons only. This
            comparison keeps showing baseline v{b.version}.
          </p>
        </section>
      ) : null}
    </div>
  );
}

export function ComparisonDetailPage({ id }: { id: string }) {
  const load = useCallback(() => loadAll(id), [id]);
  const state = useLoad(load);
  if (state.status === 'loading') return <Loading what="the comparison" />;
  if (state.status === 'error') {
    return (
      <LoadFailure what="the comparison" error={state.error} onRetry={state.retry} />
    );
  }
  return <Detail data={state.data} reload={state.retry} />;
}

import { NOT_SCANNED_TEXT } from '../../../shared/accessibility.ts';
import type { TestRun } from '../../../shared/types.ts';
import { summariseScan } from '../../../shared/accessibility.ts';
import { RunJourneyButton } from '../runs/RunJourneyButton';
import { ScanBadge, scanPhrase } from './labels';

/**
 * The accessibility result on the run page. It is its own section: the journey result above it,
 * the screenshots and the visual comparison are separate and are not changed by anything here.
 * A run that was not scanned says so, and offers a NEW run with scanning; the old run is never
 * modified.
 */
export function AccessibilitySection({ run }: { run: TestRun }) {
  const scan = run.accessibility;
  return (
    <section aria-labelledby="a11y-heading" className="space-y-3">
      <h2 id="a11y-heading" className="text-base font-semibold">
        Accessibility scan
      </h2>
      {scan ? (
        <div className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ScanBadge status={scan.status} />
            <a
              href={`#/accessibility/${run.id}`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
            >
              {scan.status === 'completed' ? 'See findings' : 'See scan details'}
              <span className="sr-only"> for this run</span>
            </a>
          </div>
          <p className="mt-2 text-sm">{scanPhrase(summariseScan(scan))}</p>
          <p className="mt-2 text-xs text-muted">
            Separate from the journey result: a journey can pass while the scan finds
            problems, and a scan problem never changes a step result.
          </p>
        </div>
      ) : (
        <div className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <p className="text-sm">{NOT_SCANNED_TEXT}</p>
          <p className="mt-1 text-xs text-muted">
            This run is saved as it was. Scanning applies to a new run of the journey.
          </p>
          {run.status !== 'running' ? (
            <div className="mt-3">
              <RunJourneyButton
                journeyId={run.journeyId}
                journeyName={run.journey.name}
                scan="always"
              />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

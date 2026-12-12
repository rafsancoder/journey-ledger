import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { SummaryCard } from '../../components/SummaryCard';
import {
  demoFindings,
  demoJourneys,
  demoRuns,
  demoVisualChanges,
} from '../../data/demoData';
import { summarise } from '../../data/summarise';
import { AccessibilityPanel } from './AccessibilityPanel';
import { RecentRunsTable } from './RecentRunsTable';
import { VisualChangesPanel } from './VisualChangesPanel';

export function OverviewPage() {
  // Derived from the same demo lists rendered below, so the cards cannot drift from them.
  const totals = summarise(demoJourneys, demoFindings);

  return (
    <div className="space-y-6">
      <div
        role="note"
        className="flex gap-3 rounded-card border border-accent/30 bg-accent-soft p-4 text-sm"
      >
        <Icon name="info" className="mt-0.5 size-5 shrink-0 text-accent" />
        <p>
          <strong className="font-semibold">
            Everything on this page is demonstration data.
          </strong>{' '}
          JourneyLedger cannot run browser tests, compare screenshots or scan for
          accessibility problems yet; those features arrive in later milestones.
        </p>
      </div>

      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="sr-only">
          Summary (demonstration data)
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Total test journeys"
            value={totals.totalJourneys}
            caption="defined in the demo set"
            icon="journeys"
          />
          <SummaryCard
            label="Passed journeys"
            value={totals.passedJourneys}
            caption={`of ${totals.totalJourneys} journeys`}
            icon="check"
            tone="pass"
          />
          <SummaryCard
            label="Failed journeys"
            value={totals.failedJourneys}
            caption={`of ${totals.totalJourneys} journeys`}
            icon="close"
            tone="fail"
          />
          <SummaryCard
            label="Accessibility findings"
            value={totals.accessibilityFindings}
            caption="unresolved examples"
            icon="accessibility"
            tone="warn"
          />
        </dl>
      </section>

      <Panel title="Recent test runs" description="Most recent first.">
        <RecentRunsTable runs={demoRuns} />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Visual changes"
          description="What a baseline comparison could show."
        >
          <VisualChangesPanel changes={demoVisualChanges} />
        </Panel>
        <Panel
          title="Accessibility overview"
          description="What a scan summary could show."
        >
          <AccessibilityPanel findings={demoFindings} />
        </Panel>
      </div>
    </div>
  );
}

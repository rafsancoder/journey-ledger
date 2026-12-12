/**
 * Types for the Day 2 demonstration data.
 *
 * Nothing here comes from a real test run. These shapes are deliberately small and are
 * expected to be replaced by the real journey/run model on Day 3 and later (see
 * docs/DECISIONS.md, "Proposed architecture").
 */

/** `not-run` means the journey has never been executed; it is not a failure. */
export type RunStatus = 'passed' | 'failed' | 'not-run';

export type BrowserName = 'Chromium' | 'Firefox' | 'WebKit';

export interface DemoJourney {
  id: string;
  name: string;
  project: string;
  /** Status of the most recent run of this journey. */
  latestStatus: RunStatus;
}

export interface DemoRun {
  id: string;
  testName: string;
  project: string;
  status: RunStatus;
  browser: BrowserName;
  /** ISO 8601, always UTC (ends in `Z`) so formatting is deterministic. */
  executedAt: string;
  durationMs: number;
}

/** Impact levels follow the axe-core vocabulary. */
export type Severity = 'critical' | 'serious' | 'moderate' | 'minor';

export type FindingStatus = 'open' | 'in-review' | 'resolved';

export interface DemoFinding {
  id: string;
  title: string;
  severity: Severity;
  page: string;
  status: FindingStatus;
}

export interface DemoVisualChange {
  id: string;
  journey: string;
  viewport: 'Desktop' | 'Mobile';
  /** Plain-language description of the example change. */
  description: string;
}

export interface SummaryTotals {
  totalJourneys: number;
  passedJourneys: number;
  failedJourneys: number;
  notRunJourneys: number;
  accessibilityFindings: number;
}

import type { DemoFinding, DemoJourney, SummaryTotals } from './types';

/**
 * Derive the four overview totals from the lists they describe, so the numbers on screen
 * can never disagree with the tables beneath them.
 *
 * A finding counts as an "accessibility finding" unless it is resolved.
 */
export function summarise(
  journeys: readonly DemoJourney[],
  findings: readonly DemoFinding[],
): SummaryTotals {
  let passedJourneys = 0;
  let failedJourneys = 0;
  let notRunJourneys = 0;

  for (const journey of journeys) {
    switch (journey.latestStatus) {
      case 'passed':
        passedJourneys += 1;
        break;
      case 'failed':
        failedJourneys += 1;
        break;
      case 'not-run':
        notRunJourneys += 1;
        break;
    }
  }

  return {
    totalJourneys: journeys.length,
    passedJourneys,
    failedJourneys,
    notRunJourneys,
    accessibilityFindings: findings.filter((finding) => finding.status !== 'resolved')
      .length,
  };
}

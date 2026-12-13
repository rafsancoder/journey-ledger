/**
 * Display types for statuses that later milestones will produce.
 *
 * Day 3 has no execution results: a journey that was never run is simply `not-run`. Real
 * project and journey types live in `shared/types.ts`.
 */

/**
 * What a status badge can show. `not-run` means a journey that was never executed (not a
 * failure). The others mirror the run and step statuses in shared/types.ts.
 */
export type RunStatus =
  | 'passed'
  | 'failed'
  | 'not-run'
  | 'running'
  | 'error'
  | 'interrupted'
  | 'skipped'
  | 'pending';

/** Impact levels follow the axe-core vocabulary (used from Day 7). */
export type Severity = 'critical' | 'serious' | 'moderate' | 'minor';

/**
 * Display types for statuses that later milestones will produce.
 *
 * Day 3 has no execution results: a journey that was never run is simply `not-run`. Real
 * project and journey types live in `shared/types.ts`.
 */

/** `not-run` means never executed; it is not a failure. */
export type RunStatus = 'passed' | 'failed' | 'not-run';

/** Impact levels follow the axe-core vocabulary (used from Day 7). */
export type Severity = 'critical' | 'serious' | 'moderate' | 'minor';

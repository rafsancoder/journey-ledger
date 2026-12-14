/**
 * Accessibility scan types and helpers shared by the browser and the local service (Day 7).
 *
 * This file must stay free of runtime-only constructs (no enums, no parameter properties):
 * the server runs it directly with Node's built-in TypeScript type stripping.
 *
 * What a scan IS: one automated axe-core check of the MAIN DOCUMENT of the page the journey
 * reached after its last step. It is evidence about that one state, not a WCAG audit, not a
 * score, and not a statement about the rest of the website.
 */

import type { Viewport } from './types.ts';

/** axe-core's impact levels. An engine result can also have NO impact (`null`). */
export type AxeImpact = 'minor' | 'moderate' | 'serious' | 'critical';

export const AXE_IMPACTS: readonly AxeImpact[] = [
  'minor',
  'moderate',
  'serious',
  'critical',
];

/**
 * A structured selector, exactly as the engine reports it. Each entry is a CSS selector, or an
 * array of selectors when the element is inside a shadow tree. Never flattened into one string.
 */
export type AxeTarget = (string | string[])[];

/** One element (or "node entry") reported under one rule. */
export interface AxeNodeEntry {
  target: AxeTarget;
  /** Source snippet of the element. Untrusted text: always rendered as text, never as HTML. */
  html: string;
  impact: AxeImpact | null;
  /** The engine's own "Fix any of the following..." explanation, when it gave one. */
  failureSummary?: string;
}

/** A rule with violations or with items that need human review. */
export interface AxeRuleFinding {
  id: string;
  /** Rule-level impact; `null` when the engine did not specify one. */
  impact: AxeImpact | null;
  description: string;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: AxeNodeEntry[];
  /** How many node entries the engine reported (can exceed `nodes.length` if capped). */
  nodeEntryCount: number;
}

/** A rule that passed or did not apply: kept as a summary, not element by element. */
export interface AxeRuleSummary {
  id: string;
  description: string;
  help: string;
  helpUrl: string;
  tags: string[];
}

export type ScanStatus =
  'pending' | 'running' | 'completed' | 'skipped' | 'timeout' | 'error' | 'interrupted';

export const SCAN_STATUSES: readonly ScanStatus[] = [
  'pending',
  'running',
  'completed',
  'skipped',
  'timeout',
  'error',
  'interrupted',
];

/**
 * The documented rule profile. It lives here, in one place, and is copied into every scan record
 * so a result says exactly what was checked. Tags verified against axe-core 4.14.1 (each one
 * selects at least one rule). "Best practice" rules and experimental rules are NOT included.
 */
export const ACCESSIBILITY_PROFILE = {
  id: 'wcag-a-aa-v1',
  label: 'WCAG 2.x A and AA rules available in axe-core (automated subset)',
  tags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
  /** Only the main document of the final page state. Iframe contents are not scanned. */
  scope: 'main-document',
  iframes: false,
  /** No elements are excluded and no rules are switched off. */
  exclusions: [] as string[],
  /** Time allowed for the scan itself; also limited by what is left of the run's time. */
  timeBudgetMs: 10_000,
} as const;

export interface ScanProfile {
  id: string;
  label: string;
  /** The tags actually used. */
  tags: string[];
  /** Requested tags the installed engine did not recognise (empty when all are supported). */
  unsupportedTags: string[];
  scope: 'main-document';
  /** Iframe contents are outside this milestone's scope and the engine is told not to enter them. */
  iframes: false;
  exclusions: string[];
  timeBudgetMs: number;
}

export interface ScanCounts {
  violationRules: number;
  /** Node entries across all violation rules. One element can appear under several rules. */
  violationNodeEntries: number;
  /** Distinct element selectors across violation rules. */
  violationUniqueTargets: number;
  needsReviewRules: number;
  needsReviewNodeEntries: number;
  needsReviewUniqueTargets: number;
  passedRules: number;
  inapplicableRules: number;
  /** Node entries the engine reported but this record does not keep (size cap). */
  omittedNodeEntries: number;
}

export interface ScanResults {
  violations: AxeRuleFinding[];
  needsReview: AxeRuleFinding[];
  passes: AxeRuleSummary[];
  inapplicable: AxeRuleSummary[];
  counts: ScanCounts;
}

/** The final step the scan is tied to. */
export interface ScanCheckpoint {
  kind: 'final-step';
  stepId: string;
  /** 1-based position. */
  position: number;
}

/**
 * One scan of one run. Created, with its configuration, when the run starts; its configuration is
 * never changed afterwards. Results are historical evidence: a later run gets a new scan.
 */
export interface AccessibilityScan {
  id: string;
  runId: string;
  status: ScanStatus;
  engine: { name: 'axe-core'; version: string };
  profile: ScanProfile;
  viewport: { name: Viewport; width: number; height: number };
  checkpoint?: ScanCheckpoint;
  /** Actual address of the page when the scan ran. */
  pageUrl?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  /** Time actually allowed for this scan: the configured budget, cut to the run's remaining time. */
  budgetMs?: number;
  /**
   * The screenshot taken after the same step, shown as nearby visual context only. Its own
   * capture time is on the screenshot record: it is NOT the instant of the scan.
   */
  nearbyScreenshotId?: string;
  /** Why the scan was skipped, timed out, failed or was interrupted. */
  reason?: string;
  /** Only when `status` is `completed`. */
  results?: ScanResults;
}

/** Compact form for lists. */
export interface ScanSummary {
  scanId: string;
  status: ScanStatus;
  startedAt?: string;
  completedAt?: string;
  reason?: string;
  counts?: ScanCounts;
}

export function summariseScan(scan: AccessibilityScan): ScanSummary {
  return {
    scanId: scan.id,
    status: scan.status,
    ...(scan.startedAt === undefined ? {} : { startedAt: scan.startedAt }),
    ...(scan.completedAt === undefined ? {} : { completedAt: scan.completedAt }),
    ...(scan.reason === undefined ? {} : { reason: scan.reason }),
    ...(scan.results === undefined ? {} : { counts: scan.results.counts }),
  };
}

export const SCAN_STATUS_LABELS: Record<ScanStatus, string> = {
  pending: 'Waiting to scan',
  running: 'Scanning',
  completed: 'Scan completed',
  skipped: 'Scan skipped',
  timeout: 'Scan timed out',
  error: 'Scan failed',
  interrupted: 'Scan interrupted',
};

/** The sentence for a run that has no scan record at all (older runs, or scanning left off). */
export const NOT_SCANNED_TEXT = 'Accessibility was not scanned for this run.';

/**
 * Where the engine's rule documentation lives. A help URL is only turned into a link when it is
 * an https address on one of these hosts, so a stored or tampered value cannot become a link to
 * anywhere else.
 */
export const GUIDANCE_HOSTS: readonly string[] = ['dequeuniversity.com'];

/** The URL itself, or `null` when it should not be linked. */
export function safeGuidanceUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.port !== '') return null;
  if (!GUIDANCE_HOSTS.includes(url.hostname)) return null;
  return url.href;
}

/** A readable form of a structured target. Nested (shadow) selectors keep their grouping. */
export function describeTarget(target: AxeTarget): string {
  return target
    .map((part) => (Array.isArray(part) ? `[${part.join(' >> ')}]` : part))
    .join(' → ');
}

/** `—`-free label for an impact value, including the unspecified case. */
export function impactLabel(impact: AxeImpact | null): string {
  if (impact === null) return 'Not specified';
  return impact.charAt(0).toUpperCase() + impact.slice(1);
}

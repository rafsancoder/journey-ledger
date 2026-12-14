import type {
  AxeImpact,
  AxeNodeEntry,
  AxeRuleFinding,
  AxeRuleSummary,
  AxeTarget,
  ScanCounts,
  ScanResults,
} from '../../shared/accessibility.ts';
import { AXE_IMPACTS } from '../../shared/accessibility.ts';

/**
 * Turns the engine's raw result object into the compact record JourneyLedger stores.
 *
 * It keeps the four engine categories apart and never merges them:
 *   violations    -> `violations`
 *   incomplete    -> `needsReview`   (the engine could not decide: a human must look)
 *   passes        -> `passes`        (rule summaries only)
 *   inapplicable  -> `inapplicable`  (rule summaries only)
 *
 * It is defensive about shape: anything it cannot read is dropped or defaulted, never invented.
 * An unreadable top level returns `null`, which the caller records as a scanner error, NOT as
 * an empty result.
 */

/** Size caps so one noisy page cannot make the data file huge. Omissions are counted. */
export const MAX_NODE_ENTRIES_PER_RULE = 100;
const MAX_HTML = 1000;
const MAX_SUMMARY = 2000;
const MAX_SELECTOR = 500;
const MAX_TARGET_PARTS = 20;
const MAX_TEXT = 1000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const clip = (value: unknown, max: number): string => {
  const text = typeof value === 'string' ? value : '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const toImpact = (value: unknown): AxeImpact | null =>
  (AXE_IMPACTS as readonly unknown[]).includes(value) ? (value as AxeImpact) : null;

const toTags = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((t): t is string => typeof t === 'string').map((t) => clip(t, 100))
    : [];

/** Keeps the nesting: a string stays a string, a shadow-tree path stays an array. */
function toTarget(value: unknown): AxeTarget {
  if (!Array.isArray(value)) return [];
  const parts: AxeTarget = [];
  for (const part of value.slice(0, MAX_TARGET_PARTS)) {
    if (typeof part === 'string') parts.push(clip(part, MAX_SELECTOR));
    else if (Array.isArray(part)) {
      parts.push(
        part
          .filter((p): p is string => typeof p === 'string')
          .slice(0, MAX_TARGET_PARTS)
          .map((p) => clip(p, MAX_SELECTOR)),
      );
    }
  }
  return parts;
}

function toNode(value: unknown): AxeNodeEntry | null {
  if (!isRecord(value)) return null;
  const summary = clip(value.failureSummary, MAX_SUMMARY);
  return {
    target: toTarget(value.target),
    html: clip(value.html, MAX_HTML),
    impact: toImpact(value.impact),
    ...(summary === '' ? {} : { failureSummary: summary }),
  };
}

function toFinding(value: unknown): AxeRuleFinding | null {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id === '') return null;
  const rawNodes = Array.isArray(value.nodes) ? value.nodes : [];
  const nodes: AxeNodeEntry[] = [];
  for (const raw of rawNodes.slice(0, MAX_NODE_ENTRIES_PER_RULE)) {
    const node = toNode(raw);
    if (node) nodes.push(node);
  }
  return {
    id: clip(value.id, 200),
    impact: toImpact(value.impact),
    description: clip(value.description, MAX_TEXT),
    help: clip(value.help, MAX_TEXT),
    helpUrl: clip(value.helpUrl, 500),
    tags: toTags(value.tags),
    nodes,
    nodeEntryCount: rawNodes.length,
  };
}

function toSummary(value: unknown): AxeRuleSummary | null {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id === '') return null;
  return {
    id: clip(value.id, 200),
    description: clip(value.description, MAX_TEXT),
    help: clip(value.help, MAX_TEXT),
    helpUrl: clip(value.helpUrl, 500),
    tags: toTags(value.tags),
  };
}

const list = <T>(value: unknown, convert: (v: unknown) => T | null): T[] =>
  Array.isArray(value)
    ? value.map(convert).filter((entry): entry is T => entry !== null)
    : [];

const uniqueTargets = (rules: AxeRuleFinding[]): number =>
  new Set(rules.flatMap((rule) => rule.nodes.map((node) => JSON.stringify(node.target))))
    .size;

const entryCount = (rules: AxeRuleFinding[]): number =>
  rules.reduce((sum, rule) => sum + rule.nodeEntryCount, 0);

export function normaliseAxeResults(raw: unknown): ScanResults | null {
  if (!isRecord(raw)) return null;
  // All four lists must be present as arrays: a result without them is not a result.
  for (const key of ['violations', 'incomplete', 'passes', 'inapplicable']) {
    if (!Array.isArray(raw[key])) return null;
  }
  const violations = list(raw.violations, toFinding);
  const needsReview = list(raw.incomplete, toFinding);
  const passes = list(raw.passes, toSummary);
  const inapplicable = list(raw.inapplicable, toSummary);

  const kept = (rules: AxeRuleFinding[]) =>
    rules.reduce((sum, rule) => sum + rule.nodes.length, 0);
  const counts: ScanCounts = {
    violationRules: violations.length,
    violationNodeEntries: entryCount(violations),
    violationUniqueTargets: uniqueTargets(violations),
    needsReviewRules: needsReview.length,
    needsReviewNodeEntries: entryCount(needsReview),
    needsReviewUniqueTargets: uniqueTargets(needsReview),
    passedRules: passes.length,
    inapplicableRules: inapplicable.length,
    omittedNodeEntries:
      entryCount(violations) -
      kept(violations) +
      (entryCount(needsReview) - kept(needsReview)),
  };
  return { violations, needsReview, passes, inapplicable, counts };
}

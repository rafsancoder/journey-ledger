import type { RunSummary } from '../../../shared/types.ts';
import { SCAN_STATUS_LABELS } from '../../../shared/accessibility.ts';

/** "1 rule", "2 rules". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export { shortId } from '../../components/ShortId';

export type ScanCell =
  | { kind: 'not-requested'; label: string }
  | {
      kind: 'findings';
      label: string;
      detail: string;
      nodeEntries: string;
      violations: number;
    }
  | { kind: 'problem'; label: string }
  | { kind: 'info'; label: string };

/**
 * What to say about a run's accessibility scan. A scan that did not complete has no findings count
 * and is never described as "no violations"; a run without a scan says so.
 */
export function scanCell(run: RunSummary): ScanCell {
  const scan = run.accessibility;
  if (!scan) return { kind: 'not-requested', label: 'Scan not requested' };
  if (scan.status === 'completed' && scan.counts) {
    return {
      kind: 'findings',
      label: SCAN_STATUS_LABELS.completed,
      detail: plural(scan.counts.violationRules, 'rule') + ' with violations',
      nodeEntries: plural(scan.counts.violationNodeEntries, 'node entry', 'node entries'),
      violations: scan.counts.violationRules,
    };
  }
  if (
    scan.status === 'error' ||
    scan.status === 'timeout' ||
    scan.status === 'interrupted'
  ) {
    return { kind: 'problem', label: SCAN_STATUS_LABELS[scan.status] };
  }
  return { kind: 'info', label: SCAN_STATUS_LABELS[scan.status] };
}

/** Screenshot completeness, only when something is missing. */
export function missingEvidence(run: RunSummary): string | undefined {
  const { captured, expected } = run.evidence;
  return expected > 0 && captured < expected
    ? `Screenshots incomplete (${captured} of ${expected})`
    : undefined;
}

export interface AttentionItem {
  key: string;
  /** Each item counts one kind of thing in its own unit; items are never summed. */
  text: string;
  href: string;
  action: string;
}

/**
 * Things worth opening, taken from saved runs. Categories stay separate: run outcomes, screenshots
 * and accessibility scans are different questions and are reported with their own units.
 */
export function attentionItems(runs: RunSummary[]): AttentionItem[] {
  const items: AttentionItem[] = [];
  const notPassed = runs.filter((r) =>
    ['failed', 'error', 'interrupted'].includes(r.status),
  );
  const latestNotPassed = notPassed[0];
  if (latestNotPassed) {
    const word = notPassed.length === 1 ? 'run' : 'runs';
    items.push({
      key: 'not-passed',
      text: `${notPassed.length} ${word} did not pass. Latest: ${latestNotPassed.journeyName}${
        latestNotPassed.failedStep ? `, step ${latestNotPassed.failedStep}` : ''
      }.`,
      href: `#/runs/${latestNotPassed.id}`,
      action: 'Inspect run',
    });
  }
  const missing = runs.filter((r) => missingEvidence(r) !== undefined);
  if (missing[0]) {
    items.push({
      key: 'missing-evidence',
      text: `${plural(missing.length, 'run')} with missing screenshots. Latest: ${missing[0].journeyName}.`,
      href: `#/runs/${missing[0].id}`,
      action: 'Open run',
    });
  }
  const scanProblems = runs.filter((r) => scanCell(r).kind === 'problem');
  if (scanProblems[0]) {
    items.push({
      key: 'scan-problem',
      text: `${plural(scanProblems.length, 'scan')} did not complete. Latest: ${scanProblems[0].journeyName}.`,
      href: `#/accessibility/${scanProblems[0].id}`,
      action: 'See scan',
    });
  }
  const latestFindings = runs.find(
    (r) =>
      r.accessibility?.status === 'completed' &&
      (r.accessibility.counts?.violationRules ?? 0) > 0,
  );
  if (latestFindings?.accessibility?.counts) {
    items.push({
      key: 'findings',
      text: `${plural(latestFindings.accessibility.counts.violationRules, 'rule')} with violations in the scan of ${latestFindings.journeyName}.`,
      href: `#/accessibility/${latestFindings.id}`,
      action: 'See findings',
    });
  }
  return items;
}

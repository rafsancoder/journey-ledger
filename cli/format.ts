import type { RunView, VisualView } from './api.ts';
import type { VisualState } from '../shared/visual.ts';

/** How the CLI is started, for messages that tell the person what to type next. */
export const CLI_COMMAND = 'npm run --silent cli --';

/**
 * Text that came from the service or a database record is shown as plain text: control characters
 * (including escape sequences and line breaks) and bidirectional overrides are removed, and very
 * long values are cut. Nothing here can move the cursor, recolour the terminal or fake a line.
 */
export function plain(value: string, max = 200): string {
  const cleaned = value
    // eslint-disable-next-line no-control-regex -- removing control characters is the point
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(/[‎‏‪-‮⁦-⁩]/g, '')
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

export function formatDuration(ms: number): string {
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`;
}

export function table(headers: string[], rows: string[][]): string[] {
  const widths = headers.map((header, column) =>
    Math.max(header.length, ...rows.map((row) => (row[column] ?? '').length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((cell, column) => cell.padEnd(widths[column] ?? 0))
      .join('  ')
      .trimEnd();
  return [line(headers), ...rows.map(line)];
}

const STATE_WORDS: Record<RunView['status'], string> = {
  running: 'RUNNING',
  passed: 'PASSED',
  failed: 'FAILED',
  error: 'ERROR (the runner could not complete the journey)',
  interrupted: 'INTERRUPTED (the service stopped before the run finished)',
};

export function runHeadline(run: RunView): string {
  return `Run ${run.id}: ${STATE_WORDS[run.status]}`;
}

const VISUAL_WORDS: Record<VisualState, string> = {
  matched: 'every compared screenshot matches its approved baseline',
  changed: 'VISUAL DIFFERENCE: at least one screenshot differs from its baseline',
  incompatible: 'comparison not possible for at least one screenshot (conditions differ)',
  error: 'comparison failed for at least one screenshot',
  unreviewed:
    'no approved baseline exists yet for these screenshots, so nothing was compared',
  'not-compared': 'not performed (no comparison has been requested for this run)',
};

export function visualLine(visual: VisualView | { reason: string }): string {
  if ('reason' in visual)
    return `Visual comparison: unavailable (${plain(visual.reason)})`;
  if (visual.total === 0) {
    return 'Visual comparison: not performed (no comparable screenshots)';
  }
  const parts = (Object.entries(visual.counts) as [VisualState, number][])
    .filter(([, count]) => count > 0)
    .map(([state, count]) => `${count} ${state}`);
  return `Visual comparison: ${VISUAL_WORDS[visual.overall]} (${parts.join(', ')})`;
}

export function accessibilityLine(run: RunView): string {
  const scan = run.accessibility;
  if (scan === undefined) return 'Accessibility scan: not requested for this run';
  const status = plain(scan.status);
  if (status === 'completed') {
    const violations = scan.violationRules ?? 0;
    const review = scan.needsReviewRules ?? 0;
    return violations > 0
      ? `Accessibility scan: completed, ${violations} rule(s) with violations, ${review} need review`
      : `Accessibility scan: completed, no violations found by the automated rules (${review} need review)`;
  }
  return `Accessibility scan: ${status}${scan.reason ? ` (${plain(scan.reason)})` : ''}; not a clean result`;
}

export function evidenceLine(run: RunView): string {
  const { status, captured, expected } = run.evidence;
  if (status === 'none') return 'Screenshots: no evidence record for this run';
  if (status === 'incomplete') {
    return `Screenshots: INCOMPLETE, ${captured} of ${expected} expected images captured`;
  }
  return run.status === 'running'
    ? `Screenshots: ${captured} captured so far`
    : `Screenshots: ${captured} of ${expected} captured`;
}

export function stepsLine(run: RunView): string {
  const { total, passed, failed, skipped, pending, running } = run.steps;
  const parts = [`${passed} passed`, `${failed} failed`, `${skipped} skipped`];
  if (pending > 0) parts.push(`${pending} not reached`);
  if (running > 0) parts.push(`${running} running`);
  return `Steps: ${parts.join(', ')} (of ${total})`;
}

/** The summary printed for a run whose state the service reported. */
export function runSummaryLines(
  run: RunView,
  visual: VisualView | { reason: string },
  confirmedTerminal: boolean,
): string[] {
  const lines = [
    runHeadline(run) + (confirmedTerminal ? '' : '  (not confirmed finished)'),
    `Project: ${plain(run.projectName)} (${run.projectId})`,
    `Journey: ${plain(run.journeyName)} (${run.journeyId}), ${run.viewport}`,
    stepsLine(run),
  ];
  if (run.failedStep !== undefined) lines.push(`First failed step: ${run.failedStep}`);
  if (run.error)
    lines.push(`Service message: ${plain(run.error.message)} [${plain(run.error.code)}]`);
  lines.push(evidenceLine(run), visualLine(visual), accessibilityLine(run));
  if (run.durationMs !== undefined)
    lines.push(`Duration: ${formatDuration(run.durationMs)}`);
  return lines;
}

import {
  NOT_SCANNED_TEXT,
  SCAN_STATUS_LABELS,
  describeTarget,
} from '../../shared/accessibility.ts';
import type { AxeTarget } from '../../shared/accessibility.ts';
import type {
  ImageState,
  ReportComparison,
  ReportModel,
  ReportRuleFinding,
} from '../../shared/report.ts';
import { RUN_STATUS_LABELS } from '../../shared/report.ts';
import type { VisualState } from '../../shared/visual.ts';

/**
 * Wording and small calculations shared by BOTH renderers. Anything that states a count or an
 * outcome comes from here (and from the model), so the HTML and Markdown files cannot disagree.
 */

export const CLEAN_SCAN_TEXT = 'No automated violations detected in this scanned state.';

export const VISUAL_LABELS: Record<VisualState | 'none', string> = {
  matched: 'Matched',
  changed: 'Changed',
  incompatible: 'Could not be compared (incompatible)',
  error: 'Comparison error',
  unreviewed: 'No approved baseline',
  'not-compared': 'Not compared',
  none: 'No comparable screenshots',
};

export const IMAGE_STATE_LABELS: Record<ImageState, string> = {
  present: 'Included',
  'file-missing': 'Image file unavailable at export time',
  'file-invalid': 'Image file unusable at export time',
  'not-captured': 'No screenshot was captured',
  'capture-failed': 'The capture failed',
  'capture-skipped': 'The capture was skipped',
  'not-applicable': 'Not applicable',
};

export const COVERAGE_LABELS = {
  complete: 'Complete: every recorded image was included.',
  incomplete: 'Incomplete: some recorded evidence could not be included (see the gaps).',
} as const;

const pad = (n: number): string => String(n).padStart(2, '0');

/** `2026-12-14 23:19:32 UTC`. Timestamps are recorded in UTC; the zone is always spelled out. */
export function formatTime(iso: string | undefined): string {
  if (!iso) return 'Not recorded';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

export function formatDuration(ms: number | undefined): string {
  if (ms === undefined) return 'Not recorded';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`;
}

export const orUnknown = (value: string | number | null | undefined): string =>
  value === undefined || value === null || value === '' ? 'Not recorded' : String(value);

export function formatPercent(value: number | undefined): string {
  return value === undefined
    ? 'Not recorded'
    : `${value.toFixed(4).replace(/\.?0+$/, '')}%`;
}

export const targetText = (target: AxeTarget): string => describeTarget(target);

/** One row of the results summary table. */
export interface SummaryRow {
  area: string;
  result: string;
  detail: string;
}

export function accessibilityResultText(model: ReportModel): {
  result: string;
  detail: string;
} {
  const a = model.accessibility;
  if (!a.requested || !a.scan) return { result: 'Not scanned', detail: NOT_SCANNED_TEXT };
  const label = SCAN_STATUS_LABELS[a.scan.status] ?? a.scan.status;
  if (a.scan.status !== 'completed' || !a.counts) {
    return {
      result: label,
      detail: `${a.scan.reason ?? 'No reason was recorded.'} This is not a result: nothing is known about this page's accessibility from this scan.`,
    };
  }
  const c = a.counts;
  if (c.violationRules === 0 && c.needsReviewRules === 0) {
    return {
      result: 'Scan completed: no violations detected',
      detail: `${CLEAN_SCAN_TEXT} ${c.passedRules} rules passed and ${c.inapplicableRules} did not apply. Automated checks cover only part of accessibility.`,
    };
  }
  return {
    result:
      c.violationRules > 0
        ? 'Scan completed: violations detected'
        : 'Scan completed: needs review',
    detail: `${c.violationRules} rule${c.violationRules === 1 ? '' : 's'} with violations (${c.violationNodeEntries} affected node entries); ${c.needsReviewRules} rule${c.needsReviewRules === 1 ? '' : 's'} need human review (${c.needsReviewNodeEntries} node entries).`,
  };
}

/** The results summary: four separate rows, never combined. */
export function summaryRows(model: ReportModel): SummaryRow[] {
  const s = model.summary;
  const f = s.functional;
  const functionalDetail =
    f.status === 'passed'
      ? `All ${f.totalSteps} steps passed.`
      : `${f.passed} of ${f.totalSteps} steps passed, ${f.failed} failed, ${f.skipped} not run${f.failedStep ? `; step ${f.failedStep} failed` : ''}${f.message ? `: ${f.message}` : ''}`;
  const shots = s.screenshots;
  const shotResult =
    shots.status === 'none'
      ? 'No screenshot evidence recorded'
      : shots.status === 'complete'
        ? 'Complete'
        : 'Incomplete';
  const shotDetail =
    shots.status === 'none'
      ? 'This run predates screenshot capture.'
      : `${shots.captured} of ${shots.expected} expected screenshots were captured; ${shots.imagesPresent} image file${shots.imagesPresent === 1 ? ' is' : 's are'} included in this package${shots.imagesUnavailable > 0 ? `; ${shots.imagesUnavailable} recorded image${shots.imagesUnavailable === 1 ? ' was' : 's were'} unavailable at export time` : ''}.`;
  const v = s.visual;
  const visualDetail =
    v.total === 0
      ? 'No screenshot of this run could take part in a visual comparison.'
      : `${v.total} comparable screenshot${v.total === 1 ? '' : 's'}: ${v.counts.matched} matched, ${v.counts.changed} changed, ${v.counts.incompatible} incompatible, ${v.counts.error} errors, ${v.counts.unreviewed} without an approved baseline, ${v.counts['not-compared']} not compared. ${v.comparisonsIncluded} comparison${v.comparisonsIncluded === 1 ? '' : 's'} included.`;
  const acc = accessibilityResultText(model);
  return [
    {
      area: 'Functional execution',
      result: RUN_STATUS_LABELS[f.status],
      detail: functionalDetail,
    },
    { area: 'Screenshots', result: shotResult, detail: shotDetail },
    { area: 'Visual comparison', result: VISUAL_LABELS[v.overall], detail: visualDetail },
    { area: 'Accessibility scan', result: acc.result, detail: acc.detail },
  ];
}

/** "Baseline v2 (approved ...)" etc., used by both renderers. */
export function comparisonFacts(c: ReportComparison): [string, string][] {
  const facts: [string, string][] = [
    ['Step', String(c.position)],
    ['Result', VISUAL_LABELS[c.status]],
    ['Compared at', formatTime(c.createdAt)],
    ['Baseline version', `v${c.baseline.version} (id ${c.baseline.versionId})`],
    ['Baseline approved at', formatTime(c.baseline.approvedAt)],
    [
      'Baseline came from',
      `run ${c.baseline.sourceRunId}, step ${c.baseline.sourceStepId}`,
    ],
    [
      'Selection',
      c.selection === 'explicit'
        ? 'Chosen explicitly'
        : 'Latest comparison for this screenshot when the report was generated',
    ],
  ];
  if (c.differingPixels !== undefined) {
    facts.push([
      'Differing pixels',
      `${c.differingPixels.toLocaleString('en-US')} of ${(c.totalPixels ?? 0).toLocaleString('en-US')}`,
    ]);
    facts.push(['Differing share', formatPercent(c.differencePercent)]);
  } else {
    facts.push(['Differing pixels', 'Not available for this result']);
  }
  if (c.width !== undefined && c.height !== undefined) {
    facts.push(['Compared size', `${c.width} × ${c.height} pixels`]);
  }
  facts.push([
    'Settings',
    `${c.settings.comparator} ${c.settings.comparatorVersion}, per-pixel sensitivity ${c.settings.threshold}, anti-aliasing ${c.settings.includeAA ? 'counted' : 'ignored'}, allowed differing pixels ${c.settings.allowedDifferingPixels}, ${c.settings.pngLibrary} ${c.settings.pngLibraryVersion}`,
  ]);
  facts.push(['Compatible', c.compatibility.compatible ? 'Yes' : 'No']);
  if (c.compatibility.reasons.length > 0) {
    facts.push(['Why not compatible', c.compatibility.reasons.join(' ')]);
  }
  if (c.compatibility.notes.length > 0)
    facts.push(['Notes', c.compatibility.notes.join(' ')]);
  if (c.reason) facts.push(['Recorded reason', c.reason]);
  return facts;
}

export function findingCounts(f: ReportRuleFinding): string {
  return `${f.nodeEntryCount} node entr${f.nodeEntryCount === 1 ? 'y' : 'ies'}`;
}

export function impactText(impact: ReportRuleFinding['impact']): string {
  return impact === null ? 'Not specified' : impact[0]!.toUpperCase() + impact.slice(1);
}

export const HOW_TO_OPEN =
  'This report is a package. Extract the whole ZIP into a folder and keep index.html, report.md and the assets folder together: the images are separate files in assets/ and are linked by relative paths. Opening index.html or report.md from inside the ZIP viewer, or moving one file alone, leaves the images unlinked. index.html needs no internet connection, scripts or running JourneyLedger.';

/** Provenance lines (also used for the manifest wording). */
export function provenanceFacts(model: ReportModel): [string, string][] {
  const p = model.provenance;
  return [
    [
      'JourneyLedger revision when the run executed',
      p.journeyLedgerRevisionAtRun ?? 'Not recorded',
    ],
    [
      'Working tree had uncommitted changes then',
      p.journeyLedgerDirtyAtRun === null
        ? 'Not recorded'
        : p.journeyLedgerDirtyAtRun
          ? 'Yes'
          : 'No',
    ],
    ['Tested application revision', p.targetRevision ?? 'Unknown'],
    [
      'Report generator',
      `${p.reportGenerator.name}, report schema ${p.reportGenerator.schemaVersion}, revision ${p.reportGenerator.revision ?? 'Not recorded'} (the code that produced this report, not proof of what ran the journey)`,
    ],
    ['Repository', p.repositoryUrl ?? 'Not recorded, so no commit links are made'],
  ];
}

export function environmentFacts(model: ReportModel): [string, string][] {
  const e = model.environment;
  const facts: [string, string][] = [
    ['Browser', `${orUnknown(e.browserName)} ${e.browserVersion ?? ''}`.trim()],
    ['Playwright', orUnknown(e.playwrightVersion)],
    ['Operating system', orUnknown(e.os)],
    ['Locale', orUnknown(e.locale)],
    ['Browser time zone', orUnknown(e.timezoneId)],
    ['Colour scheme', orUnknown(e.colorScheme)],
    ['Device scale factor', orUnknown(e.deviceScaleFactor)],
    [
      'Viewport',
      `${e.viewport.name}, ${e.viewport.width} × ${e.viewport.height} CSS pixels (a window size, not device emulation)`,
    ],
  ];
  for (const [k, v] of Object.entries(e.capture))
    facts.push([`Capture: ${k}`, String(v)]);
  return facts;
}

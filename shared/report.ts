/**
 * Evidence report types (Day 8), shared by the service (which builds and renders reports) and
 * the browser (which lists them). Free of runtime-only constructs: the service runs this file
 * with Node's built-in TypeScript type stripping.
 *
 * ONE model feeds both renderers. Every count and outcome is computed once, while the model is
 * built, and the HTML and Markdown renderers only print it, so they cannot disagree.
 *
 * A report is a frozen copy of recorded evidence. Building it never runs a journey, takes a
 * screenshot, compares images, scans a page or approves a baseline.
 */

import type { ComparisonPairRef, ComparisonReportModel } from './comparisonReport.ts';
import type { AccessibilityScan, AxeRuleFinding, ScanCounts } from './accessibility.ts';
import type {
  ComparisonSettings,
  Compatibility,
  ComparisonStatus,
  VisualState,
} from './visual.ts';
import type {
  CaptureKind,
  CaptureStatus,
  EvidenceStatus,
  RunStatus,
  StepStatus,
  Viewport,
} from './types.ts';

/** Bump when the shape of the model or of the exported files changes. */
export const REPORT_SCHEMA_VERSION = 1;

/** Reasonable limits. A report that would exceed them is refused, never silently cut down. */
export const REPORT_LIMITS = {
  maxAssets: 200,
  maxTotalAssetBytes: 150 * 1024 * 1024,
} as const;

/** Runs in these states are finished and can be exported. `running` cannot. */
export const REPORTABLE_RUN_STATUSES: readonly RunStatus[] = [
  'passed',
  'failed',
  'error',
  'interrupted',
];

/**
 * What became of one image the report refers to.
 * - present: the file was read at export time and is in the package.
 * - file-missing: a record says an image exists but the file was not there at export time.
 * - file-invalid: the file was there but is not a usable PNG.
 * - not-captured: the step never produced a capture (for example, it was skipped).
 * - capture-failed / capture-skipped: a capture was attempted and recorded as such.
 * - not-applicable: no image is expected here (for example, no difference image for a match).
 */
export type ImageState =
  | 'present'
  | 'file-missing'
  | 'file-invalid'
  | 'not-captured'
  | 'capture-failed'
  | 'capture-skipped'
  | 'not-applicable';

export interface ReportImage {
  state: ImageState;
  /** Path inside the package, e.g. `assets/img-001-1a2b3c4d.png`. Only when `present`. */
  asset?: string;
  /** Plain-language explanation for every state except `present`. */
  reason?: string;
}

/** One file in `assets/`. Several references can point at the same asset. */
export interface ReportAsset {
  path: string;
  sha256: string;
  byteSize: number;
  width: number;
  height: number;
}

export interface ReportInputLine {
  label: string;
  value: string;
}

export interface ReportScreenshot {
  /** Short reference used inside the report, e.g. `S2`. */
  ref: string;
  artifactId: string;
  stepId: string;
  position: number;
  kind: CaptureKind;
  status: CaptureStatus;
  capturedAt: string;
  width?: number;
  height?: number;
  pageUrl?: string;
  reason?: string;
  image: ReportImage;
  alt: string;
}

export interface ReportStep {
  position: number;
  stepId: string;
  type: 'navigate' | 'click' | 'assert-text';
  typeLabel: string;
  input: ReportInputLine[];
  status: StepStatus;
  durationMs?: number;
  /** The recorded result text: why it failed or was skipped, or a short note for a pass. */
  message?: string;
  /** Screenshot refs that belong to this step. */
  screenshotRefs: string[];
  /** Why there is no screenshot, when the step has none (never empty for a step that has none). */
  screenshotNote?: string;
}

export interface ReportBaselineRef {
  versionId: string;
  version: number;
  approvedAt: string;
  note?: string;
  sourceRunId: string;
  sourceStepId: string;
  width: number;
  height: number;
  image: ReportImage;
  alt: string;
}

export interface ReportComparison {
  /** Short reference, e.g. `C1`. */
  ref: string;
  id: string;
  stepId: string;
  position: number;
  status: ComparisonStatus;
  createdAt: string;
  durationMs: number;
  /** How it came to be in the report. */
  selection: 'explicit' | 'latest-at-generation';
  baseline: ReportBaselineRef;
  current: { screenshotRef: string | null; image: ReportImage; alt: string };
  difference: { image: ReportImage; alt: string };
  width?: number;
  height?: number;
  totalPixels?: number;
  differingPixels?: number;
  differencePercent?: number;
  settings: ComparisonSettings;
  compatibility: Compatibility;
  reason?: string;
}

/** One screenshot's visual state in this report. */
export interface ReportVisualRow {
  position: number;
  stepId: string;
  state: VisualState;
  /** Plain words: what the state means for THIS screenshot. */
  explanation: string;
  comparisonRef: string | null;
  screenshotRef: string | null;
}

export interface ReportRuleFinding extends Omit<AxeRuleFinding, 'helpUrl'> {
  /** Validated documentation link, or null when the recorded address was not safe to link. */
  helpLink: string | null;
}

export interface ReportAccessibility {
  /** Was scanning switched on for the run? */
  requested: boolean;
  scan?: {
    id: string;
    status: AccessibilityScan['status'];
    reason?: string;
    engine: AccessibilityScan['engine'];
    profile: AccessibilityScan['profile'];
    checkpoint?: AccessibilityScan['checkpoint'];
    pageUrl?: string;
    viewport: AccessibilityScan['viewport'];
    startedAt?: string;
    completedAt?: string;
    budgetMs?: number;
    nearbyScreenshotRef?: string;
  };
  counts?: ScanCounts;
  violations: ReportRuleFinding[];
  needsReview: ReportRuleFinding[];
  passedRuleIds: string[];
  inapplicableRuleIds: string[];
}

export interface ReportSummary {
  functional: {
    status: RunStatus;
    totalSteps: number;
    passed: number;
    failed: number;
    skipped: number;
    /** 1-based position of the first failed step. */
    failedStep?: number;
    message?: string;
  };
  screenshots: {
    status: EvidenceStatus;
    captured: number;
    expected: number;
    /** Images whose files were present at export time. */
    imagesPresent: number;
    /** Images that were recorded but whose files were missing or unusable at export time. */
    imagesUnavailable: number;
  };
  visual: {
    /** `none` = this run has no screenshot that could be compared. */
    overall: VisualState | 'none';
    counts: Record<VisualState, number>;
    total: number;
    comparisonsIncluded: number;
  };
  accessibility: {
    state: 'not-requested' | AccessibilityScan['status'];
    violationRules?: number;
    violationNodeEntries?: number;
    needsReviewRules?: number;
    needsReviewNodeEntries?: number;
  };
  /** About the images only: `incomplete` as soon as one recorded image could not be included. */
  evidenceCoverage: 'complete' | 'incomplete';
  gaps: string[];
}

export interface ReportProvenance {
  /** Revision of JourneyLedger when the RUN executed (not now). `null` = not recorded. */
  journeyLedgerRevisionAtRun: string | null;
  /** Whether the working tree had uncommitted changes then. Not recorded by this version. */
  journeyLedgerDirtyAtRun: boolean | null;
  /** The tested application's revision. Unknown unless something reliable recorded it. */
  targetRevision: string | null;
  /** The code that produced THIS report, at export time. Not proof of which code ran the run. */
  reportGenerator: { name: string; schemaVersion: number; revision: string | null };
  /** Commit links are only made when the repository and revision are both known. */
  repositoryUrl: string | null;
}

export interface ReportEnvironment {
  browserName?: string;
  browserVersion?: string;
  playwrightVersion?: string;
  os?: string;
  locale?: string;
  timezoneId?: string;
  colorScheme?: string;
  deviceScaleFactor?: number;
  viewport: { name: Viewport; width: number; height: number };
  capture: Record<string, string | number>;
}

export interface ReportOverview {
  reportId: string;
  generatedAt: string;
  runId: string;
  projectName: string;
  journeyName: string;
  baseUrl: string;
  viewport: Viewport;
  viewportSize: { width: number; height: number };
  runStatus: RunStatus;
  runStartedAt: string;
  runFinishedAt?: string;
  runDurationMs?: number;
}

/** The frozen report. Everything a renderer prints is in here. */
export interface ReportModel {
  schemaVersion: number;
  overview: ReportOverview;
  summary: ReportSummary;
  steps: ReportStep[];
  screenshots: ReportScreenshot[];
  visualRows: ReportVisualRow[];
  comparisons: ReportComparison[];
  accessibility: ReportAccessibility;
  environment: ReportEnvironment;
  provenance: ReportProvenance;
  assets: ReportAsset[];
  /** Things a reader must know before trusting the report. */
  limitations: string[];
  /** Run-level notes recorded while it executed. */
  runNotes: string[];
  runError?: { code: string; message: string };
  /** Selected references, frozen at generation. */
  selection: {
    comparisonIds: string[];
    comparisonSelection: 'explicit' | 'latest-at-generation';
    accessibilityScanId: string | null;
    screenshotIds: string[];
    baselineVersionIds: string[];
  };
}

/** What the list and the generate response carry. Small; the model is read on demand. */
export interface ReportRecord {
  id: string;
  runId: string;
  createdAt: string;
  schemaVersion: number;
  status: 'ready';
  projectName: string;
  journeyName: string;
  runStatus: RunStatus;
  runStartedAt: string;
  package: { fileName: string; byteSize: number; sha256: string };
  assetCount: number;
  evidenceCoverage: 'complete' | 'incomplete';
  warnings: string[];
  /** Single-run reports only. A comparison report has `comparison` instead. */
  summary?: ReportSummary;
  /**
   * Absent for an ordinary single-run report. `'comparison'` = an export of two runs (Day 17);
   * then `runIds` is the ordered pair [Run A, Run B]. For a comparison, `runId`, `runStatus`
   * and `runStartedAt` repeat Run A only so that older readers still parse the record; they do
   * not mean the report belongs to Run A alone.
   */
  kind?: 'comparison';
  runIds?: [string, string];
  comparison?: { runA: ComparisonPairRef; runB: ComparisonPairRef };
}

export interface ReportListItem extends ReportRecord {
  /** Is the ZIP still on disk? A report whose package vanished is shown as such. */
  packageAvailable: boolean;
}

export interface ReportDetail {
  record: ReportRecord;
  packageAvailable: boolean;
  /** Absent when the stored model file is missing (the record remains, the preview cannot). */
  model: ReportModel | null;
  /** Comparison reports only: the frozen comparison model (absent if the stored file is gone). */
  comparisonModel?: ComparisonReportModel | null;
}

/** Body of POST /api/reports. */
export interface GenerateReportInput {
  runId: string;
  /** Optional: use exactly these comparisons (each must belong to the run). */
  comparisonIds?: string[];
}

/** The manifest written into every package. It describes the frozen evidence. */
export interface ReportManifest {
  reportSchemaVersion: number;
  reportId: string;
  generatedAt: string;
  generator: ReportProvenance['reportGenerator'];
  runId: string;
  files: { path: string; description: string }[];
  selection: ReportModel['selection'];
  assets: (ReportAsset & { references: string[] })[];
  evidenceCoverage: ReportSummary['evidenceCoverage'];
  warnings: string[];
  howToOpen: string;
}

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  error: 'Error (run could not be completed)',
  interrupted: 'Interrupted',
};

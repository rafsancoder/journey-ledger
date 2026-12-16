/**
 * Comparison report types (Day 17), shared by the service and the browser.
 *
 * A comparison report is a frozen, offline copy of the Day 16 comparison of ONE ordered pair of
 * saved runs (Run A, Run B). It is built from the two runs' own saved records by the same model
 * the dashboard uses (`shared/runComparison.ts`), so the page and the report apply the same
 * interpretation rules. Building it never runs a journey, captures, compares pixels, scans or
 * approves anything.
 */

import type { ReportAsset, ReportImage } from './report.ts';
import type { RunComparison } from './runComparison.ts';
import type { CaptureKind, CaptureStatus } from './types.ts';

/** Bump when the shape of this model or of the exported files changes. */
export const COMPARISON_REPORT_SCHEMA_VERSION = 1;

/**
 * Limits for the WHOLE package, i.e. both runs together. A comparison that would exceed them is
 * refused, never silently cut down.
 */
export const COMPARISON_REPORT_LIMITS = {
  maxAssets: 200,
  maxTotalAssetBytes: 150 * 1024 * 1024,
} as const;

export type RunRole = 'A' | 'B';

/** One screenshot record of one of the two runs, with what became of its image file. */
export interface ComparisonShot {
  /** Short reference used inside the report, e.g. `A-S2` (run role, then order within that run). */
  ref: string;
  role: RunRole;
  runId: string;
  artifactId: string;
  stepId: string;
  position: number;
  kind: CaptureKind;
  status: CaptureStatus;
  capturedAt: string;
  width?: number;
  height?: number;
  reason?: string;
  image: ReportImage;
  alt: string;
}

/** An image file in the package, tied to the run, step and artifact it came from. */
export interface ComparisonAsset extends ReportAsset {
  role: RunRole;
  runId: string;
  stepId: string;
  artifactId: string;
  kind: CaptureKind;
  ref: string;
}

/** One recorded step of one run, for reading each run's list on its own. */
export interface ComparisonStepLine {
  position: number;
  stepId: string;
  label: string;
  outcome: string;
  message?: string;
}

export interface ComparisonReportModel {
  schemaVersion: number;
  kind: 'comparison';
  overview: {
    reportId: string;
    generatedAt: string;
    projectId: string;
    projectName: string;
    journeyId: string;
    journeyName: string;
  };
  /** The frozen output of `compareRuns(runA, runB)`. */
  comparison: RunComparison;
  /** SHA-256 of each run's canonical executable definition (the same text the comparison uses). */
  fingerprints: { a: string; b: string };
  /** Each run's own recorded step list (used when alignment is not reliable, and for reference). */
  runSteps: Record<RunRole, ComparisonStepLine[]>;
  /** Why a step has no screenshot record in a run (by role, then step id). */
  evidenceNotes: Record<RunRole, Record<string, string>>;
  screenshots: ComparisonShot[];
  assets: ComparisonAsset[];
  /** Recorded images that could not be included. Never filled in with anything else. */
  gaps: string[];
  limitations: string[];
  /** The code that produced THIS report. Not proof of what ran either run. */
  generator: { name: string; schemaVersion: number; revision: string | null };
}

/** What the record of a comparison report says about its pair. */
export interface ComparisonPairRef {
  id: string;
  status: string;
  startedAt: string;
}

/** Body of POST /api/reports/comparison. Only the two ids are accepted. */
export interface GenerateComparisonReportInput {
  runA: string;
  runB: string;
}

/** The manifest written into a comparison package. */
export interface ComparisonManifest {
  reportSchemaVersion: number;
  kind: 'comparison';
  reportId: string;
  generatedAt: string;
  generator: ComparisonReportModel['generator'];
  /** The ordered pair this report belongs to. */
  runs: {
    A: { id: string; status: string; startedAt: string };
    B: { id: string; status: string; startedAt: string };
  };
  project: { id: string; name: string };
  journey: { id: string; name: string };
  definition: { execution: 'same' | 'different'; fingerprints: { a: string; b: string } };
  files: { path: string; description: string }[];
  /** Run id, step id, artifact id, capture phase and packaged path for every image record. */
  evidence: {
    ref: string;
    role: RunRole;
    runId: string;
    stepId: string;
    artifactId: string;
    kind: CaptureKind;
    status: CaptureStatus;
    state: ReportImage['state'];
    path: string | null;
  }[];
  assets: (ComparisonAsset & { references: string[] })[];
  evidenceCoverage: 'complete' | 'incomplete';
  warnings: string[];
  howToOpen: string;
}

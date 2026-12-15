import { createHash } from 'node:crypto';
import { safeGuidanceUrl } from '../../shared/accessibility.ts';
import type {
  ReportAccessibility,
  ReportAsset,
  ReportComparison,
  ReportImage,
  ReportModel,
  ReportRuleFinding,
  ReportScreenshot,
  ReportStep,
  ReportSummary,
  ReportVisualRow,
} from '../../shared/report.ts';
import { REPORT_SCHEMA_VERSION } from '../../shared/report.ts';
import type {
  ScreenshotRecord,
  StepResult,
  StoreData,
  TestRun,
} from '../../shared/types.ts';
import { summariseEvidence } from '../../shared/types.ts';
import type {
  BaselineVersion,
  ComparisonRecord,
  StepVisual,
} from '../../shared/visual.ts';
import { summariseVisual } from '../../shared/visual.ts';
import { readPngSize } from '../artifacts.ts';
import { visualOfRun } from '../visual/visualManager.ts';

/**
 * Builds the ONE report model from a snapshot of recorded evidence and the image files that were
 * read for it. It is pure: no file or network access, no clock, no database. Everything it
 * needs is passed in, so the model is frozen by construction and the same input always gives the
 * same model.
 *
 * It never looks up "the current baseline": it uses only the comparisons chosen by the caller and
 * the exact baseline versions those comparisons recorded.
 */

/** What reading one image file gave. `bytes` is present only for `present`. */
export interface ImageProbe {
  state: 'present' | 'file-missing' | 'file-invalid';
  bytes?: Buffer;
  problem?: string;
}

export interface BuildInput {
  data: StoreData;
  run: TestRun;
  reportId: string;
  generatedAt: string;
  generator: { name: string; revision: string | null };
  /** The comparisons to include, already validated, at most one per screenshot. */
  comparisons: ComparisonRecord[];
  selectionMode: 'explicit' | 'latest-at-generation';
  /** Probes keyed by `${folder}/${artifactId}`. */
  probes: Map<string, ImageProbe>;
  baselineFolder: string;
  comparisonFolder: string;
}

export interface BuiltReport {
  model: ReportModel;
  /** Package path -> bytes, for every asset the model references. */
  assetFiles: Map<string, Buffer>;
  /** Package path -> human labels of what refers to it. */
  assetReferences: Map<string, string[]>;
}

export const probeKey = (folder: string, artifactId: string): string =>
  `${folder}/${artifactId}`;

const STEP_LABELS = {
  navigate: 'Navigate',
  click: 'Click',
  'assert-text': 'Assert text',
} as const;

function inputLines(step: StepResult): { label: string; value: string }[] {
  const s = step.step;
  switch (s.type) {
    case 'navigate':
      return [{ label: 'Path', value: s.path }];
    case 'click':
      return [{ label: 'Selector', value: s.selector }];
    case 'assert-text':
      return [
        { label: 'Selector', value: s.selector },
        { label: 'Expected text', value: s.expectedText },
      ];
  }
}

export function buildReport(input: BuildInput): BuiltReport {
  const { data, run } = input;
  const assets: ReportAsset[] = [];
  const assetFiles = new Map<string, Buffer>();
  const assetReferences = new Map<string, string[]>();
  const bySha = new Map<string, string>();

  /** Put an image in the package (once per distinct content) and describe the reference. */
  const place = (
    folder: string,
    artifactId: string,
    label: string,
    missingReason: string,
  ): ReportImage => {
    const probe = input.probes.get(probeKey(folder, artifactId));
    if (!probe || probe.state === 'file-missing') {
      return { state: 'file-missing', reason: missingReason };
    }
    if (probe.state === 'file-invalid' || !probe.bytes) {
      return {
        state: 'file-invalid',
        reason: `The image file was found but is not a usable PNG${probe.problem ? ` (${probe.problem})` : ''}.`,
      };
    }
    const sha256 = createHash('sha256').update(probe.bytes).digest('hex');
    let path = bySha.get(sha256);
    if (!path) {
      const size = readPngSize(probe.bytes);
      path = `assets/img-${String(assets.length + 1).padStart(3, '0')}-${sha256.slice(0, 8)}.png`;
      bySha.set(sha256, path);
      assets.push({
        path,
        sha256,
        byteSize: probe.bytes.length,
        width: size.width,
        height: size.height,
      });
      assetFiles.set(path, probe.bytes);
    }
    const refs = assetReferences.get(path) ?? [];
    refs.push(label);
    assetReferences.set(path, refs);
    return { state: 'present', asset: path };
  };

  const gaps: string[] = [];
  const limitations: string[] = [
    'This report summarises evidence that was recorded earlier. Generating it did not run the journey, take screenshots, compare images, scan a page or approve a baseline.',
    'It does not certify accessibility and does not prove that any visual difference is a defect or that a match is correct.',
  ];

  // ---- screenshots -------------------------------------------------------------------------
  const records = [...(run.evidence?.screenshots ?? [])].sort(
    (a, b) => a.position - b.position || a.capturedAt.localeCompare(b.capturedAt),
  );
  const refOfArtifact = new Map<string, string>();
  const screenshots: ReportScreenshot[] = records.map((shot: ScreenshotRecord, index) => {
    const ref = `S${index + 1}`;
    refOfArtifact.set(shot.id, ref);
    const what = `Step ${shot.position} screenshot (${shot.kind === 'failure' ? 'taken after the step failed' : 'taken after the step'})`;
    let image: ReportImage;
    if (shot.status === 'captured') {
      image = place(
        run.id,
        shot.id,
        `${ref}: ${what}`,
        'This screenshot was captured, but its image file was not available when the report was generated.',
      );
      if (image.state !== 'present')
        gaps.push(`${ref} (step ${shot.position}): ${image.reason}`);
    } else if (shot.status === 'failed') {
      image = {
        state: 'capture-failed',
        reason: shot.reason ?? 'The capture failed; no reason was recorded.',
      };
    } else {
      image = {
        state: 'capture-skipped',
        reason: shot.reason ?? 'The capture was skipped; no reason was recorded.',
      };
    }
    return {
      ref,
      artifactId: shot.id,
      stepId: shot.stepId,
      position: shot.position,
      kind: shot.kind,
      status: shot.status,
      capturedAt: shot.capturedAt,
      ...(shot.width === undefined ? {} : { width: shot.width }),
      ...(shot.height === undefined ? {} : { height: shot.height }),
      ...(shot.pageUrl === undefined ? {} : { pageUrl: shot.pageUrl }),
      ...(shot.reason === undefined ? {} : { reason: shot.reason }),
      image,
      alt:
        image.state === 'present'
          ? `${what} of ${run.journey.name}, ${shot.width ?? '?'} by ${shot.height ?? '?'} pixels, ${run.viewport} viewport`
          : `${what}: image not available`,
    };
  });

  // ---- steps -------------------------------------------------------------------------------
  const steps: ReportStep[] = run.steps.map((step) => {
    const mine = screenshots.filter((s) => s.stepId === step.stepId);
    const executed = step.status === 'passed' || step.status === 'failed';
    let screenshotNote: string | undefined;
    if (mine.length === 0) {
      screenshotNote = !run.evidence
        ? 'This run was recorded without screenshot evidence.'
        : executed
          ? 'No screenshot record exists for this step.'
          : 'No screenshot was captured because the step did not run.';
      if (executed && run.evidence) {
        gaps.push(
          `Step ${step.position}: no screenshot record exists for this executed step.`,
        );
      }
    }
    return {
      position: step.position,
      stepId: step.stepId,
      type: step.step.type,
      typeLabel: STEP_LABELS[step.step.type],
      input: inputLines(step),
      status: step.status,
      ...(step.durationMs === undefined ? {} : { durationMs: step.durationMs }),
      ...(step.message === undefined ? {} : { message: step.message }),
      screenshotRefs: mine.map((s) => s.ref),
      ...(screenshotNote === undefined ? {} : { screenshotNote }),
    };
  });

  const evidence = summariseEvidence(run);
  const shotUnavailable = screenshots.filter(
    (s) => s.status === 'captured' && s.image.state !== 'present',
  ).length;

  // ---- comparisons -------------------------------------------------------------------------
  const baselineVersions = new Map<string, BaselineVersion>(
    data.baselines.map((b) => [b.id, b]),
  );
  const comparisons: ReportComparison[] = input.comparisons.map((c, index) => {
    const ref = `C${index + 1}`;
    const baseline = baselineVersions.get(c.baseline.versionId);
    if (!baseline) {
      // The caller validates this; kept as a hard stop so a model can never claim a baseline it lacks.
      throw new Error(`Baseline version ${c.baseline.versionId} is not recorded.`);
    }
    const baselineImage = place(
      input.baselineFolder,
      baseline.imageArtifactId,
      `${ref}: baseline v${baseline.version} for step ${c.candidate.stepPosition}`,
      'The baseline image file was not available when the report was generated.',
    );
    if (baselineImage.state !== 'present') {
      gaps.push(`${ref} baseline v${baseline.version}: ${baselineImage.reason}`);
    }
    const shot = screenshots.find((s) => s.artifactId === c.candidate.artifactId);
    const current: ReportImage = shot
      ? shot.image
      : {
          state: 'file-missing',
          reason: 'The compared screenshot has no record in this run.',
        };
    let difference: ReportImage;
    if (c.diffArtifactId) {
      difference = place(
        input.comparisonFolder,
        c.diffArtifactId,
        `${ref}: difference image for step ${c.candidate.stepPosition}`,
        'The difference image was recorded, but its file was not available when the report was generated.',
      );
      if (difference.state !== 'present') {
        gaps.push(`${ref} difference image: ${difference.reason}`);
      }
    } else {
      difference = {
        state: 'not-applicable',
        reason:
          c.status === 'matched'
            ? 'No difference image was made: the images matched.'
            : 'No difference image was produced for this result.',
      };
    }
    return {
      ref,
      id: c.id,
      stepId: c.candidate.stepId,
      position: c.candidate.stepPosition,
      status: c.status,
      createdAt: c.createdAt,
      durationMs: c.durationMs,
      selection: input.selectionMode,
      baseline: {
        versionId: baseline.id,
        version: baseline.version,
        approvedAt: baseline.approvedAt,
        ...(baseline.note === undefined ? {} : { note: baseline.note }),
        sourceRunId: baseline.source.runId,
        sourceStepId: baseline.source.stepId,
        width: baseline.image.width,
        height: baseline.image.height,
        image: baselineImage,
        alt: `Baseline version ${baseline.version} for step ${c.candidate.stepPosition}`,
      },
      current: {
        screenshotRef: shot?.ref ?? null,
        image: current,
        alt: `Screenshot compared for step ${c.candidate.stepPosition}`,
      },
      difference: {
        image: difference,
        alt: `Difference image for step ${c.candidate.stepPosition}`,
      },
      ...(c.width === undefined ? {} : { width: c.width }),
      ...(c.height === undefined ? {} : { height: c.height }),
      ...(c.totalPixels === undefined ? {} : { totalPixels: c.totalPixels }),
      ...(c.differingPixels === undefined ? {} : { differingPixels: c.differingPixels }),
      ...(c.differencePercent === undefined
        ? {}
        : { differencePercent: c.differencePercent }),
      settings: structuredClone(c.settings),
      compatibility: structuredClone(c.compatibility),
      ...(c.reason === undefined ? {} : { reason: c.reason }),
    };
  });

  // ---- visual rows (one per comparable screenshot) -----------------------------------------
  const live = visualOfRun(data, run);
  const rows: ReportVisualRow[] = live.steps.map((row) => {
    const chosen = comparisons.find((c) => c.stepId === row.stepId);
    const shotRef = row.artifactId ? (refOfArtifact.get(row.artifactId) ?? null) : null;
    if (chosen) {
      const text =
        chosen.status === 'matched'
          ? `Compared with baseline v${chosen.baseline.version}: matched within the recorded tolerance.`
          : chosen.status === 'changed'
            ? `Compared with baseline v${chosen.baseline.version}: a visual change was detected. This is not necessarily a defect.`
            : chosen.status === 'incompatible'
              ? `Could not be compared with baseline v${chosen.baseline.version}: ${chosen.reason ?? 'the images or capture conditions did not fit.'}`
              : `The comparison with baseline v${chosen.baseline.version} did not complete: ${chosen.reason ?? 'processing failed.'}`;
      return {
        position: row.position,
        stepId: row.stepId,
        state: chosen.status,
        explanation: text,
        comparisonRef: chosen.ref,
        screenshotRef: shotRef,
      };
    }
    if (!row.artifactId) {
      return {
        position: row.position,
        stepId: row.stepId,
        state: 'not-compared',
        explanation: `No visual comparison was performed: ${row.reason ?? 'there is no screenshot to compare.'}`,
        comparisonRef: null,
        screenshotRef: null,
      };
    }
    if (row.activeBaseline) {
      return {
        position: row.position,
        stepId: row.stepId,
        state: 'not-compared',
        explanation:
          'No visual comparison was performed or selected for this screenshot, although an approved baseline existed when the report was generated.',
        comparisonRef: null,
        screenshotRef: shotRef,
      };
    }
    return {
      position: row.position,
      stepId: row.stepId,
      state: 'unreviewed',
      explanation:
        'No approved baseline existed for this step when the report was generated, so nothing could be compared.',
      comparisonRef: null,
      screenshotRef: shotRef,
    };
  });
  const visualSummary = summariseVisual(
    rows.map((r): StepVisual => ({
      stepId: r.stepId,
      position: r.position,
      stepType: '',
      state: r.state,
      canApprove: false,
      canCompare: false,
    })),
  );

  // ---- accessibility -----------------------------------------------------------------------
  const scan = run.accessibility;
  const toFinding = (rule: {
    id: string;
    impact: ReportRuleFinding['impact'];
    description: string;
    help: string;
    helpUrl: string;
    tags: string[];
    nodes: ReportRuleFinding['nodes'];
    nodeEntryCount: number;
  }): ReportRuleFinding => {
    const { helpUrl, ...rest } = rule;
    return structuredClone({ ...rest, helpLink: safeGuidanceUrl(helpUrl) });
  };
  const accessibility: ReportAccessibility = scan
    ? {
        requested: true,
        scan: {
          id: scan.id,
          status: scan.status,
          ...(scan.reason === undefined ? {} : { reason: scan.reason }),
          engine: { ...scan.engine },
          profile: structuredClone(scan.profile),
          ...(scan.checkpoint ? { checkpoint: { ...scan.checkpoint } } : {}),
          ...(scan.pageUrl === undefined ? {} : { pageUrl: scan.pageUrl }),
          viewport: { ...scan.viewport },
          ...(scan.startedAt === undefined ? {} : { startedAt: scan.startedAt }),
          ...(scan.completedAt === undefined ? {} : { completedAt: scan.completedAt }),
          ...(scan.budgetMs === undefined ? {} : { budgetMs: scan.budgetMs }),
          ...(scan.nearbyScreenshotId && refOfArtifact.has(scan.nearbyScreenshotId)
            ? {
                nearbyScreenshotRef: refOfArtifact.get(scan.nearbyScreenshotId) as string,
              }
            : {}),
        },
        ...(scan.results ? { counts: { ...scan.results.counts } } : {}),
        violations: (scan.results?.violations ?? []).map(toFinding),
        needsReview: (scan.results?.needsReview ?? []).map(toFinding),
        passedRuleIds: (scan.results?.passes ?? []).map((r) => r.id),
        inapplicableRuleIds: (scan.results?.inapplicable ?? []).map((r) => r.id),
      }
    : {
        requested: false,
        violations: [],
        needsReview: [],
        passedRuleIds: [],
        inapplicableRuleIds: [],
      };

  // ---- limitations -------------------------------------------------------------------------
  if (run.status !== 'passed') {
    limitations.push(
      run.status === 'failed'
        ? 'The journey failed: later steps did not run, so evidence for them does not exist.'
        : `The run ended as "${run.status}": its steps did not get a fair test.`,
    );
  }
  if (!run.evidence) {
    limitations.push(
      'This run was recorded without screenshot evidence (it predates screenshot capture).',
    );
  }
  if (evidence.status === 'incomplete') {
    limitations.push(
      `Screenshots are incomplete: ${evidence.captured} of ${evidence.expected} executed steps have a captured image.`,
    );
  }
  if (shotUnavailable > 0) {
    limitations.push(
      `${shotUnavailable} captured screenshot${shotUnavailable === 1 ? '' : 's'} could not be included because the image file was unavailable at export time. Nothing was substituted.`,
    );
  }
  if (rows.length > 0 && comparisons.length === 0) {
    limitations.push('No visual comparison is included in this report.');
  }
  if (!scan) {
    limitations.push(
      'Accessibility scanning was not requested for this run, so nothing is known about accessibility from this report.',
    );
  } else if (scan.status !== 'completed') {
    limitations.push(
      `The accessibility scan did not complete (${scan.status}${scan.reason ? `: ${scan.reason}` : ''}). This is not a result: nothing is known about the page's accessibility.`,
    );
  } else {
    limitations.push(
      'The accessibility scan is one automated pass over the main document of the final page state with a subset of WCAG rules. Manual assessment is still required.',
    );
  }
  const env = run.evidence?.environment;
  if (!env?.journeyLedgerRevision) {
    limitations.push(
      'The JourneyLedger revision that executed this run was not recorded.',
    );
  }
  limitations.push('The revision of the tested application is unknown.');

  // ---- summary -----------------------------------------------------------------------------
  const failed = run.steps.find((s) => s.status === 'failed');
  const summary: ReportSummary = {
    functional: {
      status: run.status,
      totalSteps: run.steps.length,
      passed: run.steps.filter((s) => s.status === 'passed').length,
      failed: run.steps.filter((s) => s.status === 'failed').length,
      skipped: run.steps.filter((s) => s.status === 'skipped').length,
      ...(failed ? { failedStep: failed.position } : {}),
      ...(failed?.message
        ? { message: failed.message }
        : run.error
          ? { message: run.error.message }
          : {}),
    },
    screenshots: {
      status: evidence.status,
      captured: evidence.captured,
      expected: evidence.expected,
      imagesPresent: screenshots.filter((s) => s.image.state === 'present').length,
      imagesUnavailable: shotUnavailable,
    },
    visual: {
      overall: rows.length === 0 ? 'none' : visualSummary.overall,
      counts: visualSummary.counts,
      total: rows.length,
      comparisonsIncluded: comparisons.length,
    },
    accessibility: scan
      ? {
          state: scan.status,
          ...(scan.results
            ? {
                violationRules: scan.results.counts.violationRules,
                violationNodeEntries: scan.results.counts.violationNodeEntries,
                needsReviewRules: scan.results.counts.needsReviewRules,
                needsReviewNodeEntries: scan.results.counts.needsReviewNodeEntries,
              }
            : {}),
        }
      : { state: 'not-requested' },
    evidenceCoverage: gaps.length === 0 ? 'complete' : 'incomplete',
    gaps,
  };

  const model: ReportModel = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    overview: {
      reportId: input.reportId,
      generatedAt: input.generatedAt,
      runId: run.id,
      projectName: run.project.name,
      journeyName: run.journey.name,
      baseUrl: run.project.baseUrl,
      viewport: run.viewport,
      viewportSize: { ...run.viewportSize },
      runStatus: run.status,
      runStartedAt: run.startedAt,
      ...(run.finishedAt === undefined ? {} : { runFinishedAt: run.finishedAt }),
      ...(run.durationMs === undefined ? {} : { runDurationMs: run.durationMs }),
    },
    summary,
    steps,
    screenshots,
    visualRows: rows,
    comparisons,
    accessibility,
    environment: {
      viewport: env ? { ...env.viewport } : { name: run.viewport, ...run.viewportSize },
      ...(env?.browserName === undefined ? {} : { browserName: env.browserName }),
      ...(env?.browserVersion === undefined
        ? {}
        : { browserVersion: env.browserVersion }),
      ...(env?.playwrightVersion === undefined
        ? {}
        : { playwrightVersion: env.playwrightVersion }),
      ...(env?.os === undefined ? {} : { os: env.os }),
      ...(env?.locale === undefined ? {} : { locale: env.locale }),
      ...(env?.timezoneId === undefined ? {} : { timezoneId: env.timezoneId }),
      ...(env?.colorScheme === undefined ? {} : { colorScheme: env.colorScheme }),
      ...(env?.deviceScaleFactor === undefined
        ? {}
        : { deviceScaleFactor: env.deviceScaleFactor }),
      capture: env
        ? Object.fromEntries(
            Object.entries(env.settings).map(([k, v]) => [k, v as string | number]),
          )
        : {},
    },
    provenance: {
      journeyLedgerRevisionAtRun: env?.journeyLedgerRevision ?? null,
      // Not recorded by any version so far: shown as "not recorded", never guessed.
      journeyLedgerDirtyAtRun: null,
      targetRevision: null,
      reportGenerator: {
        name: input.generator.name,
        schemaVersion: REPORT_SCHEMA_VERSION,
        revision: input.generator.revision,
      },
      // The repository's address is not recorded, so no commit links are made.
      repositoryUrl: null,
    },
    assets,
    limitations,
    runNotes: [...run.notes],
    ...(run.error ? { runError: { ...run.error } } : {}),
    selection: {
      comparisonIds: input.comparisons.map((c) => c.id),
      comparisonSelection: input.selectionMode,
      accessibilityScanId: scan?.id ?? null,
      screenshotIds: screenshots.map((s) => s.artifactId),
      baselineVersionIds: [...new Set(comparisons.map((c) => c.baseline.versionId))],
    },
  };
  return { model, assetFiles, assetReferences };
}

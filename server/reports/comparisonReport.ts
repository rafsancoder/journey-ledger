import { createHash } from 'node:crypto';
import { NOT_SCANNED_TEXT, SCAN_STATUS_LABELS } from '../../shared/accessibility.ts';
import type {
  ComparisonAsset,
  ComparisonManifest,
  ComparisonReportModel,
  ComparisonShot,
  RunRole,
} from '../../shared/comparisonReport.ts';
import { COMPARISON_REPORT_SCHEMA_VERSION } from '../../shared/comparisonReport.ts';
import type { ReportImage } from '../../shared/report.ts';
import { RUN_STATUS_LABELS } from '../../shared/report.ts';
import type { Agreement, ScanFacts, StepKind } from '../../shared/runComparison.ts';
import {
  OUTCOME_LABELS,
  compareRuns,
  describeStep,
  evidenceForStep,
  outcomeOf,
  outcomeSentence,
} from '../../shared/runComparison.ts';
import type { TestRun } from '../../shared/types.ts';
import { readPngSize } from '../artifacts.ts';
import type { ImageProbe } from './buildModel.ts';
import { probeKey } from './buildModel.ts';
import { HOW_TO_OPEN, formatDuration, formatTime } from './labels.ts';

/**
 * Builds ONE frozen comparison model for an ordered pair of saved runs, and ONE neutral document
 * (headings, paragraphs, tables, images) from it. The HTML and Markdown renderers only print that
 * document, so they cannot disagree with each other or with the manifest.
 *
 * Pure: no file, clock or network access. Interpretation is `compareRuns` from the shared model,
 * the same code the dashboard uses.
 */

export interface BuildComparisonInput {
  runA: TestRun;
  runB: TestRun;
  reportId: string;
  generatedAt: string;
  generator: { name: string; revision: string | null };
  /** Probes keyed by `${run id}/${artifact id}` (see `probeKey`). */
  probes: Map<string, ImageProbe>;
}

export interface BuiltComparison {
  model: ComparisonReportModel;
  assetFiles: Map<string, Buffer>;
  assetReferences: Map<string, string[]>;
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

export function buildComparisonReport(input: BuildComparisonInput): BuiltComparison {
  const { runA, runB } = input;
  const comparison = structuredClone(compareRuns(runA, runB));
  const assets: ComparisonAsset[] = [];
  const assetFiles = new Map<string, Buffer>();
  const assetReferences = new Map<string, string[]>();
  const gaps: string[] = [];
  const screenshots: ComparisonShot[] = [];
  const counters: Record<RunRole, number> = { A: 0, B: 0 };

  const runs: [RunRole, TestRun][] = [
    ['A', runA],
    ['B', runB],
  ];
  for (const [role, run] of runs) {
    const records = [...(run.evidence?.screenshots ?? [])].sort(
      (x, y) => x.position - y.position || x.capturedAt.localeCompare(y.capturedAt),
    );
    records.forEach((shot, index) => {
      const ref = `${role}-S${index + 1}`;
      const what = `Run ${role}, step ${shot.position} (${shot.kind === 'failure' ? 'taken after the step failed' : 'taken after the step'})`;
      let image: ReportImage;
      if (shot.status === 'captured') {
        const probe = input.probes.get(probeKey(run.id, shot.id));
        if (!probe || probe.state === 'file-missing') {
          image = {
            state: 'file-missing',
            reason:
              'This screenshot was captured, but its image file was not available when the report was generated.',
          };
        } else if (probe.state === 'file-invalid' || !probe.bytes) {
          image = {
            state: 'file-invalid',
            reason: `The image file was found but is not a usable PNG${probe.problem ? ` (${probe.problem})` : ''}.`,
          };
        } else {
          counters[role] += 1;
          const hash = createHash('sha256').update(probe.bytes).digest('hex');
          const size = readPngSize(probe.bytes);
          const path = `assets/${role.toLowerCase()}-${String(counters[role]).padStart(3, '0')}-${hash.slice(0, 8)}.png`;
          assets.push({
            path,
            sha256: hash,
            byteSize: probe.bytes.length,
            width: size.width,
            height: size.height,
            role,
            runId: run.id,
            stepId: shot.stepId,
            artifactId: shot.id,
            kind: shot.kind,
            ref,
          });
          assetFiles.set(path, probe.bytes);
          assetReferences.set(path, [`${ref}: ${what}`]);
          image = { state: 'present', asset: path };
        }
        if (image.state !== 'present') gaps.push(`${ref} (${what}): ${image.reason}`);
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
      screenshots.push({
        ref,
        role,
        runId: run.id,
        artifactId: shot.id,
        stepId: shot.stepId,
        position: shot.position,
        kind: shot.kind,
        status: shot.status,
        capturedAt: shot.capturedAt,
        ...(shot.width === undefined ? {} : { width: shot.width }),
        ...(shot.height === undefined ? {} : { height: shot.height }),
        ...(shot.reason === undefined ? {} : { reason: shot.reason }),
        image,
        alt:
          image.state === 'present'
            ? `${what} of ${run.journey.name}, ${shot.width ?? '?'} by ${shot.height ?? '?'} pixels`
            : `${what}: image not available`,
      });
    });
  }

  const evidenceNotes: Record<RunRole, Record<string, string>> = { A: {}, B: {} };
  const runSteps: ComparisonReportModel['runSteps'] = { A: [], B: [] };
  for (const [role, run] of runs) {
    for (const step of run.steps) {
      runSteps[role].push({
        position: step.position,
        stepId: step.stepId,
        label: describeStep(step.step),
        outcome: OUTCOME_LABELS[outcomeOf(step)],
        ...(step.message === undefined ? {} : { message: step.message }),
      });
      const view = evidenceForStep(run, step.stepId);
      if (view.state === 'no-evidence-record') {
        evidenceNotes[role][step.stepId] =
          `Run ${role} was recorded without screenshot evidence.`;
      } else if (view.state === 'none-recorded') {
        evidenceNotes[role][step.stepId] =
          `No screenshot record exists for this step in Run ${role}.`;
      }
    }
  }

  const model: ComparisonReportModel = {
    schemaVersion: COMPARISON_REPORT_SCHEMA_VERSION,
    kind: 'comparison',
    overview: {
      reportId: input.reportId,
      generatedAt: input.generatedAt,
      projectId: runA.project.id,
      projectName: runA.project.name,
      journeyId: runA.journey.id,
      journeyName: runA.journey.name,
    },
    comparison,
    fingerprints: {
      a: sha256(comparison.definition.canonicalA),
      b: sha256(comparison.definition.canonicalB),
    },
    runSteps,
    evidenceNotes,
    screenshots,
    assets,
    gaps,
    limitations: [
      'This report summarises two runs that were recorded earlier. Exporting it did not run the journey, take screenshots, compare images, scan a page or approve a baseline.',
      'Run A and Run B are the two runs chosen for this export, in that order. Neither is an approved baseline.',
      'It shows which recorded results are the same or different. It does not show why they differ, and it is not evidence of a regression, an accessibility fix or a change in speed.',
      'The tested application’s version is not recorded by JourneyLedger, so this report cannot say whether it changed between the runs.',
      'Screenshots are shown side by side exactly as saved. No difference between the two images is calculated, and no percentage from any baseline comparison is used.',
      'Dashboard-only features are not part of this export: the run pages, the full accessibility findings and each run’s own comparison with its approved baselines stay in JourneyLedger.',
    ],
    generator: {
      name: input.generator.name,
      schemaVersion: COMPARISON_REPORT_SCHEMA_VERSION,
      revision: input.generator.revision,
    },
  };
  return { model, assetFiles, assetReferences };
}

export function buildComparisonManifest(
  model: ComparisonReportModel,
  references: Map<string, string[]>,
): ComparisonManifest {
  const c = model.comparison;
  return {
    reportSchemaVersion: model.schemaVersion,
    kind: 'comparison',
    reportId: model.overview.reportId,
    generatedAt: model.overview.generatedAt,
    generator: model.generator,
    runs: {
      A: { id: c.a.id, status: c.a.status, startedAt: c.a.startedAt },
      B: { id: c.b.id, status: c.b.status, startedAt: c.b.startedAt },
    },
    project: { id: model.overview.projectId, name: model.overview.projectName },
    journey: { id: model.overview.journeyId, name: model.overview.journeyName },
    definition: { execution: c.definition.execution, fingerprints: model.fingerprints },
    files: [
      {
        path: 'index.html',
        description:
          'Static HTML comparison report. No scripts; needs the assets folder for images.',
      },
      {
        path: 'report.md',
        description:
          'The same report as Markdown, with relative image links into assets/.',
      },
      {
        path: 'manifest.json',
        description: 'This file: the ordered pair, the evidence mapping and warnings.',
      },
      {
        path: 'assets/',
        description:
          'The exact PNG images the report refers to: a-NNN-* from Run A, b-NNN-* from Run B.',
      },
    ],
    evidence: model.screenshots.map((s) => ({
      ref: s.ref,
      role: s.role,
      runId: s.runId,
      stepId: s.stepId,
      artifactId: s.artifactId,
      kind: s.kind,
      status: s.status,
      state: s.image.state,
      path: s.image.state === 'present' ? (s.image.asset ?? null) : null,
    })),
    assets: model.assets.map((a) => ({ ...a, references: references.get(a.path) ?? [] })),
    evidenceCoverage: model.gaps.length === 0 ? 'complete' : 'incomplete',
    warnings: model.gaps,
    howToOpen: HOW_TO_OPEN,
  };
}

// ----------------------------------------------------------------------------- the document

export type Block =
  | { t: 'h'; level: 1 | 2 | 3 | 4; text: string; id?: string }
  | { t: 'p'; text: string }
  | { t: 'note'; warn: boolean; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'table'; caption: string; head: string[]; rows: string[][] }
  | { t: 'image'; image: ReportImage; alt: string; caption: string }
  | { t: 'pair'; left: Block[]; right: Block[] };

const AGREEMENT: Record<Agreement, string> = {
  same: 'Same',
  different: 'Different',
  unknown: 'Unknown',
};

const KIND: Record<StepKind, string> = {
  matching: 'Same step',
  changed: 'Step definition changed',
  reordered: 'Moved to another position',
  'only-a': 'Only in Run A',
  'only-b': 'Only in Run B',
};

const orNotRecorded = (value: string | null | undefined): string =>
  value === null || value === undefined || value === '' ? 'Not recorded' : value;

function scanRows(a: ScanFacts, b: ScanFacts): string[][] {
  const text = (f: ScanFacts): string =>
    f.state === 'not-scanned' ? NOT_SCANNED_TEXT : (SCAN_STATUS_LABELS[f.status!] ?? '');
  const count = (f: ScanFacts, pick: (c: NonNullable<ScanFacts['counts']>) => number) =>
    f.counts ? String(pick(f.counts)) : 'No result (this is not zero findings)';
  return [
    ['Scan state', text(a), text(b)],
    ['Recorded reason', a.reason ?? 'None recorded', b.reason ?? 'None recorded'],
    [
      'Rules with reported violations',
      count(a, (c) => c.violationRules),
      count(b, (c) => c.violationRules),
    ],
    [
      'Recorded violation entries (elements, one per rule)',
      count(a, (c) => c.violationNodeEntries),
      count(b, (c) => c.violationNodeEntries),
    ],
    [
      'Rules with checks that need review (kept separate from violations)',
      count(a, (c) => c.needsReviewRules),
      count(b, (c) => c.needsReviewRules),
    ],
    [
      'Recorded needs-review entries',
      count(a, (c) => c.needsReviewNodeEntries),
      count(b, (c) => c.needsReviewNodeEntries),
    ],
    [
      'Entries the engine reported but this record does not keep',
      count(a, (c) => c.omittedNodeEntries),
      count(b, (c) => c.omittedNodeEntries),
    ],
    ['Engine', orNotRecorded(a.engine), orNotRecorded(b.engine)],
    ['Rule profile', orNotRecorded(a.profileId), orNotRecorded(b.profileId)],
    [
      'Scanned after step',
      a.checkpointPosition === null ? 'Not recorded' : String(a.checkpointPosition),
      b.checkpointPosition === null ? 'Not recorded' : String(b.checkpointPosition),
    ],
  ];
}

function shotBlocks(
  model: ComparisonReportModel,
  role: RunRole,
  stepId: string,
  present: boolean,
): Block[] {
  if (!present) {
    return [
      {
        t: 'image',
        image: {
          state: 'not-captured',
          reason: `The step is not present in Run ${role}, so there is no screenshot for it.`,
        },
        alt: '',
        caption: `Run ${role}`,
      },
    ];
  }
  const mine = model.screenshots.filter((s) => s.role === role && s.stepId === stepId);
  if (mine.length === 0) {
    return [
      {
        t: 'image',
        image: {
          state: 'not-captured',
          reason:
            model.evidenceNotes[role][stepId] ??
            `No screenshot record exists for this step in Run ${role}.`,
        },
        alt: '',
        caption: `Run ${role}`,
      },
    ];
  }
  return mine.map((s): Block => ({
    t: 'image',
    image: s.image,
    alt: s.alt,
    caption: `Run ${role} · ${s.ref} · step ${s.position} · ${s.kind === 'failure' ? 'failure screenshot' : 'taken after the step'} · captured ${formatTime(s.capturedAt)}${s.width !== undefined && s.height !== undefined ? ` · ${s.width}×${s.height} px` : ''}${s.status === 'captured' ? '' : ` · capture ${s.status}`}`,
  }));
}

export function buildDocument(model: ComparisonReportModel): Block[] {
  const c = model.comparison;
  const o = model.overview;
  const out: Block[] = [];

  out.push({ t: 'h', level: 1, text: `Run comparison report: ${o.journeyName}` });
  out.push({
    t: 'p',
    text: `Project ${o.projectName}. Run A ${c.a.id}. Run B ${c.b.id}. Report ${o.reportId}, generated ${formatTime(o.generatedAt)}.`,
  });
  out.push({
    t: 'note',
    warn: false,
    text: 'A frozen copy of the comparison of two saved runs, built from each run’s own saved record. Exporting it did not run the journey, take screenshots, compare images, scan a page or approve a baseline. It is a record, not a certification, and it does not say why anything differs.',
  });
  out.push({ t: 'note', warn: false, text: HOW_TO_OPEN });
  if (model.gaps.length > 0) {
    out.push({
      t: 'note',
      warn: true,
      text: `Evidence gaps: ${model.gaps.length} recorded image${model.gaps.length === 1 ? ' was' : 's were'} not available when this report was generated. Nothing was substituted, and the recorded run outcomes are unchanged.`,
    });
    out.push({ t: 'list', items: model.gaps });
  }

  // ---- overview
  out.push({ t: 'h', level: 2, text: 'Overview', id: 'overview' });
  const runRow = (label: string, pick: (f: typeof c.a) => string): string[] => [
    label,
    pick(c.a),
    pick(c.b),
  ];
  out.push({
    t: 'table',
    caption: 'The two runs, in the order chosen for this export',
    head: ['', 'Run A', 'Run B'],
    rows: [
      runRow('Run ID', (f) => f.id),
      runRow('Result', (f) => RUN_STATUS_LABELS[f.status]),
      runRow('Started', (f) => formatTime(f.startedAt)),
      runRow('Finished', (f) =>
        f.finishedAt ? formatTime(f.finishedAt) : 'Not recorded',
      ),
      runRow(
        'Viewport',
        (f) =>
          `${f.viewport}, ${f.viewportSize.width} × ${f.viewportSize.height} CSS pixels`,
      ),
      runRow(
        'Steps',
        (f) =>
          `${f.passedSteps} passed, ${f.failedSteps} failed, ${f.skippedSteps} skipped, ${f.notReachedSteps} not reached (of ${f.stepCount})`,
      ),
      runRow('Recorded duration (an observation of one run)', (f) =>
        f.durationMs === null ? 'Not recorded' : formatDuration(f.durationMs),
      ),
      runRow('Run error', (f) =>
        f.error ? `${f.error.code}: ${f.error.message}` : 'None recorded',
      ),
      runRow('Target address (as saved with the run)', (f) => f.baseUrl),
    ],
  });
  out.push({
    t: 'table',
    caption: 'Identity',
    head: ['Item', 'Value'],
    rows: [
      ['Project (as saved with Run A)', o.projectName],
      ['Journey (as saved with Run A)', o.journeyName],
      ['Project ID', o.projectId],
      ['Journey ID', o.journeyId],
      ['Report ID', o.reportId],
      ['Report generated', formatTime(o.generatedAt)],
      [
        'Report generator',
        `${model.generator.name}, schema ${model.generator.schemaVersion}, revision ${model.generator.revision ?? 'Not recorded'} (the code that produced this report, not proof of what ran either run)`,
      ],
    ],
  });
  out.push({ t: 'h', level: 3, text: 'Scope and limitations' });
  out.push({ t: 'list', items: model.limitations });

  // ---- compatibility
  out.push({
    t: 'h',
    level: 2,
    text: 'Can these runs be read side by side?',
    id: 'compatibility',
  });
  out.push({
    t: 'h',
    level: 3,
    text: `Journey definition (what the browser was told to do): ${c.definition.execution === 'same' ? 'Same' : 'Different'}`,
  });
  out.push(
    c.definition.differences.length === 0 && c.definition.informational.length === 0
      ? {
          t: 'p',
          text:
            c.definition.execution === 'same'
              ? 'Both runs saved the same address, viewport and step actions.'
              : 'The executable definitions differ; see the step list for each step that differs.',
        }
      : {
          t: 'list',
          items: [
            ...c.definition.differences,
            ...c.definition.informational.map(
              (i) => `${i} (does not change what the browser does)`,
            ),
          ],
        },
  );
  out.push({
    t: 'table',
    caption: 'Definition fingerprints (SHA-256 of the saved executable definition)',
    head: ['Run', 'Fingerprint'],
    rows: [
      ['Run A', model.fingerprints.a],
      ['Run B', model.fingerprints.b],
    ],
  });
  out.push({
    t: 'h',
    level: 3,
    text: `Capture and browser context (affects how screenshots look): ${AGREEMENT[c.context.screenshots]}`,
  });
  out.push({
    t: 'table',
    caption: 'Recorded context',
    head: ['Field', 'Run A', 'Run B', 'Agreement'],
    rows: c.context.fields.map((f) => [
      f.label,
      orNotRecorded(f.a),
      orNotRecorded(f.b),
      f.key === 'targetRevision'
        ? 'Unknown (never recorded)'
        : `${AGREEMENT[f.agreement]}${f.agreement === 'unknown' ? ' (a value missing from either run, or both, is not the same as equal)' : ''}`,
    ]),
  });
  out.push({
    t: 'p',
    text: 'A changed version of the tested application is a normal reason to compare two runs. JourneyLedger does not record it, so nothing here says whether it changed.',
  });
  out.push({
    t: 'h',
    level: 3,
    text: `Accessibility scan configuration: ${c.accessibility.comparable ? 'Compatible' : 'Not compatible, or not available for both runs'}`,
  });
  out.push(
    c.accessibility.reasons.length > 0
      ? { t: 'list', items: c.accessibility.reasons }
      : {
          t: 'p',
          text: 'Both scans completed with the same engine, rule profile, scope, viewport and journey step.',
        },
  );

  // ---- step results
  out.push({ t: 'h', level: 2, text: 'Step results', id: 'steps' });
  if (c.steps.reliable) {
    out.push({
      t: 'p',
      text: 'Steps are matched by their stable step ID, never by position or name. A matching ID does not by itself mean the step was unchanged, so the recorded action is compared too. An outcome that differs is a recorded difference, not an explanation.',
    });
    out.push({
      t: 'table',
      caption: 'Steps in both runs',
      head: [
        'Step',
        'Position A / B',
        'Match',
        'Outcome in Run A',
        'Outcome in Run B',
        'Reading',
      ],
      rows: c.steps.rows.map((r) => [
        r.label,
        `${r.positionA ?? '–'} / ${r.positionB ?? '–'}`,
        KIND[r.kind],
        OUTCOME_LABELS[r.aOutcome],
        OUTCOME_LABELS[r.bOutcome],
        outcomeSentence(r),
      ]),
    });
    const notes: string[] = [];
    for (const r of c.steps.rows) {
      for (const change of r.definitionChanges) notes.push(`${r.label}: ${change}`);
      if (r.cautionDefinitionChanged) {
        notes.push(
          `${r.label}: the step was defined differently, so these outcomes are not like for like.`,
        );
      }
      if (r.a?.message && r.aOutcome !== 'passed')
        notes.push(
          `${r.label}, Run A ${OUTCOME_LABELS[r.aOutcome].toLowerCase()}: ${r.a.message}`,
        );
      if (r.b?.message && r.bOutcome !== 'passed')
        notes.push(
          `${r.label}, Run B ${OUTCOME_LABELS[r.bOutcome].toLowerCase()}: ${r.b.message}`,
        );
    }
    out.push(
      notes.length > 0
        ? { t: 'list', items: notes }
        : {
            t: 'p',
            text: 'No definition changes or failure messages were recorded for these steps.',
          },
    );
  } else {
    out.push({
      t: 'note',
      warn: true,
      text: `The steps could not be aligned reliably (${c.steps.reason}). Each run’s recorded list is shown separately.`,
    });
    for (const role of ['A', 'B'] as const) {
      out.push({
        t: 'table',
        caption: `Run ${role} recorded steps`,
        head: ['Position', 'Step', 'Outcome', 'Recorded message'],
        rows: model.runSteps[role].map((s) => [
          String(s.position),
          s.label,
          s.outcome,
          s.message ?? 'None recorded',
        ]),
      });
    }
  }

  // ---- screenshots
  out.push({ t: 'h', level: 2, text: 'Screenshot evidence', id: 'screenshots' });
  out.push({
    t: 'p',
    text: 'Each image is the exact file saved by that run, shown as saved. They are placed side by side for inspection only: no difference between them is calculated.',
  });
  if (c.steps.reliable) {
    c.steps.rows.forEach((r, index) => {
      out.push({
        t: 'h',
        level: 3,
        text: `Step ${index + 1}: ${r.label}`,
      });
      out.push({ t: 'p', text: outcomeSentence(r) });
      out.push({
        t: 'pair',
        left: shotBlocks(model, 'A', r.stepId, r.a !== null),
        right: shotBlocks(model, 'B', r.stepId, r.b !== null),
      });
    });
  } else {
    for (const role of ['A', 'B'] as const) {
      out.push({ t: 'h', level: 3, text: `Run ${role}` });
      for (const s of model.runSteps[role]) {
        out.push({ t: 'h', level: 4, text: `Step ${s.position}: ${s.label}` });
        out.push(...shotBlocks(model, role, s.stepId, true));
      }
    }
  }

  // ---- accessibility
  out.push({ t: 'h', level: 2, text: 'Accessibility results', id: 'accessibility' });
  out.push({
    t: 'p',
    text: 'A scan is an automated check of one page state, not an accessibility audit. Violations and checks that need review are separate. A run that was not scanned, or whose scan was skipped, timed out or failed, has no result: that is not zero findings.',
  });
  out.push({
    t: 'table',
    caption: 'Recorded scans, each shown on its own',
    head: ['', 'Run A', 'Run B'],
    rows: scanRows(c.accessibility.a, c.accessibility.b),
  });
  if (c.accessibility.comparable) {
    out.push({
      t: 'table',
      caption:
        'Recorded counts, compared (both scans completed with compatible settings)',
      head: ['Count', 'Run A', 'Run B', 'B minus A'],
      rows: c.accessibility.deltas.map((d) => [
        d.label,
        String(d.a),
        String(d.b),
        `${d.difference > 0 ? '+' : ''}${d.difference}`,
      ]),
    });
    if (c.accessibility.reasons.length > 0)
      out.push({ t: 'list', items: c.accessibility.reasons });
  } else {
    out.push({
      t: 'note',
      warn: false,
      text: 'Counts are shown separately and not compared (see the reasons in the compatibility section).',
    });
  }
  out.push({
    t: 'p',
    text: 'A count that is lower or higher is not evidence that anything was fixed or newly broken: the same rule can appear for different elements, and different rules for the same one. The full findings are not part of this export; they stay in JourneyLedger with each run.',
  });

  return out;
}

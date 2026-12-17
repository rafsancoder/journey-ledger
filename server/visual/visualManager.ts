import { createHash, randomUUID } from 'node:crypto';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import type { StepResult, StoreData, TestRun } from '../../shared/types.ts';
import type {
  ApproveBaselineInput,
  BaselineVersion,
  ComparisonDetail,
  ComparisonRecord,
  ComparisonStatus,
  CompareOutcome,
  MatchScope,
  RunVisual,
  StepVisual,
  VisualOverview,
  VisualState,
} from '../../shared/visual.ts';
import {
  canonicalDefinition,
  captureContextOf,
  compareContexts,
  scopeKeyOf,
  summariseVisual,
} from '../../shared/visual.ts';
import type { ArtifactStore } from '../artifacts.ts';
import { isSafeArtifactId } from '../artifacts.ts';
import type { JsonStore } from '../store.ts';
import { BASELINE_FOLDER, COMPARISON_FOLDER, NotFoundError } from '../store.ts';
import {
  compareImages,
  decodePng,
  effectiveSettings,
  ImageProblem,
  sha256,
} from './compare.ts';

/** A request the visual workflow refuses. `status` is the HTTP status the API answers with. */
export class VisualError extends Error {
  readonly status: 400 | 404 | 409 | 422;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;
  constructor(
    status: 400 | 404 | 409 | 422,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'VisualError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Hash of the executable definition, taken from the run's SAVED snapshot. */
export const fingerprintOf = (run: TestRun): string =>
  createHash('sha256')
    .update(canonicalDefinition(run.project, run.journey))
    .digest('hex');

export function scopeOf(run: TestRun, stepId: string): MatchScope {
  return {
    projectId: run.projectId,
    journeyId: run.journeyId,
    stepId,
    viewport: run.viewport,
    fingerprint: fingerprintOf(run),
  };
}

const MAX_NOTE_LENGTH = 500;

interface Candidate {
  step: StepResult;
  artifactId: string;
}

/** Why a screenshot cannot be a candidate at all (not a baseline, not a comparison). */
function candidateProblem(run: TestRun, step: StepResult): string | null {
  const shot = run.evidence?.screenshots.find(
    (s) => s.stepId === step.stepId && s.kind === 'after-step',
  );
  if (step.status !== 'passed')
    return 'Only a step that passed has a screenshot that can be used.';
  if (!run.evidence) return 'Screenshots were not captured for this run.';
  if (!shot) return 'This step has no after-step screenshot.';
  if (shot.status !== 'captured')
    return `The screenshot was not captured (${shot.reason ?? shot.status}).`;
  return null;
}

function candidateOf(run: TestRun, step: StepResult): Candidate | null {
  if (candidateProblem(run, step) !== null) return null;
  const shot = run.evidence?.screenshots.find(
    (s) => s.stepId === step.stepId && s.kind === 'after-step' && s.status === 'captured',
  );
  return shot ? { step, artifactId: shot.id } : null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export interface VisualManagerOptions {
  store: JsonStore;
  artifacts: ArtifactStore;
  now?: () => Date;
  newId?: () => string;
}

/**
 * Baseline approval and comparison of EXISTING screenshots. Nothing here starts a browser,
 * recaptures a page, edits an image, or approves anything on its own: a baseline exists only
 * because someone called `approveBaseline`, and a comparison only measures.
 */
export class VisualManager {
  readonly #store: JsonStore;
  readonly #artifacts: ArtifactStore;
  readonly #now: () => Date;
  readonly #newId: () => string;
  #comparing = false;

  constructor(options: VisualManagerOptions) {
    this.#store = options.store;
    this.#artifacts = options.artifacts;
    this.#now = options.now ?? (() => new Date());
    this.#newId = options.newId ?? (() => randomUUID());
  }

  // ---------------------------------------------------------------- approval

  /**
   * Make a screenshot the approved baseline for its scope. Every check is repeated here, on the
   * server, whatever the page showed. The image is copied into the baseline's own file first;
   * the record is published only after that copy is safely on disk.
   */
  async approveBaseline(raw: unknown): Promise<BaselineVersion> {
    const input = this.#parseApproval(raw);
    const run = await this.#store
      .getRun(input.runId)
      .catch(rethrowNotFound('Run not found.'));

    if (run.status !== 'passed' || !run.finishedAt) {
      throw new VisualError(
        422,
        'not_eligible',
        'Only a screenshot from a run that finished and passed can become a baseline.',
      );
    }
    const step = run.steps.find((s) => s.stepId === input.stepId);
    if (!step)
      throw new VisualError(404, 'not_found', 'That step is not part of this run.');
    if (step.status !== 'passed') {
      throw new VisualError(
        422,
        'not_eligible',
        'The step did not pass, so its screenshot cannot be approved.',
      );
    }
    const shot = run.evidence?.screenshots.find((s) => s.id === input.artifactId);
    if (!shot || shot.runId !== run.id || shot.stepId !== step.stepId) {
      throw new VisualError(
        422,
        'not_eligible',
        'That screenshot does not belong to this step of this run.',
      );
    }
    if (shot.kind !== 'after-step' || shot.status !== 'captured') {
      throw new VisualError(
        422,
        'not_eligible',
        'Only a successful after-step screenshot can become a baseline. Failure screenshots cannot.',
      );
    }
    const contextResult = captureContextOf(run.evidence?.environment);
    if (!contextResult.ok) {
      throw new VisualError(
        422,
        'context_unknown',
        `A baseline cannot be approved because the capture conditions were not fully recorded (missing: ${contextResult.missing.join(', ')}). Comparison could not be established confidently.`,
      );
    }

    let bytes: Buffer;
    try {
      bytes = await this.#artifacts.read(run.id, shot.id);
    } catch {
      throw new VisualError(
        422,
        'image_missing',
        'The screenshot file is missing, so it cannot be approved.',
      );
    }
    let decoded;
    try {
      decoded = decodePng(bytes, 'current');
    } catch (error) {
      throw new VisualError(422, 'image_invalid', (error as Error).message);
    }
    const expected = run.viewportSize;
    if (decoded.width !== expected.width || decoded.height !== expected.height) {
      throw new VisualError(
        422,
        'image_invalid',
        `The screenshot is ${decoded.width}×${decoded.height} px but the run's viewport is ${expected.width}×${expected.height}, so it cannot be approved.`,
      );
    }

    const scope = scopeOf(run, step.stepId);
    const scopeKey = scopeKeyOf(scope);
    const imageArtifactId = this.#newId();
    await this.#artifacts.write(BASELINE_FOLDER, imageArtifactId, bytes);
    try {
      return await this.#store.addBaseline(
        {
          id: this.#newId(),
          scopeKey,
          scope,
          approvedAt: this.#now().toISOString(),
          ...(input.note ? { note: input.note } : {}),
          source: { runId: run.id, stepId: step.stepId, artifactId: shot.id },
          imageArtifactId,
          image: {
            width: decoded.width,
            height: decoded.height,
            byteSize: bytes.length,
            sha256: sha256(bytes),
          },
          context: contextResult.context,
          labels: {
            projectName: run.project.name,
            journeyName: run.journey.name,
            stepPosition: step.position,
            stepType: step.step.type,
          },
        },
        input.expectedActiveVersionId,
      );
    } catch (error) {
      await this.#artifacts.remove(BASELINE_FOLDER, imageArtifactId); // no orphan copy
      throw error;
    }
  }

  #parseApproval(raw: unknown): ApproveBaselineInput {
    const fields: Record<string, string> = {};
    const body = isRecord(raw) ? raw : {};
    for (const key of ['runId', 'stepId', 'artifactId'] as const) {
      if (!isSafeArtifactId(body[key])) fields[key] = 'This is required.';
    }
    const expected = body.expectedActiveVersionId;
    if (expected !== null && !isSafeArtifactId(expected)) {
      fields.expectedActiveVersionId =
        'Send the baseline version you saw as active, or null if there was none.';
    }
    let note: string | undefined;
    if (body.note !== undefined && body.note !== null && body.note !== '') {
      if (typeof body.note !== 'string' || body.note.length > MAX_NOTE_LENGTH) {
        fields.note = `The note must be text of at most ${MAX_NOTE_LENGTH} characters.`;
      } else {
        note = body.note.trim() || undefined;
      }
    }
    if (Object.keys(fields).length > 0) {
      throw new VisualError(
        400,
        'validation',
        'The submitted data is not valid.',
        fields,
      );
    }
    return {
      runId: body.runId as string,
      stepId: body.stepId as string,
      artifactId: body.artifactId as string,
      expectedActiveVersionId: expected as string | null,
      ...(note ? { note } : {}),
    };
  }

  // -------------------------------------------------------------- comparison

  /**
   * Compare a run's screenshots with their active baselines. Sequential, one request at a time.
   * Results that are not comparisons (no baseline yet, ineligible) are returned but not stored.
   */
  async compare(raw: unknown): Promise<CompareOutcome[]> {
    const body = isRecord(raw) ? raw : {};
    const fields: Record<string, string> = {};
    if (!isSafeArtifactId(body.runId)) fields.runId = 'Choose a run to compare.';
    if (body.stepId !== undefined && !isSafeArtifactId(body.stepId))
      fields.stepId = 'Not a valid step id.';
    if (Object.keys(fields).length > 0) {
      throw new VisualError(
        400,
        'validation',
        'The submitted data is not valid.',
        fields,
      );
    }
    if (this.#comparing) {
      throw new VisualError(
        409,
        'compare_busy',
        'A comparison is already being processed. Try again in a moment.',
      );
    }
    this.#comparing = true;
    try {
      const run = await this.#store
        .getRun(body.runId as string)
        .catch(rethrowNotFound('Run not found.'));
      let steps: StepResult[];
      if (body.stepId !== undefined) {
        const one = run.steps.find((s) => s.stepId === body.stepId);
        if (!one)
          throw new VisualError(404, 'not_found', 'That step is not part of this run.');
        steps = [one];
      } else {
        steps = run.steps.filter((s) => s.status === 'passed');
      }
      const outcomes: CompareOutcome[] = [];
      for (const step of steps) {
        outcomes.push(await this.#compareStep(run, step));
        await yieldToEventLoop(); // never hold the event loop across several images
      }
      return outcomes;
    } finally {
      this.#comparing = false;
    }
  }

  async #compareStep(run: TestRun, step: StepResult): Promise<CompareOutcome> {
    const skipped = (state: VisualState, reason: string): CompareOutcome => ({
      stepId: step.stepId,
      position: step.position,
      kind: 'skipped',
      state,
      reason,
    });

    const problem = candidateProblem(run, step);
    const candidate = candidateOf(run, step);
    if (problem !== null || !candidate) {
      return skipped('not-compared', problem ?? 'This screenshot cannot be compared.');
    }

    const data = await this.#store.snapshot();
    const scope = scopeOf(run, step.stepId);
    const scopeKey = scopeKeyOf(scope);
    const activeId = data.activeBaselines[scopeKey];
    const baseline = activeId ? data.baselines.find((b) => b.id === activeId) : undefined;
    if (!baseline) return skipped('unreviewed', unreviewedReason(data, scope));
    // From here on the baseline version is pinned: a newer approval cannot change this result.

    if (baseline.source.artifactId === candidate.artifactId) {
      return skipped(
        'not-compared',
        'This is the very image the baseline was approved from. Comparing it with itself would prove nothing, so it was not compared.',
      );
    }

    const started = Date.now();
    const base = {
      id: this.#newId(),
      candidate: {
        runId: run.id,
        stepId: step.stepId,
        stepPosition: step.position,
        artifactId: candidate.artifactId,
        scopeKey,
      },
      baseline: {
        versionId: baseline.id,
        version: baseline.version,
        artifactId: baseline.imageArtifactId,
        approvedAt: baseline.approvedAt,
      },
      settings: effectiveSettings(),
    };
    const finish = async (
      status: ComparisonStatus,
      extra: Partial<ComparisonRecord> & Pick<ComparisonRecord, 'compatibility'>,
    ): Promise<CompareOutcome> => {
      const record: ComparisonRecord = {
        ...base,
        createdAt: this.#now().toISOString(),
        durationMs: Date.now() - started,
        status,
        ...extra,
      };
      try {
        await this.#store.addComparison(record);
      } catch (error) {
        if (record.diffArtifactId)
          await this.#artifacts.remove(COMPARISON_FOLDER, record.diffArtifactId);
        throw error;
      }
      return {
        stepId: step.stepId,
        position: step.position,
        kind: 'compared',
        comparison: record,
      };
    };

    // 1. Compatibility of the capture conditions, from what each run recorded.
    const candidateContext = captureContextOf(run.evidence?.environment);
    if (!candidateContext.ok) {
      const reason = `Comparison could not be established confidently: the capture conditions of this run were not fully recorded (missing: ${candidateContext.missing.join(', ')}).`;
      return finish('incompatible', {
        compatibility: { compatible: false, reasons: [reason], notes: [] },
        reason,
      });
    }
    const compatibility = compareContexts(baseline.context, candidateContext.context);
    if (!compatibility.compatible) {
      return finish('incompatible', {
        compatibility,
        reason: `The capture conditions differ, so the images were not compared. ${compatibility.reasons.join(' ')}`,
      });
    }

    // 2. Read both files. A missing or damaged file is an error, never a pass.
    let baselineBytes: Buffer;
    let currentBytes: Buffer;
    try {
      baselineBytes = await this.#artifacts.read(
        BASELINE_FOLDER,
        baseline.imageArtifactId,
      );
    } catch {
      return finish('error', {
        compatibility,
        reason: 'The baseline image file is missing.',
      });
    }
    try {
      currentBytes = await this.#artifacts.read(run.id, candidate.artifactId);
    } catch {
      return finish('error', {
        compatibility,
        reason: 'The current screenshot file is missing.',
      });
    }
    if (sha256(baselineBytes) !== baseline.image.sha256) {
      return finish('error', {
        compatibility,
        reason:
          'The baseline image no longer matches the file that was approved (its contents changed on disk).',
      });
    }

    // 3. Compare. Nothing is resized: a different size is incompatibility, not a result.
    let result;
    try {
      result = compareImages(baselineBytes, currentBytes);
    } catch (error) {
      const reason =
        error instanceof ImageProblem
          ? error.message
          : `Comparison failed: ${(error as Error).message.split('\n')[0]}`;
      return finish('error', { compatibility, reason });
    }
    if (result.kind === 'size-mismatch') {
      const reason = `The images have different sizes (baseline ${result.baseline.width}×${result.baseline.height} px, current ${result.current.width}×${result.current.height} px). They are never resized to fit, so this is not a visual match.`;
      return finish('incompatible', {
        compatibility: { ...compatibility, compatible: false, reasons: [reason] },
        reason,
      });
    }

    const counts = {
      width: result.width,
      height: result.height,
      totalPixels: result.totalPixels,
      differingPixels: result.differingPixels,
      differencePercent: result.differencePercent,
    };
    const diffArtifactId = this.#newId();
    try {
      await this.#artifacts.write(COMPARISON_FOLDER, diffArtifactId, result.diffPng);
    } catch (error) {
      // No saved difference image, so this is not a completed comparison.
      return finish('error', {
        compatibility,
        ...counts,
        reason: `The difference image could not be saved (${(error as Error).message.split('\n')[0]}), so the comparison is not complete.`,
      });
    }
    const status: ComparisonStatus =
      result.differingPixels <= base.settings.allowedDifferingPixels
        ? 'matched'
        : 'changed';
    return finish(status, { compatibility, ...counts, diffArtifactId });
  }

  // ------------------------------------------------------------------- reads

  /** Visual state of every screenshot of a run, from one consistent snapshot. */
  async runVisual(runId: string): Promise<RunVisual> {
    const data = await this.#store.snapshot();
    const run = data.runs.find((r) => r.id === runId);
    if (!run) throw new NotFoundError('Run not found.');
    return visualOfRun(data, run);
  }

  async overview(): Promise<VisualOverview> {
    const data = await this.#store.snapshot();
    const byStart = (a: { startedAt: string }, b: { startedAt: string }) =>
      b.startedAt.localeCompare(a.startedAt);
    const runs = [...data.runs]
      .filter((r) => r.status !== 'running' && (r.evidence?.screenshots.length ?? 0) > 0)
      .sort(byStart)
      .slice(0, 30)
      .map((run) => {
        const visual = visualOfRun(data, run);
        return {
          runId: run.id,
          journeyId: run.journeyId,
          journeyName: run.journey.name,
          projectName: run.project.name,
          viewport: run.viewport,
          runStatus: run.status,
          startedAt: run.startedAt,
          summary: visual.summary,
          shots: visual.steps.flatMap((step) =>
            step.artifactId === undefined
              ? []
              : [
                  {
                    stepPosition: step.position,
                    artifactId: step.artifactId,
                    state: step.state,
                  },
                ],
          ),
        };
      });
    const comparisons = [...data.comparisons]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50)
      .map((comparison) => {
        const run = data.runs.find((r) => r.id === comparison.candidate.runId);
        const baseline = data.baselines.find(
          (b) => b.id === comparison.baseline.versionId,
        );
        return {
          comparison,
          journeyName:
            run?.journey.name ?? baseline?.labels.journeyName ?? 'Unknown journey',
          projectName:
            run?.project.name ?? baseline?.labels.projectName ?? 'Unknown project',
          viewport: run?.viewport ?? baseline?.scope.viewport ?? 'desktop',
          runStartedAt: run?.startedAt ?? comparison.createdAt,
        };
      });
    const active = new Set(Object.values(data.activeBaselines));
    const baselines = [...data.baselines]
      .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))
      .slice(0, 100)
      .map((baseline) => ({ baseline, isActive: active.has(baseline.id) }));
    return { runs, comparisons, baselines };
  }

  /** One stored comparison with the exact baseline version it used (not the current one). */
  async comparisonDetail(id: string): Promise<ComparisonDetail> {
    const data = await this.#store.snapshot();
    const comparison = data.comparisons.find((c) => c.id === id);
    if (!comparison) throw new NotFoundError('Comparison not found.');
    const baseline = data.baselines.find((b) => b.id === comparison.baseline.versionId);
    const run = data.runs.find((r) => r.id === comparison.candidate.runId);
    if (!baseline || !run)
      throw new NotFoundError('The records behind this comparison are missing.');
    return {
      comparison,
      baseline,
      run: {
        id: run.id,
        startedAt: run.startedAt,
        status: run.status,
        viewport: run.viewport,
        journeyName: run.journey.name,
        projectName: run.project.name,
        journeyId: run.journeyId,
      },
    };
  }
}

const rethrowNotFound =
  (message: string) =>
  (error: unknown): never => {
    if (error instanceof NotFoundError) throw new VisualError(404, 'not_found', message);
    throw error;
  };

/** Plain-language reason there is no active baseline for this scope. */
function unreviewedReason(data: StoreData, scope: MatchScope): string {
  const sameStepOtherDefinition = data.baselines.some(
    (b) =>
      b.scope.projectId === scope.projectId &&
      b.scope.journeyId === scope.journeyId &&
      b.scope.stepId === scope.stepId &&
      b.scope.viewport === scope.viewport &&
      b.scope.fingerprint !== scope.fingerprint,
  );
  return sameStepOtherDefinition
    ? "The journey's executable steps (or its project's address) changed since a baseline was approved here, so that baseline no longer applies. Review this screenshot and approve it for the new definition."
    : 'No approved baseline exists for this step, viewport and journey definition yet. Review the screenshot and approve it to create one.';
}

/** Compute the viewer's rows for one run from a snapshot (pure: no I/O). */
export function visualOfRun(data: StoreData, run: TestRun): RunVisual {
  const contextOk = captureContextOf(run.evidence?.environment);
  const steps: StepVisual[] = run.steps
    .filter((s) => s.status === 'passed')
    .map((step): StepVisual => {
      const scope = scopeOf(run, step.stepId);
      const scopeKey = scopeKeyOf(scope);
      const problem = candidateProblem(run, step);
      const candidate = candidateOf(run, step);
      const row: StepVisual = {
        stepId: step.stepId,
        position: step.position,
        stepType: step.step.type,
        scopeKey,
        state: 'not-compared',
        canApprove: false,
        canCompare: false,
      };
      if (problem !== null || !candidate) {
        row.reason = problem ?? 'No screenshot.';
        row.approveBlockedReason = row.reason;
        return row;
      }
      row.artifactId = candidate.artifactId;
      if (run.status !== 'passed') {
        row.approveBlockedReason =
          'Only screenshots from a run that passed can become baselines.';
      } else if (!contextOk.ok) {
        row.approveBlockedReason = `The capture conditions were not fully recorded (missing: ${contextOk.missing.join(', ')}).`;
      } else {
        row.canApprove = true;
      }

      const activeId = data.activeBaselines[scopeKey];
      const baseline = activeId
        ? data.baselines.find((b) => b.id === activeId)
        : undefined;
      if (baseline) row.activeBaseline = baseline;
      // Approving the very screenshot that is already the active baseline would only add an
      // identical version, so it is not offered.
      if (
        baseline &&
        row.canApprove &&
        baseline.source.runId === run.id &&
        baseline.source.artifactId === candidate.artifactId
      ) {
        row.canApprove = false;
        row.approveBlockedReason = `This screenshot is already the active baseline (v${baseline.version}).`;
      }
      const latest = [...data.comparisons]
        .filter((c) => c.candidate.runId === run.id && c.candidate.stepId === step.stepId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .at(-1);
      if (latest) row.latestComparison = latest;

      if (latest) {
        row.state = latest.status;
        if (latest.reason) row.reason = latest.reason;
      } else if (baseline) {
        row.state = 'not-compared';
        row.reason =
          baseline.source.artifactId === candidate.artifactId
            ? 'This is the screenshot the active baseline was approved from. It is not compared with itself; run the journey again to check it.'
            : 'A baseline exists, but this screenshot has not been compared yet.';
      } else {
        row.state = 'unreviewed';
        row.reason = unreviewedReason(data, scope);
      }
      row.canCompare =
        baseline !== undefined && baseline.source.artifactId !== candidate.artifactId;
      return row;
    });
  return { runId: run.id, steps, summary: summariseVisual(steps) };
}

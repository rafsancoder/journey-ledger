import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import type { RunnerInfo, TestRun } from '../../shared/types.ts';
import { SCREENSHOT_PROFILE, VIEWPORT_SIZES } from '../../shared/types.ts';
import { newScanRecord } from '../accessibility/engine.ts';
import { ArtifactStore } from '../artifacts.ts';
import type { JsonStore } from '../store.ts';
import { BASELINE_FOLDER, COMPARISON_FOLDER } from '../store.ts';
import type { RunnerLimits } from './config.ts';
import { checkTarget } from './config.ts';
import type { ExecuteDeps } from './executeRun.ts';
import { executeRun, newStepResults } from './executeRun.ts';

/** Another run is in progress; only one runs at a time. */
export class RunnerBusyError extends Error {
  readonly activeRunId: string | null;
  constructor(activeRunId: string | null) {
    super('Another run is already in progress. Wait for it to finish, then try again.');
    this.name = 'RunnerBusyError';
    this.activeRunId = activeRunId;
  }
}

/** The journey cannot be run (too long, or its target is not approved). */
export class RunRejectedError extends Error {
  readonly code: 'too_many_steps' | 'unsupported_target' | 'accessibility_unavailable';
  constructor(
    code: 'too_many_steps' | 'unsupported_target' | 'accessibility_unavailable',
    message: string,
  ) {
    super(message);
    this.name = 'RunRejectedError';
    this.code = code;
  }
}

export interface RunManagerOptions {
  store: JsonStore;
  approvedOrigins: readonly string[];
  limits: RunnerLimits;
  /** Test seam, forwarded to the executor. */
  launchBrowser?: ExecuteDeps['launchBrowser'];
  newId?: () => string;
  /** Where screenshots go. Default: an `artifacts` folder next to the data file. */
  artifacts?: ArtifactStore;
  /** Revision of JourneyLedger itself (NOT of the tested site), when known. */
  journeyLedgerRevision?: string;
  /** Test seam, forwarded to the executor. */
  newArtifactId?: () => string;
  /** Test seam: replaces the accessibility engine script injected into the page. */
  axeSource?: string;
}

/** What a client may choose when starting a run. Everything else is server configuration. */
export interface StartRunOptions {
  /** Include one accessibility scan of the final page state. Default false. */
  accessibility?: boolean;
}

/** Pauses between attempts to save a finished run. Total about 8 seconds. */
const FINAL_SAVE_PAUSES_MS: readonly number[] = [200, 500, 1_000, 2_000, 4_000];

function playwrightVersion(): string | undefined {
  try {
    const require = createRequire(import.meta.url);
    return (require('playwright/package.json') as { version?: string }).version;
  } catch {
    return undefined;
  }
}

/**
 * Owns the single "active run" slot.
 *
 * `start()` reserves the slot synchronously, before its first `await`, so two requests that
 * arrive together cannot both pass the check. The slot is released only after the browser has
 * been closed and the final result has been saved (or the save has failed and been reported).
 * There is no queue and no parallel execution.
 */
export class RunManager {
  readonly #store: JsonStore;
  readonly #approved: readonly string[];
  readonly #limits: RunnerLimits;
  readonly #launchBrowser: ExecuteDeps['launchBrowser'];
  readonly #newId: () => string;
  readonly artifacts: ArtifactStore;
  readonly #revision: string | undefined;
  readonly #newArtifactId: (() => string) | undefined;
  readonly #axeSource: string | undefined;
  #reserved = false;
  #activeRunId: string | null = null;
  #done: Promise<void> = Promise.resolve();

  constructor(options: RunManagerOptions) {
    this.#store = options.store;
    this.#approved = options.approvedOrigins;
    this.#limits = options.limits;
    this.#launchBrowser = options.launchBrowser;
    this.#newId = options.newId ?? (() => randomUUID());
    this.artifacts =
      options.artifacts ??
      new ArtifactStore(path.join(path.dirname(options.store.filePath), 'artifacts'));
    this.#revision = options.journeyLedgerRevision;
    this.#newArtifactId = options.newArtifactId;
    this.#axeSource = options.axeSource;
  }

  info(): RunnerInfo {
    return {
      activeRunId: this.#activeRunId,
      approvedOrigins: [...this.#approved],
      limits: { ...this.#limits },
    };
  }

  /** Resolves when no run is in progress. For tests and graceful shutdown. */
  idle(): Promise<void> {
    return this.#done;
  }

  /** Startup recovery: runs left `running` by a previous process become `interrupted`. */
  reconcile(): Promise<number> {
    return this.#store.interruptUnfinishedRuns();
  }

  /**
   * Validate, save a `running` record and start the browser work in the background.
   * Resolves with the new run as soon as it is saved, not when it finishes.
   */
  async start(journeyId: string, options: StartRunOptions = {}): Promise<TestRun> {
    if (this.#reserved) throw new RunnerBusyError(this.#activeRunId);
    this.#reserved = true; // before any await: this is the concurrency guard

    let run: TestRun;
    try {
      const journey = await this.#store.getJourney(journeyId);
      const project = await this.#store.getProject(journey.projectId);
      if (journey.steps.length > this.#limits.maxSteps) {
        throw new RunRejectedError(
          'too_many_steps',
          `This journey has ${journey.steps.length} steps; the runner accepts at most ${this.#limits.maxSteps}.`,
        );
      }
      const target = checkTarget(project.baseUrl, this.#approved);
      if (!target.ok) throw new RunRejectedError('unsupported_target', target.message);

      run = {
        id: this.#newId(),
        projectId: project.id,
        journeyId: journey.id,
        // Snapshots: later edits to the project or journey never change this record.
        project: structuredClone(project),
        journey: structuredClone(journey),
        viewport: journey.viewport,
        viewportSize: { ...VIEWPORT_SIZES[journey.viewport] },
        status: 'running',
        startedAt: new Date().toISOString(),
        steps: newStepResults(journey.steps),
        notes: [],
        evidence: {
          environment: {
            viewport: { name: journey.viewport, ...VIEWPORT_SIZES[journey.viewport] },
            deviceScaleFactor: 1,
            settings: { ...SCREENSHOT_PROFILE },
            browserName: 'chromium',
            os: `${os.type()} ${os.release()} (${os.arch()})`,
            // The tested application's revision is unknown: nothing reliable provides it.
            targetRevision: 'unknown',
            ...(playwrightVersion()
              ? { playwrightVersion: playwrightVersion() as string }
              : {}),
            ...(this.#revision ? { journeyLedgerRevision: this.#revision } : {}),
          },
          screenshots: [],
        },
      };
      if (options.accessibility === true) {
        // The scan's configuration is fixed here, in the saved snapshot. Nothing later changes it.
        try {
          run.accessibility = newScanRecord({
            id: this.#newId(),
            runId: run.id,
            viewport: { name: journey.viewport, ...VIEWPORT_SIZES[journey.viewport] },
            timeBudgetMs: this.#limits.accessibilityMs,
          });
        } catch (error) {
          throw new RunRejectedError(
            'accessibility_unavailable',
            `The accessibility engine could not be loaded: ${error instanceof Error ? error.message : 'unknown problem'}`,
          );
        }
      }
      await this.#store.createRun(run);
      // Image folders of runs the store just dropped (it keeps only the newest) are removed.
      void this.#store
        .listRunIds()
        .then((keep) =>
          // Baseline and difference images live in their own folders and are never cleaned up.
          this.artifacts.removeRunsExcept(
            new Set([...keep, BASELINE_FOLDER, COMPARISON_FOLDER]),
          ),
        )
        .catch(() => undefined);
    } catch (error) {
      this.#reserved = false;
      throw error;
    }

    this.#activeRunId = run.id;
    this.#done = this.#execute(run);
    return structuredClone(run);
  }

  async #execute(run: TestRun): Promise<void> {
    try {
      try {
        await executeRun(run, {
          limits: this.#limits,
          approvedOrigins: this.#approved,
          artifacts: this.artifacts,
          ...(this.#newArtifactId ? { newArtifactId: this.#newArtifactId } : {}),
          ...(this.#axeSource === undefined ? {} : { axeSource: this.#axeSource }),
          onProgress: (current) => this.#persist(current),
          ...(this.#launchBrowser ? { launchBrowser: this.#launchBrowser } : {}),
        });
      } catch (error) {
        // executeRun reports its own problems on the run; this is a last resort.
        console.error('Run executor failed unexpectedly:', error);
        run.status = 'error';
        run.error = {
          code: 'internal_error',
          message: 'The runner failed unexpectedly.',
        };
        run.finishedAt = new Date().toISOString();
        run.durationMs = Math.max(
          0,
          Date.parse(run.finishedAt) - Date.parse(run.startedAt),
        );
        for (const step of run.steps) {
          if (step.status === 'pending' || step.status === 'running') {
            step.status = 'skipped';
            step.message = 'Skipped because the run could not be completed.';
          }
        }
        const scan = run.accessibility;
        if (scan && (scan.status === 'pending' || scan.status === 'running')) {
          scan.status = 'error';
          scan.reason = 'The runner failed unexpectedly before the scan finished.';
        }
      }
      // Save the terminal result, retrying with a growing pause (about 8 s in all) so a
      // transient disk or antivirus lock does not leave the record "running". If every attempt
      // fails the record stays `running` on disk and becomes `interrupted` at the next startup.
      for (let attempt = 0; attempt < FINAL_SAVE_PAUSES_MS.length + 1; attempt += 1) {
        try {
          await this.#persist(run);
          break;
        } catch (error) {
          const pause = FINAL_SAVE_PAUSES_MS[attempt];
          console.error(
            `Could not save the final result of run ${run.id} (attempt ${attempt + 1}):`,
            error,
          );
          if (pause === undefined) break;
          await new Promise((resolve) => setTimeout(resolve, pause));
        }
      }
    } finally {
      this.#activeRunId = null;
      this.#reserved = false; // released only now: browser closed, result saved (or reported)
    }
  }

  /** Copy the in-memory run into the stored record. A finished record is left alone. */
  async #persist(run: TestRun): Promise<void> {
    const snapshot = structuredClone({
      status: run.status,
      finishedAt: run.finishedAt,
      durationMs: run.durationMs,
      steps: run.steps,
      error: run.error,
      notes: run.notes,
      evidence: run.evidence,
      accessibility: run.accessibility,
    });
    await this.#store.updateRun(run.id, (stored) => {
      stored.status = snapshot.status;
      stored.steps = snapshot.steps;
      stored.notes = snapshot.notes;
      if (snapshot.evidence !== undefined) stored.evidence = snapshot.evidence;
      if (snapshot.accessibility !== undefined)
        stored.accessibility = snapshot.accessibility;
      if (snapshot.finishedAt !== undefined) stored.finishedAt = snapshot.finishedAt;
      if (snapshot.durationMs !== undefined) stored.durationMs = snapshot.durationMs;
      if (snapshot.error !== undefined) stored.error = snapshot.error;
    });
  }
}

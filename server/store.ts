import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import type {
  JourneyStep,
  Project,
  ScreenshotRecord,
  StepInput,
  StoreData,
  TestJourney,
  TestRun,
} from '../shared/types.ts';
import { SCAN_STATUSES } from '../shared/accessibility.ts';
import type { ReportRecord } from '../shared/report.ts';
import type { BaselineVersion, ComparisonRecord } from '../shared/visual.ts';
import {
  CAPTURE_KINDS,
  CAPTURE_STATUSES,
  READABLE_SCHEMA_VERSIONS,
  RUN_ERROR_CODES,
  RUN_STATUSES,
  SCHEMA_VERSION,
  STEP_STATUSES,
  STEP_TYPES,
  VIEWPORTS,
} from '../shared/types.ts';
import type { FieldErrors } from '../shared/validation.ts';
import { validateJourneyInput, validateProjectInput } from '../shared/validation.ts';

/** Input failed validation. `fields` maps a field path to a message. */
export class ValidationError extends Error {
  readonly fields: FieldErrors;
  constructor(fields: FieldErrors) {
    super('The submitted data is not valid.');
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** The data file exists but cannot be trusted. It is never overwritten automatically. */
export class StoreCorruptError extends Error {
  readonly filePath: string;
  constructor(filePath: string, detail: string) {
    super(
      `The data file ${filePath} could not be read: ${detail} Fix or move the file; JourneyLedger will not overwrite it.`,
    );
    this.name = 'StoreCorruptError';
    this.filePath = filePath;
  }
}

export interface StoreOptions {
  /** Absolute path of the JSON file. Chosen by the server operator, never by a client. */
  filePath: string;
  /** Injectable for tests. */
  now?: () => Date;
  newId?: () => string;
}

const emptyData = (): StoreData => ({
  schemaVersion: SCHEMA_VERSION,
  projects: [],
  journeys: [],
  runs: [],
  baselines: [],
  activeBaselines: {},
  comparisons: [],
  reports: [],
});

const COMPARISON_STATUSES: readonly string[] = [
  'matched',
  'changed',
  'incompatible',
  'error',
];

/** Another approval changed the active baseline since the caller looked. Nothing was written. */
export class ConflictError extends Error {
  readonly activeVersionId: string | null;
  constructor(message: string, activeVersionId: string | null) {
    super(message);
    this.name = 'ConflictError';
    this.activeVersionId = activeVersionId;
  }
}

/** Folders inside the artifact root that belong to baselines and comparisons, not to a run. */
export const BASELINE_FOLDER = 'baselines';
export const COMPARISON_FOLDER = 'comparisons';

/** Oldest finished runs are dropped beyond this many, so the file cannot grow without bound. */
export const MAX_STORED_RUNS = 200;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isIsoDate = (v: unknown): v is string =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v));

const isString = (v: unknown): v is string => typeof v === 'string' && v !== '';

/**
 * Check a parsed file against the schema, reusing the same validators as the API so there is
 * one definition of "valid". Throws StoreCorruptError describing the first problem found.
 */
function parseStoreData(raw: unknown, filePath: string): StoreData {
  const fail = (detail: string): never => {
    throw new StoreCorruptError(filePath, detail);
  };
  if (!isRecord(raw)) return fail('The top level is not a JSON object.');
  // Version 1 (Day 3) has no runs; it is read as "no runs" and rewritten as version 2.
  // Versions 1 (no runs) and 2 (no baselines) are still read and rewritten as version 3.
  if (!READABLE_SCHEMA_VERSIONS.includes(raw.schemaVersion as number)) {
    return fail(
      `Unsupported schemaVersion ${JSON.stringify(raw.schemaVersion)} (expected ${SCHEMA_VERSION}).`,
    );
  }
  if (!Array.isArray(raw.projects) || !Array.isArray(raw.journeys)) {
    return fail('"projects" and "journeys" must both be arrays.');
  }
  const rawRuns: unknown = raw.schemaVersion === 1 ? [] : raw.runs;
  if (!Array.isArray(rawRuns)) return fail('"runs" must be an array.');

  const projects: Project[] = [];
  const projectIds = new Set<string>();
  raw.projects.forEach((entry: unknown, index: number) => {
    if (
      !isRecord(entry) ||
      !isString(entry.id) ||
      !isIsoDate(entry.createdAt) ||
      !isIsoDate(entry.updatedAt)
    ) {
      return fail(`projects[${index}] is missing a valid id, createdAt or updatedAt.`);
    }
    const checked = validateProjectInput(entry);
    if (!checked.ok)
      return fail(`projects[${index}] is invalid (${Object.values(checked.errors)[0]}).`);
    if (projectIds.has(entry.id))
      return fail(`projects[${index}] repeats id ${entry.id}.`);
    projectIds.add(entry.id);
    projects.push({
      id: entry.id,
      ...checked.value,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    });
  });

  const journeys: TestJourney[] = [];
  const journeyIds = new Set<string>();
  raw.journeys.forEach((entry: unknown, index: number) => {
    if (
      !isRecord(entry) ||
      !isString(entry.id) ||
      !isIsoDate(entry.createdAt) ||
      !isIsoDate(entry.updatedAt)
    ) {
      return fail(`journeys[${index}] is missing a valid id, createdAt or updatedAt.`);
    }
    const checked = validateJourneyInput(entry);
    if (!checked.ok)
      return fail(`journeys[${index}] is invalid (${Object.values(checked.errors)[0]}).`);
    if (journeyIds.has(entry.id))
      return fail(`journeys[${index}] repeats id ${entry.id}.`);
    if (!projectIds.has(checked.value.projectId)) {
      return fail(`journeys[${index}] refers to a project that does not exist.`);
    }
    journeyIds.add(entry.id);
    const steps: JourneyStep[] = checked.value.steps.map((step, stepIndex) => {
      if (step.id === undefined)
        return fail(`journeys[${index}].steps[${stepIndex}] has no id.`);
      return step as JourneyStep;
    });
    const { projectId, name, description, viewport } = checked.value;
    journeys.push({
      id: entry.id,
      projectId,
      name,
      ...(description === undefined ? {} : { description }),
      viewport,
      steps,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    });
  });

  const runs: TestRun[] = [];
  const runIds = new Set<string>();
  rawRuns.forEach((entry: unknown, index: number) => {
    const problem = describeRunProblem(entry);
    if (problem !== null) return fail(`runs[${index}] is invalid (${problem}).`);
    const run = entry as TestRun;
    if (runIds.has(run.id)) return fail(`runs[${index}] repeats id ${run.id}.`);
    runIds.add(run.id);
    runs.push(run);
  });

  const visual = parseVisualData(raw, fail);
  const reports = parseReports(raw, fail);
  return { schemaVersion: SCHEMA_VERSION, projects, journeys, runs, ...visual, reports };
}

/** Evidence reports (Day 8). Absent in older files, which is fine: no reports yet. */
function parseReports(
  raw: Record<string, unknown>,
  fail: (detail: string) => never,
): ReportRecord[] {
  const reports: unknown = raw.reports ?? [];
  if (!Array.isArray(reports)) return fail('"reports" must be an array.');
  const ids = new Set<string>();
  reports.forEach((entry: unknown, index: number) => {
    if (
      !isRecord(entry) ||
      !isString(entry.id) ||
      !isString(entry.runId) ||
      !isIsoDate(entry.createdAt) ||
      entry.status !== 'ready' ||
      !isRecord(entry.package) ||
      !isString(entry.package.fileName) ||
      (entry.kind !== 'comparison' && !isRecord(entry.summary)) ||
      (entry.kind === 'comparison' &&
        (!Array.isArray(entry.runIds) ||
          entry.runIds.length !== 2 ||
          !entry.runIds.every(isString) ||
          !isRecord(entry.comparison)))
    ) {
      return fail(`reports[${index}] is invalid.`);
    }
    if (ids.has(entry.id)) return fail(`reports[${index}] repeats id ${entry.id}.`);
    ids.add(entry.id);
  });
  return reports as ReportRecord[];
}

/** Shape checks for baselines and comparisons (absent in files older than version 3). */
function parseVisualData(
  raw: Record<string, unknown>,
  fail: (detail: string) => never,
): Pick<StoreData, 'baselines' | 'activeBaselines' | 'comparisons'> {
  const baselines: unknown = raw.baselines ?? [];
  const comparisons: unknown = raw.comparisons ?? [];
  const active: unknown = raw.activeBaselines ?? {};
  if (!Array.isArray(baselines)) return fail('"baselines" must be an array.');
  if (!Array.isArray(comparisons)) return fail('"comparisons" must be an array.');
  if (!isRecord(active)) return fail('"activeBaselines" must be an object.');
  const ids = new Set<string>();
  baselines.forEach((entry: unknown, index: number) => {
    if (
      !isRecord(entry) ||
      !isString(entry.id) ||
      !isString(entry.scopeKey) ||
      typeof entry.version !== 'number' ||
      !isIsoDate(entry.approvedAt) ||
      !isRecord(entry.source) ||
      !isString(entry.imageArtifactId) ||
      !isRecord(entry.image) ||
      !isRecord(entry.context) ||
      !isRecord(entry.scope)
    ) {
      return fail(`baselines[${index}] is invalid.`);
    }
    if (ids.has(entry.id)) return fail(`baselines[${index}] repeats id ${entry.id}.`);
    ids.add(entry.id);
  });
  for (const [scopeKey, versionId] of Object.entries(active)) {
    if (typeof versionId !== 'string' || !ids.has(versionId)) {
      return fail(`activeBaselines points at an unknown version (${scopeKey}).`);
    }
  }
  comparisons.forEach((entry: unknown, index: number) => {
    if (
      !isRecord(entry) ||
      !isString(entry.id) ||
      !isIsoDate(entry.createdAt) ||
      !(COMPARISON_STATUSES as readonly unknown[]).includes(entry.status) ||
      !isRecord(entry.candidate) ||
      !isString(entry.candidate.runId) ||
      !isString(entry.candidate.artifactId) ||
      !isRecord(entry.baseline) ||
      !isString(entry.baseline.versionId) ||
      !isRecord(entry.settings)
    ) {
      return fail(`comparisons[${index}] is invalid.`);
    }
  });
  return {
    baselines: baselines as BaselineVersion[],
    activeBaselines: active as Record<string, string>,
    comparisons: comparisons as ComparisonRecord[],
  };
}

/**
 * Shape check for a stored run. Deliberately lighter than the journey validators: a run is a
 * historical record, and tightening a rule later must not make old results unreadable.
 */
function describeRunProblem(entry: unknown): string | null {
  if (!isRecord(entry)) return 'not an object';
  if (!isString(entry.id) || !isString(entry.projectId) || !isString(entry.journeyId)) {
    return 'missing id, projectId or journeyId';
  }
  if (!isRecord(entry.project) || !isString(entry.project.id))
    return 'bad project snapshot';
  if (
    !isRecord(entry.journey) ||
    !isString(entry.journey.id) ||
    !Array.isArray(entry.journey.steps)
  ) {
    return 'bad journey snapshot';
  }
  if (!(VIEWPORTS as readonly unknown[]).includes(entry.viewport)) return 'bad viewport';
  if (!isRecord(entry.viewportSize)) return 'bad viewportSize';
  if (!(RUN_STATUSES as readonly unknown[]).includes(entry.status)) return 'bad status';
  if (!isIsoDate(entry.startedAt)) return 'bad startedAt';
  if (entry.finishedAt !== undefined && !isIsoDate(entry.finishedAt)) {
    return 'bad finishedAt';
  }
  if (entry.durationMs !== undefined && typeof entry.durationMs !== 'number') {
    return 'bad durationMs';
  }
  if (!Array.isArray(entry.notes) || entry.notes.some((n) => typeof n !== 'string')) {
    return 'bad notes';
  }
  if (entry.error !== undefined) {
    if (
      !isRecord(entry.error) ||
      !(RUN_ERROR_CODES as readonly unknown[]).includes(entry.error.code) ||
      typeof entry.error.message !== 'string'
    ) {
      return 'bad error';
    }
  }
  if (entry.evidence !== undefined) {
    const problem = describeEvidenceProblem(entry.evidence);
    if (problem !== null) return `bad evidence: ${problem}`;
  }
  if (entry.accessibility !== undefined) {
    const problem = describeScanProblem(entry.accessibility);
    if (problem !== null) return `bad accessibility record: ${problem}`;
  }
  if (!Array.isArray(entry.steps)) return 'steps must be an array';
  for (const step of entry.steps as unknown[]) {
    if (
      !isRecord(step) ||
      !isString(step.stepId) ||
      typeof step.position !== 'number' ||
      !isRecord(step.step) ||
      !(STEP_TYPES as readonly unknown[]).includes(step.step.type) ||
      !(STEP_STATUSES as readonly unknown[]).includes(step.status)
    ) {
      return 'bad step result';
    }
  }
  return null;
}

/** Shape check for an accessibility scan record. Runs without one (older runs) never reach this. */
function describeScanProblem(scan: unknown): string | null {
  if (!isRecord(scan)) return 'not an object';
  if (!isString(scan.id) || !isString(scan.runId)) return 'missing id or runId';
  if (!(SCAN_STATUSES as readonly unknown[]).includes(scan.status)) return 'bad status';
  if (!isRecord(scan.engine) || !isString(scan.engine.version)) return 'bad engine';
  if (!isRecord(scan.profile) || !Array.isArray(scan.profile.tags)) return 'bad profile';
  if (!isRecord(scan.viewport)) return 'bad viewport';
  for (const key of ['startedAt', 'completedAt'] as const) {
    if (scan[key] !== undefined && !isIsoDate(scan[key])) return `bad ${key}`;
  }
  if (scan.results !== undefined) {
    const results = scan.results;
    if (
      !isRecord(results) ||
      !Array.isArray(results.violations) ||
      !Array.isArray(results.needsReview) ||
      !Array.isArray(results.passes) ||
      !Array.isArray(results.inapplicable) ||
      !isRecord(results.counts)
    ) {
      return 'bad results';
    }
  }
  // Only a completed scan may carry findings: anything else must not look like "no problems".
  if (scan.status === 'completed' && scan.results === undefined) {
    return 'a completed scan has no results';
  }
  if (scan.status !== 'completed' && scan.results !== undefined) {
    return 'results on a scan that did not complete';
  }
  return null;
}

/** Shape check for screenshot evidence. Runs without it (older runs) never reach this. */
function describeEvidenceProblem(evidence: unknown): string | null {
  if (!isRecord(evidence)) return 'not an object';
  if (!isRecord(evidence.environment)) return 'missing environment';
  if (!Array.isArray(evidence.screenshots)) return 'screenshots must be an array';
  for (const shot of evidence.screenshots as unknown[]) {
    if (
      !isRecord(shot) ||
      !isString(shot.id) ||
      !isString(shot.runId) ||
      !isString(shot.stepId) ||
      typeof shot.position !== 'number' ||
      !(CAPTURE_KINDS as readonly unknown[]).includes(shot.kind) ||
      !(CAPTURE_STATUSES as readonly unknown[]).includes(shot.status) ||
      !isIsoDate(shot.capturedAt)
    ) {
      return 'bad screenshot record';
    }
  }
  return null;
}

/**
 * Server-owned JSON persistence.
 *
 * - Every operation (reads included) runs through one promise queue, so a read-modify-write
 *   can never interleave with another and lose its changes.
 * - Writes go to a temporary file in the same directory and are then renamed over the live
 *   file, so a crash mid-write cannot leave a half-written data file.
 * - A missing file is an empty store. A malformed file is an error and is left untouched.
 */
export class JsonStore {
  readonly filePath: string;
  readonly #now: () => Date;
  readonly #newId: () => string;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: StoreOptions) {
    this.filePath = options.filePath;
    this.#now = options.now ?? (() => new Date());
    this.#newId = options.newId ?? (() => randomUUID());
  }

  #run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(task);
    // A failed task must not poison the queue for the next caller.
    this.#queue = result.catch(() => undefined);
    return result;
  }

  async #load(): Promise<StoreData> {
    let text: string;
    try {
      text = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyData();
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new StoreCorruptError(
        this.filePath,
        `It is not valid JSON (${(error as Error).message}).`,
      );
    }
    return parseStoreData(parsed, this.filePath);
  }

  async #save(data: StoreData): Promise<void> {
    const directory = path.dirname(this.filePath);
    await mkdir(directory, { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      const handle = await open(tempPath, 'w');
      try {
        await handle.writeFile(`${JSON.stringify(data, null, 2)}\n`, 'utf8');
        await handle.sync(); // flush to disk before the rename makes it the live file
      } finally {
        await handle.close();
      }
      await renameWithRetry(tempPath, this.filePath);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  }

  /** Read-modify-write under the queue. `change` mutates the data it is given. */
  #mutate<T>(change: (data: StoreData) => T): Promise<T> {
    return this.#run(async () => {
      const data = await this.#load();
      const result = change(data);
      await this.#save(data);
      return result;
    });
  }

  listProjects(): Promise<Project[]> {
    return this.#run(async () => (await this.#load()).projects);
  }

  getProject(id: string): Promise<Project> {
    return this.#run(async () => {
      const project = (await this.#load()).projects.find((p) => p.id === id);
      if (!project) throw new NotFoundError('Project not found.');
      return project;
    });
  }

  createProject(raw: unknown): Promise<Project> {
    const checked = validateProjectInput(raw);
    if (!checked.ok) return Promise.reject(new ValidationError(checked.errors));
    return this.#mutate((data) => {
      const timestamp = this.#now().toISOString();
      const project: Project = {
        id: this.#newId(),
        ...checked.value,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      data.projects.push(project);
      return project;
    });
  }

  /** Replaces the editable fields. `id` and `createdAt` are always preserved. */
  updateProject(id: string, raw: unknown): Promise<Project> {
    const checked = validateProjectInput(raw);
    if (!checked.ok) return Promise.reject(new ValidationError(checked.errors));
    return this.#mutate((data) => {
      const index = data.projects.findIndex((p) => p.id === id);
      const existing = data.projects[index];
      if (!existing) throw new NotFoundError('Project not found.');
      const updated: Project = {
        id: existing.id,
        ...checked.value,
        createdAt: existing.createdAt,
        updatedAt: this.#now().toISOString(),
      };
      data.projects[index] = updated;
      return updated;
    });
  }

  listJourneys(projectId?: string): Promise<TestJourney[]> {
    return this.#run(async () => {
      const { journeys } = await this.#load();
      return projectId === undefined
        ? journeys
        : journeys.filter((j) => j.projectId === projectId);
    });
  }

  getJourney(id: string): Promise<TestJourney> {
    return this.#run(async () => {
      const journey = (await this.#load()).journeys.find((j) => j.id === id);
      if (!journey) throw new NotFoundError('Journey not found.');
      return journey;
    });
  }

  /**
   * `checkProject` (used by import) runs inside the locked read-modify-write, against the project
   * as it is at that moment; any errors it returns abort the create before anything is saved.
   */
  createJourney(
    raw: unknown,
    options: { checkProject?: (project: Project) => FieldErrors | undefined } = {},
  ): Promise<TestJourney> {
    const checked = validateJourneyInput(raw);
    if (!checked.ok) return Promise.reject(new ValidationError(checked.errors));
    return this.#mutate((data) => {
      const project = data.projects.find((p) => p.id === checked.value.projectId);
      if (!project) {
        throw new ValidationError({ projectId: 'The selected project does not exist.' });
      }
      const problems = options.checkProject?.(project);
      if (problems) throw new ValidationError(problems);
      const timestamp = this.#now().toISOString();
      const { steps, ...rest } = checked.value;
      const journey: TestJourney = {
        id: this.#newId(),
        ...rest,
        steps: this.#withStepIds(steps),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      data.journeys.push(journey);
      return journey;
    });
  }

  /** `id`, `createdAt` and `projectId` are preserved; moving a journey between projects is not supported. */
  updateJourney(id: string, raw: unknown): Promise<TestJourney> {
    const checked = validateJourneyInput(raw);
    if (!checked.ok) return Promise.reject(new ValidationError(checked.errors));
    return this.#mutate((data) => {
      const index = data.journeys.findIndex((j) => j.id === id);
      const existing = data.journeys[index];
      if (!existing) throw new NotFoundError('Journey not found.');
      if (checked.value.projectId !== existing.projectId) {
        throw new ValidationError({
          projectId: 'A journey cannot be moved to a different project.',
        });
      }
      const { steps, ...rest } = checked.value;
      const updated: TestJourney = {
        id: existing.id,
        ...rest,
        steps: this.#withStepIds(steps),
        createdAt: existing.createdAt,
        updatedAt: this.#now().toISOString(),
      };
      data.journeys[index] = updated;
      return updated;
    });
  }

  listRuns(filter: { journeyId?: string } = {}): Promise<TestRun[]> {
    return this.#run(async () => {
      const { runs } = await this.#load();
      const matching =
        filter.journeyId === undefined
          ? runs
          : runs.filter((r) => r.journeyId === filter.journeyId);
      return [...matching].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    });
  }

  getRun(id: string): Promise<TestRun> {
    return this.#run(async () => {
      const run = (await this.#load()).runs.find((r) => r.id === id);
      if (!run) throw new NotFoundError('Run not found.');
      return run;
    });
  }

  /** Find a screenshot record by its artifact id, or throw NotFoundError. */
  findScreenshot(id: string): Promise<ScreenshotRecord> {
    return this.#run(async () => {
      for (const run of (await this.#load()).runs) {
        const found = run.evidence?.screenshots.find((s) => s.id === id);
        if (found) return found;
      }
      throw new NotFoundError('Screenshot not found.');
    });
  }

  /** Ids of every stored run (used to clean up image folders of runs that were dropped). */
  listRunIds(): Promise<Set<string>> {
    return this.#run(async () => new Set((await this.#load()).runs.map((r) => r.id)));
  }

  /** Save a new run (normally `running`). Oldest finished runs beyond the cap are dropped. */
  createRun(run: TestRun): Promise<TestRun> {
    return this.#mutate((data) => {
      data.runs.push(run);
      // A run whose screenshot a comparison used is kept: the comparison's "current" image
      // must stay available. (Baselines keep their own copy of the image.)
      const pinned = new Set(data.comparisons.map((c) => c.candidate.runId));
      while (data.runs.length > MAX_STORED_RUNS) {
        const oldest = data.runs.findIndex(
          (r) => r.status !== 'running' && !pinned.has(r.id),
        );
        if (oldest === -1) break;
        data.runs.splice(oldest, 1);
      }
      return run;
    });
  }

  /** Newest first. */
  listReports(): Promise<ReportRecord[]> {
    return this.#run(async () =>
      [...(await this.#load()).reports].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    );
  }

  getReport(id: string): Promise<ReportRecord> {
    return this.#run(async () => {
      const report = (await this.#load()).reports.find((r) => r.id === id);
      if (!report) throw new NotFoundError('Report not found.');
      return report;
    });
  }

  /**
   * Publish a finished report. Called only after its package is complete on disk, so a record
   * never points at a half-made export. Earlier reports are never touched.
   */
  addReport(record: ReportRecord, maxReports: number): Promise<ReportRecord> {
    return this.#mutate((data) => {
      if (data.reports.length >= maxReports) {
        throw new ValidationError({
          reports: `The limit of ${maxReports} reports is reached. Reports are never deleted automatically.`,
        });
      }
      data.reports.push(record);
      return record;
    });
  }

  /** A consistent copy of everything, for read-only calculations. */
  snapshot(): Promise<StoreData> {
    return this.#run(() => this.#load());
  }

  /**
   * Find an image by artifact id: a run screenshot, a baseline's image or a difference image.
   * Returns the folder and the kind; the caller builds the path from the stored ids only.
   */
  findArtifact(id: string): Promise<{
    folder: string;
    kind: 'screenshot' | 'baseline' | 'difference';
    label: string;
    hasImage: boolean;
  }> {
    return this.#run(async () => {
      const data = await this.#load();
      for (const run of data.runs) {
        const shot = run.evidence?.screenshots.find((s) => s.id === id);
        if (shot) {
          return {
            folder: run.id,
            kind: 'screenshot' as const,
            label: `run-${run.id.slice(0, 8)}-step-${shot.position}-${shot.kind}`,
            hasImage: shot.status === 'captured',
          };
        }
      }
      const baseline = data.baselines.find((b) => b.imageArtifactId === id);
      if (baseline) {
        return {
          folder: BASELINE_FOLDER,
          kind: 'baseline' as const,
          label: `baseline-v${baseline.version}-step-${baseline.labels.stepPosition}`,
          hasImage: true,
        };
      }
      const comparison = data.comparisons.find((c) => c.diffArtifactId === id);
      if (comparison) {
        return {
          folder: COMPARISON_FOLDER,
          kind: 'difference' as const,
          label: `difference-${comparison.id.slice(0, 8)}`,
          hasImage: true,
        };
      }
      throw new NotFoundError('Screenshot not found.');
    });
  }

  /**
   * Record a new approved baseline version and make it the active one for its scope.
   * `expectedActiveVersionId` is what the caller saw as active (null = nothing). If it is not
   * the current value, someone else approved in the meantime: refuse, write nothing.
   * Existing versions are never changed.
   */
  addBaseline(
    version: Omit<BaselineVersion, 'version' | 'replacesVersionId'>,
    expectedActiveVersionId: string | null,
  ): Promise<BaselineVersion> {
    return this.#mutate((data) => {
      const currentId = data.activeBaselines[version.scopeKey] ?? null;
      if (currentId !== expectedActiveVersionId) {
        throw new ConflictError(
          currentId === null
            ? 'The baseline you were replacing is no longer active. Reload and review again.'
            : 'Another baseline was approved for this step since you opened it. Reload and review again.',
          currentId,
        );
      }
      const inScope = data.baselines.filter((b) => b.scopeKey === version.scopeKey);
      const created: BaselineVersion = {
        ...version,
        version: inScope.reduce((max, b) => Math.max(max, b.version), 0) + 1,
        ...(currentId === null ? {} : { replacesVersionId: currentId }),
      };
      data.baselines.push(created);
      data.activeBaselines[version.scopeKey] = created.id;
      return created;
    });
  }

  /** Append a finished comparison. Earlier comparisons are never touched. */
  addComparison(record: ComparisonRecord): Promise<ComparisonRecord> {
    return this.#mutate((data) => {
      data.comparisons.push(record);
      return record;
    });
  }

  /**
   * Change a run that is still `running`. Resolves to `null` (and writes nothing) when the run
   * is already finished: a finished result is never changed back, so a late update from the
   * browser side cannot turn a failed run into a running or passed one.
   * `change` runs inside the store's queue, on a copy of the freshly loaded file.
   */
  updateRun(id: string, change: (run: TestRun) => void): Promise<TestRun | null> {
    return this.#run(async () => {
      const data = await this.#load();
      const run = data.runs.find((r) => r.id === id);
      if (!run) throw new NotFoundError('Run not found.');
      if (run.status !== 'running') return null;
      change(run);
      await this.#save(data);
      return run;
    });
  }

  /**
   * Startup recovery: any run still marked `running` belongs to a process that no longer exists.
   * Mark it interrupted, with its unfinished steps skipped. Returns how many were changed.
   */
  interruptUnfinishedRuns(): Promise<number> {
    return this.#run(async () => {
      const data = await this.#load();
      const finishedAt = this.#now().toISOString();
      let changed = 0;
      for (const run of data.runs) {
        if (run.status !== 'running') continue;
        changed += 1;
        run.status = 'interrupted';
        run.finishedAt = finishedAt;
        run.durationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(run.startedAt));
        run.error = {
          code: 'interrupted',
          message:
            'JourneyLedger stopped while this run was in progress, so the result is unknown.',
        };
        for (const step of run.steps) {
          if (step.status === 'pending' || step.status === 'running') {
            step.status = 'skipped';
            step.message = 'Not completed: the run was interrupted.';
          }
        }
        // An unfinished scan is recorded as interrupted: unknown, never "no problems found".
        const scan = run.accessibility;
        if (scan && (scan.status === 'pending' || scan.status === 'running')) {
          scan.reason =
            scan.startedAt === undefined
              ? 'JourneyLedger stopped before the scan started.'
              : 'JourneyLedger stopped while the scan was in progress, so its result is unknown.';
          scan.status = 'interrupted';
          scan.completedAt = finishedAt;
        }
      }
      if (changed > 0) await this.#save(data);
      return changed;
    });
  }

  /** Give each step a stable id: keep the client's, generate one when it is missing. */
  #withStepIds(steps: StepInput[]): JourneyStep[] {
    return steps.map(
      (step) => ({ ...step, id: step.id ?? this.#newId() }) as JourneyStep,
    );
  }
}

/** On Windows an antivirus scanner can briefly hold the target open; retry a few times. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  const transient = new Set(['EPERM', 'EBUSY', 'EACCES']);
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (attempt >= 4 || !transient.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

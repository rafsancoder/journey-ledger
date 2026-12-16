import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile as fsWriteFile,
} from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import type {
  GenerateReportInput,
  ReportDetail,
  ReportListItem,
  ReportManifest,
  ReportModel,
  ReportRecord,
} from '../../shared/report.ts';
import {
  REPORT_LIMITS,
  REPORT_SCHEMA_VERSION,
  REPORTABLE_RUN_STATUSES,
} from '../../shared/report.ts';
import type { StoreData, TestRun } from '../../shared/types.ts';
import type {
  ComparisonReportModel,
  GenerateComparisonReportInput,
} from '../../shared/comparisonReport.ts';
import {
  COMPARISON_REPORT_LIMITS,
  COMPARISON_REPORT_SCHEMA_VERSION,
} from '../../shared/comparisonReport.ts';
import { pairProblem } from '../../shared/runComparison.ts';
import type { ComparisonRecord } from '../../shared/visual.ts';
import { ArtifactIdError, isSafeArtifactId, readPngSize } from '../artifacts.ts';
import type { ArtifactStore } from '../artifacts.ts';
import {
  BASELINE_FOLDER,
  COMPARISON_FOLDER,
  JsonStore,
  NotFoundError,
} from '../store.ts';
import { buildReport, probeKey } from './buildModel.ts';
import type { ImageProbe } from './buildModel.ts';
import { HOW_TO_OPEN } from './labels.ts';
import { buildComparisonManifest, buildComparisonReport } from './comparisonReport.ts';
import { renderComparisonHtml, renderComparisonMarkdown } from './comparisonRender.ts';
import { renderHtml } from './renderHtml.ts';
import { renderMarkdown } from './renderMarkdown.ts';

/**
 * Generates, stores and serves evidence reports.
 *
 * It only READS recorded evidence. It starts no browser, takes no screenshot, makes no
 * comparison, runs no scan and approves no baseline. Everything it needs is resolved ONCE from a
 * single consistent snapshot of the store, so the report is frozen at that moment.
 *
 * Storage (all server-controlled, under `<data folder>/reports`):
 *   <report id>/package.zip   the download
 *   <report id>/model.json    the frozen model (what the preview and tests read)
 *   <report id>/index.html, report.md, manifest.json, assets/*.png   the same files, unpacked
 * A report is built in a `.tmp-*` folder and renamed into place; only then is its record
 * published in the store. A crash or failure before that leaves nothing that looks finished.
 */

export const MAX_REPORTS = 200;
const MAX_COMPARISON_IDS = 100;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ASSET_NAME = /^(?:img|a|b)-\d{3}-[0-9a-f]{8}\.png$/;

export class ReportError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;
  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ReportError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export interface ReportManagerOptions {
  store: JsonStore;
  artifacts: ArtifactStore;
  /** Report storage root. Default: a `reports` folder next to the data file. Server config only. */
  root?: string;
  /** Is this run still executing or finalising? Reports are refused while it is. */
  isRunActive?: (runId: string) => boolean;
  /** Revision of the code that produces reports (not proof of what ran a journey). */
  generatorRevision?: string | null;
  now?: () => Date;
  newId?: () => string;
  /** Test seam: replaces file writing so a disk failure can be simulated. */
  writeFile?: (file: string, data: string | Uint8Array) => Promise<void>;
}

export interface ServedFile {
  bytes: Buffer;
  contentType: string;
  fileName: string;
}

export class ReportManager {
  readonly root: string;
  readonly #store: JsonStore;
  readonly #artifacts: ArtifactStore;
  readonly #isRunActive: (runId: string) => boolean;
  readonly #revision: string | null;
  readonly #now: () => Date;
  readonly #newId: () => string;
  readonly #write: (file: string, data: string | Uint8Array) => Promise<void>;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: ReportManagerOptions) {
    this.#store = options.store;
    this.#artifacts = options.artifacts;
    this.root = path.resolve(
      options.root ?? path.join(path.dirname(options.store.filePath), 'reports'),
    );
    this.#isRunActive = options.isRunActive ?? (() => false);
    this.#revision = options.generatorRevision ?? null;
    this.#now = options.now ?? (() => new Date());
    this.#newId = options.newId ?? (() => randomUUID());
    this.#write = options.writeFile ?? ((file, data) => fsWriteFile(file, data));
  }

  /** Path inside the root for a safe id, double-checked to stay inside. */
  #dir(id: string): string {
    if (!SAFE_ID.test(id)) throw new ReportError(404, 'not_found', 'Report not found.');
    const dir = path.resolve(this.root, id);
    if (!dir.startsWith(this.root + path.sep)) {
      throw new ReportError(404, 'not_found', 'Report not found.');
    }
    return dir;
  }

  /** Remove half-made exports and unpublished folders left by a crash. Safe names only. */
  async reconcile(): Promise<number> {
    let entries: string[];
    try {
      entries = await readdir(this.root);
    } catch {
      return 0;
    }
    const known = new Set((await this.#store.listReports()).map((r) => r.id));
    let removed = 0;
    for (const name of entries) {
      const leftover =
        name.startsWith('.tmp-') || (SAFE_ID.test(name) && !known.has(name));
      if (!leftover) continue;
      const dir = path.resolve(this.root, name);
      if (!dir.startsWith(this.root + path.sep)) continue;
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
      removed += 1;
    }
    return removed;
  }

  generate(raw: unknown): Promise<ReportRecord> {
    // One report at a time: they read and write the same storage and keep the work bounded.
    const result = this.#queue.then(() => this.#generate(raw));
    this.#queue = result.catch(() => undefined);
    return result;
  }

  async #generate(raw: unknown): Promise<ReportRecord> {
    const input = this.#parseInput(raw);
    // ONE consistent snapshot: everything below is resolved from this copy and never re-read.
    const data = await this.#store.snapshot();
    const run = data.runs.find((r) => r.id === input.runId);
    if (!run) throw new ReportError(404, 'run_not_found', 'That run was not found.');
    if (run.status === 'running' || this.#isRunActive(run.id)) {
      throw new ReportError(
        409,
        'run_active',
        'This run is still in progress or finishing. Generate the report once it has finished.',
      );
    }
    if (!REPORTABLE_RUN_STATUSES.includes(run.status)) {
      throw new ReportError(
        409,
        'run_not_reportable',
        `A run that is "${run.status}" cannot be exported.`,
      );
    }
    if (data.reports.length >= MAX_REPORTS) {
      throw new ReportError(
        409,
        'report_limit',
        `The limit of ${MAX_REPORTS} reports is reached. Reports are never deleted automatically.`,
      );
    }

    assertRunEvidenceBelongsToRun(run);
    const { comparisons, mode } = selectComparisons(data, run, input.comparisonIds);
    const probes = await this.#probe(data, run, comparisons);

    const reportId = this.#newId();
    if (!SAFE_ID.test(reportId))
      throw new ReportError(500, 'internal_error', 'Invalid report id.');
    const generatedAt = this.#now().toISOString();
    const built = buildReport({
      data,
      run,
      reportId,
      generatedAt,
      generator: { name: 'JourneyLedger report generator', revision: this.#revision },
      comparisons,
      selectionMode: mode,
      probes,
      baselineFolder: BASELINE_FOLDER,
      comparisonFolder: COMPARISON_FOLDER,
    });
    const { model, assetFiles, assetReferences } = built;

    // Bounds are checked, never "fixed" by dropping evidence.
    const totalBytes = [...assetFiles.values()].reduce((sum, b) => sum + b.length, 0);
    if (
      assetFiles.size > REPORT_LIMITS.maxAssets ||
      totalBytes > REPORT_LIMITS.maxTotalAssetBytes
    ) {
      throw new ReportError(
        413,
        'report_too_large',
        `This report would contain ${assetFiles.size} images (${Math.round(totalBytes / 1024 / 1024)} MB); the limits are ${REPORT_LIMITS.maxAssets} images and ${REPORT_LIMITS.maxTotalAssetBytes / 1024 / 1024} MB. Nothing was exported.`,
      );
    }

    const html = renderHtml(model);
    const markdown = renderMarkdown(model);
    const manifest = buildManifest(model, assetReferences);
    const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;

    const mtime = new Date(generatedAt);
    const zipInput: Record<string, [Uint8Array, { level: 0 | 6; mtime: Date }]> = {
      'index.html': [Buffer.from(html, 'utf8'), { level: 6, mtime }],
      'report.md': [Buffer.from(markdown, 'utf8'), { level: 6, mtime }],
      'manifest.json': [Buffer.from(manifestText, 'utf8'), { level: 6, mtime }],
    };
    for (const [file, bytes] of assetFiles) zipInput[file] = [bytes, { level: 0, mtime }];
    const zip = Buffer.from(zipSync(zipInput));
    verifyZip(zip, Object.keys(zipInput));

    const fileName = `journeyledger-report-${run.id.slice(0, 8)}-${reportId.slice(0, 8)}.zip`;
    const record: ReportRecord = {
      id: reportId,
      runId: run.id,
      createdAt: generatedAt,
      schemaVersion: REPORT_SCHEMA_VERSION,
      status: 'ready',
      projectName: run.project.name,
      journeyName: run.journey.name,
      runStatus: run.status,
      runStartedAt: run.startedAt,
      package: {
        fileName,
        byteSize: zip.length,
        sha256: createHash('sha256').update(zip).digest('hex'),
      },
      assetCount: assetFiles.size,
      evidenceCoverage: model.summary.evidenceCoverage,
      warnings: model.summary.gaps,
      summary: model.summary,
    };

    await this.#publish(
      reportId,
      {
        html,
        markdown,
        manifestText,
        modelText: `${JSON.stringify(model, null, 2)}\n`,
        assetFiles,
        zip,
      },
      record,
    );
    return record;
  }

  /** Write the unpacked files in staging, rename into place, then publish the record. */
  async #publish(
    reportId: string,
    files: {
      html: string;
      markdown: string;
      manifestText: string;
      modelText: string;
      assetFiles: Map<string, Buffer>;
      zip: Buffer;
    },
    record: ReportRecord,
  ): Promise<void> {
    const tempDir = path.join(this.root, `.tmp-${reportId}-${randomUUID().slice(0, 8)}`);
    const finalDir = this.#dir(reportId);
    try {
      await mkdir(path.join(tempDir, 'assets'), { recursive: true });
      await this.#write(path.join(tempDir, 'index.html'), files.html);
      await this.#write(path.join(tempDir, 'report.md'), files.markdown);
      await this.#write(path.join(tempDir, 'manifest.json'), files.manifestText);
      await this.#write(path.join(tempDir, 'model.json'), files.modelText);
      for (const [file, bytes] of files.assetFiles)
        await this.#write(path.join(tempDir, file), bytes);
      await this.#write(path.join(tempDir, 'package.zip'), files.zip);
      await rename(tempDir, finalDir); // the report becomes complete on disk in one step
    } catch (error) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      throw new ReportError(
        500,
        'report_write_failed',
        `The report could not be written (${(error as Error).message}). Nothing was published.`,
      );
    }
    try {
      await this.#store.addReport(record, MAX_REPORTS);
    } catch (error) {
      await rm(finalDir, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Export the comparison of one ORDERED pair of saved runs (Day 17). The ids are the only input:
   * the pair is validated and both runs are resolved from ONE snapshot of the store, and
   * everything in the report is derived from those saved records. Like a single-run report it
   * reads recorded evidence only.
   */
  generateComparison(raw: unknown): Promise<ReportRecord> {
    const result = this.#queue.then(() => this.#generateComparison(raw));
    this.#queue = result.catch(() => undefined);
    return result;
  }

  async #generateComparison(raw: unknown): Promise<ReportRecord> {
    const fail = (fields: Record<string, string>): never => {
      throw new ReportError(
        400,
        'validation',
        'The submitted data is not valid.',
        fields,
      );
    };
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return fail({ runA: 'Choose Run A.', runB: 'Choose Run B.' });
    }
    const body = raw as Record<string, unknown>;
    for (const key of Object.keys(body)) {
      if (key !== 'runA' && key !== 'runB')
        fail({ [key]: 'This field is not accepted.' });
    }
    const idA = body.runA;
    const idB = body.runB;
    if (typeof idA !== 'string' || !SAFE_ID.test(idA))
      return fail({ runA: 'Choose Run A.' });
    if (typeof idB !== 'string' || !SAFE_ID.test(idB))
      return fail({ runB: 'Choose Run B.' });
    const input: GenerateComparisonReportInput = { runA: idA, runB: idB };

    const data = await this.#store.snapshot(); // ONE consistent snapshot, never re-read
    const runA = data.runs.find((r) => r.id === input.runA);
    const runB = data.runs.find((r) => r.id === input.runB);
    if (!runA) throw new ReportError(404, 'run_not_found', 'Run A was not found.');
    if (!runB) throw new ReportError(404, 'run_not_found', 'Run B was not found.');
    for (const [label, run] of [
      ['A', runA],
      ['B', runB],
    ] as const) {
      if (run.status === 'running' || this.#isRunActive(run.id)) {
        throw new ReportError(
          409,
          'run_active',
          `Run ${label} is still in progress or finishing. Export the comparison once it has finished.`,
        );
      }
      if (!REPORTABLE_RUN_STATUSES.includes(run.status)) {
        throw new ReportError(
          409,
          'run_not_reportable',
          `Run ${label} is "${run.status}" and cannot be exported.`,
        );
      }
    }
    const problem = pairProblem(runA, runB);
    if (problem) {
      throw new ReportError(
        problem.code === 'same-run' ? 400 : 409,
        problem.code === 'same-run' ? 'same_run' : 'not_comparable',
        problem.message,
      );
    }
    if (data.reports.length >= MAX_REPORTS) {
      throw new ReportError(
        409,
        'report_limit',
        `The limit of ${MAX_REPORTS} reports is reached. Reports are never deleted automatically.`,
      );
    }

    // Integrity: every reference must belong to its own run; no artifact may appear in both.
    assertRunEvidenceBelongsToRun(runA);
    assertRunEvidenceBelongsToRun(runB);
    const idsA = new Set((runA.evidence?.screenshots ?? []).map((s) => s.id));
    for (const shot of runB.evidence?.screenshots ?? []) {
      if (idsA.has(shot.id)) {
        throw new ReportError(
          422,
          'invalid_evidence',
          `Screenshot ${shot.id} is recorded for both runs, so it cannot belong to only one of them.`,
        );
      }
    }

    const probes = new Map([
      ...(await this.#probe(data, runA, [])),
      ...(await this.#probe(data, runB, [])),
    ]);
    const reportId = this.#newId();
    if (!SAFE_ID.test(reportId))
      throw new ReportError(500, 'internal_error', 'Invalid report id.');
    const generatedAt = this.#now().toISOString();
    const { model, assetFiles, assetReferences } = buildComparisonReport({
      runA,
      runB,
      reportId,
      generatedAt,
      generator: { name: 'JourneyLedger report generator', revision: this.#revision },
      probes,
    });

    const totalBytes = [...assetFiles.values()].reduce((sum, b) => sum + b.length, 0);
    if (
      assetFiles.size > COMPARISON_REPORT_LIMITS.maxAssets ||
      totalBytes > COMPARISON_REPORT_LIMITS.maxTotalAssetBytes
    ) {
      throw new ReportError(
        413,
        'report_too_large',
        `This comparison would contain ${assetFiles.size} images (${Math.round(totalBytes / 1024 / 1024)} MB) from the two runs together; the limits are ${COMPARISON_REPORT_LIMITS.maxAssets} images and ${COMPARISON_REPORT_LIMITS.maxTotalAssetBytes / 1024 / 1024} MB. Nothing was exported.`,
      );
    }

    const html = renderComparisonHtml(model);
    const markdown = renderComparisonMarkdown(model);
    const manifestText = `${JSON.stringify(buildComparisonManifest(model, assetReferences), null, 2)}\n`;
    const mtime = new Date(generatedAt);
    const zipInput: Record<string, [Uint8Array, { level: 0 | 6; mtime: Date }]> = {
      'index.html': [Buffer.from(html, 'utf8'), { level: 6, mtime }],
      'report.md': [Buffer.from(markdown, 'utf8'), { level: 6, mtime }],
      'manifest.json': [Buffer.from(manifestText, 'utf8'), { level: 6, mtime }],
    };
    for (const [file, bytes] of assetFiles) zipInput[file] = [bytes, { level: 0, mtime }];
    const zip = Buffer.from(zipSync(zipInput));
    verifyZip(zip, Object.keys(zipInput));

    const pairRef = (run: TestRun) => ({
      id: run.id,
      status: run.status,
      startedAt: run.startedAt,
    });
    const record: ReportRecord = {
      id: reportId,
      kind: 'comparison',
      runIds: [runA.id, runB.id],
      comparison: { runA: pairRef(runA), runB: pairRef(runB) },
      // For a comparison these three repeat Run A only so older readers still parse the record.
      runId: runA.id,
      runStatus: runA.status,
      runStartedAt: runA.startedAt,
      createdAt: generatedAt,
      schemaVersion: COMPARISON_REPORT_SCHEMA_VERSION,
      status: 'ready',
      projectName: runA.project.name,
      journeyName: runA.journey.name,
      package: {
        fileName: `journeyledger-comparison-${runA.id.slice(0, 8)}-${runB.id.slice(0, 8)}-${reportId.slice(0, 8)}.zip`,
        byteSize: zip.length,
        sha256: createHash('sha256').update(zip).digest('hex'),
      },
      assetCount: assetFiles.size,
      evidenceCoverage: model.gaps.length === 0 ? 'complete' : 'incomplete',
      warnings: model.gaps,
    };
    await this.#publish(
      reportId,
      {
        html,
        markdown,
        manifestText,
        modelText: `${JSON.stringify(model, null, 2)}\n`,
        assetFiles,
        zip,
      },
      record,
    );
    return record;
  }

  #parseInput(raw: unknown): GenerateReportInput {
    const fail = (fields: Record<string, string>): never => {
      throw new ReportError(
        400,
        'validation',
        'The submitted data is not valid.',
        fields,
      );
    };
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return fail({ runId: 'Choose a finished run.' });
    }
    const body = raw as Record<string, unknown>;
    for (const key of Object.keys(body)) {
      if (key !== 'runId' && key !== 'comparisonIds') {
        fail({ [key]: 'This field is not accepted.' });
      }
    }
    if (typeof body.runId !== 'string' || !SAFE_ID.test(body.runId)) {
      return fail({ runId: 'Choose a finished run.' });
    }
    const result: GenerateReportInput = { runId: body.runId };
    if (body.comparisonIds !== undefined) {
      const ids = body.comparisonIds;
      if (
        !Array.isArray(ids) ||
        ids.length > MAX_COMPARISON_IDS ||
        ids.some((id) => typeof id !== 'string' || !SAFE_ID.test(id))
      ) {
        return fail({ comparisonIds: 'Use a list of comparison ids.' });
      }
      if (new Set(ids).size !== ids.length) {
        return fail({ comparisonIds: 'Each comparison can be listed only once.' });
      }
      result.comparisonIds = ids as string[];
    }
    return result;
  }

  /** Read every image the report will refer to. Never throws for a missing or damaged file. */
  async #probe(
    data: StoreData,
    run: TestRun,
    comparisons: ComparisonRecord[],
  ): Promise<Map<string, ImageProbe>> {
    const probes = new Map<string, ImageProbe>();
    const read = async (
      folder: string,
      id: string,
      expect: { sha256?: string; byteSize?: number },
    ): Promise<void> => {
      const key = probeKey(folder, id);
      if (probes.has(key)) return;
      let bytes: Buffer;
      try {
        bytes = await this.#artifacts.read(folder, id);
      } catch (error) {
        if (error instanceof ArtifactIdError) {
          throw new ReportError(
            422,
            'invalid_evidence',
            'An image reference is not a valid identifier.',
          );
        }
        probes.set(key, { state: 'file-missing' });
        return;
      }
      try {
        const size = readPngSize(bytes);
        if (size.width === 0 || size.height === 0) throw new Error('it has no pixels');
      } catch (error) {
        probes.set(key, { state: 'file-invalid', problem: (error as Error).message });
        return;
      }
      if (expect.byteSize !== undefined && expect.byteSize !== bytes.length) {
        probes.set(key, {
          state: 'file-invalid',
          problem: 'its size differs from the recorded size, so it may have been changed',
        });
        return;
      }
      if (
        expect.sha256 !== undefined &&
        expect.sha256 !== createHash('sha256').update(bytes).digest('hex')
      ) {
        probes.set(key, {
          state: 'file-invalid',
          problem: 'it does not match its recorded checksum, so it may have been changed',
        });
        return;
      }
      probes.set(key, { state: 'present', bytes });
    };

    for (const shot of run.evidence?.screenshots ?? []) {
      if (shot.status !== 'captured') continue;
      await read(
        run.id,
        shot.id,
        shot.byteSize === undefined ? {} : { byteSize: shot.byteSize },
      );
    }
    for (const c of comparisons) {
      const baseline = data.baselines.find((b) => b.id === c.baseline.versionId);
      if (baseline) {
        await read(BASELINE_FOLDER, baseline.imageArtifactId, {
          sha256: baseline.image.sha256,
        });
      }
      if (c.diffArtifactId) await read(COMPARISON_FOLDER, c.diffArtifactId, {});
    }
    return probes;
  }

  async list(): Promise<ReportListItem[]> {
    const records = await this.#store.listReports();
    return Promise.all(
      records.map(async (record) => ({
        ...record,
        packageAvailable: await this.#exists(record.id, 'package.zip'),
      })),
    );
  }

  async detail(id: string): Promise<ReportDetail> {
    const record = await this.#store.getReport(id);
    let stored: unknown;
    try {
      stored = JSON.parse(await readFile(path.join(this.#dir(id), 'model.json'), 'utf8'));
    } catch {
      stored = null; // the record stays; the preview says the files are gone
    }
    const packageAvailable = await this.#exists(id, 'package.zip');
    if (record.kind === 'comparison') {
      return {
        record,
        packageAvailable,
        model: null,
        comparisonModel: stored as ComparisonReportModel | null,
      };
    }
    return { record, packageAvailable, model: stored as ReportModel | null };
  }

  async #exists(id: string, file: string): Promise<boolean> {
    try {
      return (await stat(path.join(this.#dir(id), file))).isFile();
    } catch {
      return false;
    }
  }

  /**
   * One of the report's own files by name. Only the fixed names and generated asset names are
   * accepted; anything else is a 404, never a path lookup.
   */
  async file(id: string, name: string): Promise<ServedFile> {
    const record = await this.#store.getReport(id);
    let contentType: string;
    let relative: string;
    if (name === 'package.zip') {
      contentType = 'application/zip';
      relative = 'package.zip';
    } else if (name === 'index.html') {
      contentType = 'text/html; charset=utf-8';
      relative = 'index.html';
    } else if (name === 'report.md') {
      contentType = 'text/plain; charset=utf-8';
      relative = 'report.md';
    } else if (name === 'manifest.json') {
      contentType = 'application/json; charset=utf-8';
      relative = 'manifest.json';
    } else if (name.startsWith('assets/') && ASSET_NAME.test(name.slice(7))) {
      contentType = 'image/png';
      relative = name;
    } else {
      throw new NotFoundError('Report file not found.');
    }
    try {
      const bytes = await readFile(path.join(this.#dir(id), relative));
      return {
        bytes,
        contentType,
        fileName:
          name === 'package.zip' ? record.package.fileName : path.basename(relative),
      };
    } catch {
      throw new ReportError(
        404,
        'package_missing',
        name === 'package.zip'
          ? 'The report package is no longer on disk. Generate a new report from the run.'
          : 'This report file is no longer on disk.',
      );
    }
  }
}

/** Every screenshot and the scan must belong to THIS run: a reference elsewhere is an error. */
export function assertRunEvidenceBelongsToRun(run: TestRun): void {
  const bad = (message: string): never => {
    throw new ReportError(422, 'invalid_evidence', message);
  };
  const stepIds = new Set(run.steps.map((s) => s.stepId));
  const shotIds = new Set<string>();
  for (const shot of run.evidence?.screenshots ?? []) {
    if (shot.runId !== run.id) bad(`Screenshot ${shot.id} belongs to another run.`);
    if (!stepIds.has(shot.stepId))
      bad(`Screenshot ${shot.id} refers to a step this run does not have.`);
    if (!isSafeArtifactId(shot.id)) bad('A screenshot has an invalid identifier.');
    shotIds.add(shot.id);
  }
  const scan = run.accessibility;
  if (scan) {
    if (scan.runId !== run.id) bad(`The accessibility scan belongs to another run.`);
    if (scan.checkpoint && !stepIds.has(scan.checkpoint.stepId)) {
      bad('The accessibility scan refers to a step this run does not have.');
    }
    if (scan.nearbyScreenshotId !== undefined && !shotIds.has(scan.nearbyScreenshotId)) {
      bad('The accessibility scan refers to a screenshot this run does not have.');
    }
  }
}

/**
 * Which comparisons go in the report.
 * - Explicit ids: exactly those; each must belong to this run, or it is a validation error.
 * - Otherwise: for each screenshot, the latest FINISHED comparison that exists when generation
 *   begins (any outcome, including incompatible and error). The baseline is the one recorded
 *   inside that comparison, never "whatever is active now".
 */
function selectComparisons(
  data: StoreData,
  run: TestRun,
  explicit: string[] | undefined,
): { comparisons: ComparisonRecord[]; mode: 'explicit' | 'latest-at-generation' } {
  const shots = new Map((run.evidence?.screenshots ?? []).map((s) => [s.id, s]));
  let chosen: ComparisonRecord[];
  let mode: 'explicit' | 'latest-at-generation';
  if (explicit !== undefined) {
    mode = 'explicit';
    chosen = explicit.map((id) => {
      const found = data.comparisons.find((c) => c.id === id);
      if (!found) {
        throw new ReportError(400, 'validation', 'The submitted data is not valid.', {
          comparisonIds: `Comparison ${id} was not found.`,
        });
      }
      if (found.candidate.runId !== run.id) {
        throw new ReportError(400, 'validation', 'The submitted data is not valid.', {
          comparisonIds: `Comparison ${id} belongs to a different run and cannot be part of this report.`,
        });
      }
      return found;
    });
    const seen = new Set<string>();
    for (const c of chosen) {
      if (seen.has(c.candidate.artifactId)) {
        throw new ReportError(400, 'validation', 'The submitted data is not valid.', {
          comparisonIds: 'Choose at most one comparison for each screenshot.',
        });
      }
      seen.add(c.candidate.artifactId);
    }
  } else {
    mode = 'latest-at-generation';
    const latest = new Map<string, ComparisonRecord>();
    for (const c of data.comparisons) {
      if (c.candidate.runId !== run.id) continue;
      const previous = latest.get(c.candidate.artifactId);
      if (!previous || previous.createdAt.localeCompare(c.createdAt) <= 0) {
        latest.set(c.candidate.artifactId, c);
      }
    }
    chosen = [...latest.values()];
  }
  for (const c of chosen) {
    const shot = shots.get(c.candidate.artifactId);
    if (!shot || shot.stepId !== c.candidate.stepId) {
      throw new ReportError(
        422,
        'invalid_evidence',
        `Comparison ${c.id} refers to a screenshot or step that is not part of this run.`,
      );
    }
    const baseline = data.baselines.find((b) => b.id === c.baseline.versionId);
    if (!baseline || baseline.imageArtifactId !== c.baseline.artifactId) {
      throw new ReportError(
        422,
        'invalid_evidence',
        `Comparison ${c.id} refers to a baseline version that is not recorded.`,
      );
    }
    if (c.diffArtifactId !== undefined && !isSafeArtifactId(c.diffArtifactId)) {
      throw new ReportError(
        422,
        'invalid_evidence',
        `Comparison ${c.id} has an invalid image reference.`,
      );
    }
  }
  chosen.sort((a, b) => a.candidate.stepPosition - b.candidate.stepPosition);
  return { comparisons: chosen, mode };
}

function buildManifest(
  model: ReportModel,
  references: Map<string, string[]>,
): ReportManifest {
  return {
    reportSchemaVersion: model.schemaVersion,
    reportId: model.overview.reportId,
    generatedAt: model.overview.generatedAt,
    generator: model.provenance.reportGenerator,
    runId: model.overview.runId,
    files: [
      {
        path: 'index.html',
        description:
          'Static HTML report. No scripts; needs the assets folder for images.',
      },
      {
        path: 'report.md',
        description:
          'The same report as Markdown, with relative image links into assets/.',
      },
      {
        path: 'manifest.json',
        description: 'This file: the frozen selection, asset mapping and warnings.',
      },
      { path: 'assets/', description: 'The exact PNG images the report refers to.' },
    ],
    selection: model.selection,
    assets: model.assets.map((a) => ({ ...a, references: references.get(a.path) ?? [] })),
    evidenceCoverage: model.summary.evidenceCoverage,
    warnings: model.summary.gaps,
    howToOpen: HOW_TO_OPEN,
  };
}

/** Read the archive back and check it holds exactly the expected entries before it is used. */
function verifyZip(zip: Buffer, expected: string[]): void {
  const entries = Object.keys(unzipSync(zip));
  const missing = expected.filter((name) => !entries.includes(name));
  if (missing.length > 0 || entries.length !== expected.length) {
    throw new ReportError(
      500,
      'report_archive_failed',
      'The report archive could not be verified. Nothing was published.',
    );
  }
}

import { readFile } from 'node:fs/promises';
import http from 'node:http';
import type { ApiErrorBody } from '../shared/types.ts';
import { summariseRun } from '../shared/types.ts';
import { applyImport, exportJourney, previewImport } from './journeyImport.ts';
import { isLoopbackHostname } from '../shared/validation.ts';
import type { RunManager } from './runner/runManager.ts';
import { RunnerBusyError, RunRejectedError } from './runner/runManager.ts';
import {
  ConflictError,
  JsonStore,
  NotFoundError,
  StoreCorruptError,
  ValidationError,
} from './store.ts';
import { ReportError, ReportManager } from './reports/reportManager.ts';
import { VisualError, VisualManager } from './visual/visualManager.ts';

/**
 * The local HTTP API.
 *
 * Security boundary (see CLAUDE.md and docs/DECISIONS.md D-010):
 * - The caller binds it to 127.0.0.1 only.
 * - Requests whose Host or Origin is not a loopback name are refused. This blocks DNS
 *   rebinding (a web page re-pointing its own hostname at 127.0.0.1) and other websites
 *   trying to call the API from the user's browser.
 * - No CORS headers are ever sent, so browsers will not let other origins read responses.
 * - Writes must be application/json, which a plain cross-site HTML form cannot send.
 * - Request bodies are size-limited. The data file path is fixed by the server, not clients.
 */

export const MAX_BODY_BYTES = 256 * 1024;

class HttpError extends Error {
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
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** `[::1]:8787` -> `[::1]`, `localhost:5173` -> `localhost`. */
function hostnameOf(hostHeader: string): string {
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':', 1)[0] ?? '';
}

function assertLoopbackRequest(req: http.IncomingMessage): void {
  const host = req.headers.host;
  if (typeof host !== 'string' || !isLoopbackHostname(hostnameOf(host))) {
    throw new HttpError(
      403,
      'forbidden_host',
      'This service only answers requests addressed to localhost.',
    );
  }
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let originHost: string;
    try {
      originHost = new URL(origin).hostname;
    } catch {
      throw new HttpError(403, 'forbidden_origin', 'Request origin is not allowed.');
    }
    if (!isLoopbackHostname(originHost)) {
      throw new HttpError(403, 'forbidden_origin', 'Request origin is not allowed.');
    }
  }
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(
      415,
      'unsupported_media_type',
      'Send the body as application/json.',
    );
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES)
      throw new HttpError(413, 'payload_too_large', 'The request body is too large.');
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  extra: http.OutgoingHttpHeaders = {},
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
  res.end(payload);
}

function sendError(res: http.ServerResponse, error: unknown): void {
  let status = 500;
  let body: ApiErrorBody['error'] = {
    code: 'internal_error',
    message: 'Something went wrong on the local service.',
  };
  if (error instanceof HttpError) {
    status = error.status;
    body = {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  } else if (error instanceof ValidationError) {
    status = 400;
    body = { code: 'validation', message: error.message, fields: error.fields };
  } else if (error instanceof RunnerBusyError) {
    status = 409;
    body = { code: 'run_busy', message: error.message };
  } else if (error instanceof RunRejectedError) {
    status = error.code === 'accessibility_unavailable' ? 500 : 422;
    body = { code: error.code, message: error.message };
  } else if (error instanceof VisualError) {
    status = error.status;
    body = {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  } else if (error instanceof ReportError) {
    status = error.status;
    body = {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  } else if (error instanceof ConflictError) {
    status = 409;
    body = { code: 'baseline_conflict', message: error.message };
  } else if (error instanceof NotFoundError) {
    status = 404;
    body = { code: 'not_found', message: error.message };
  } else if (error instanceof StoreCorruptError) {
    status = 500;
    body = { code: 'store_corrupt', message: error.message };
  } else {
    console.error('Unexpected error:', error);
  }
  sendJson(res, status, { error: body } satisfies ApiErrorBody);
}

const ID_IN_PATH = /^[A-Za-z0-9_-]{1,64}$/;

async function route(
  store: JsonStore,
  runner: RunManager,
  visual: VisualManager,
  reports: ReportManager,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const segments = url.pathname.split('/').filter(Boolean); // ['api', 'projects', ':id']
  const method = req.method ?? 'GET';

  const methodNotAllowed = (allowed: string[]): never => {
    throw new HttpError(
      405,
      'method_not_allowed',
      `Use ${allowed.join(' or ')} for this address.`,
    );
  };

  if (segments[0] !== 'api') throw new HttpError(404, 'not_found', 'Not found.');
  const [, resource, idPart, ...extra] = segments;

  // Visual review: GET /api/visual (overview) and GET /api/visual/runs/:id (one run's rows).
  if (resource === 'visual') {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    if (idPart === undefined) return sendJson(res, 200, await visual.overview());
    const runId = extra[0];
    if (
      idPart === 'runs' &&
      runId !== undefined &&
      extra.length === 1 &&
      ID_IN_PATH.test(runId)
    ) {
      return sendJson(res, 200, await visual.runVisual(runId));
    }
    throw new HttpError(404, 'not_found', 'Not found.');
  }

  // Evidence reports (Day 8). Generating only reads recorded evidence: no browser, screenshot,
  // comparison, scan or approval happens here.
  //   GET  /api/reports                 list        POST /api/reports   generate (JSON body)
  //   POST /api/reports/comparison      { runA, runB }  export the comparison of one ordered pair
  //   GET  /api/reports/:id             metadata and the frozen model
  //   GET  /api/reports/:id/files/<n>   package.zip | index.html | report.md | manifest.json |
  //                                     assets/img-NNN-xxxxxxxx.png (fixed names, no paths)
  if (resource === 'reports') {
    if (idPart === 'comparison' && extra.length === 0) {
      // Export the comparison of one ordered pair of runs. Only { runA, runB } is read.
      if (method !== 'POST') return methodNotAllowed(['POST']);
      return sendJson(
        res,
        201,
        await reports.generateComparison(await readJsonBody(req)),
      );
    }
    if (idPart === undefined) {
      if (method === 'GET') return sendJson(res, 200, await reports.list());
      if (method === 'POST') {
        return sendJson(res, 201, await reports.generate(await readJsonBody(req)));
      }
      return methodNotAllowed(['GET', 'POST']);
    }
    if (!ID_IN_PATH.test(idPart)) throw new HttpError(404, 'not_found', 'Not found.');
    if (method !== 'GET') return methodNotAllowed(['GET']);
    if (extra.length === 0) return sendJson(res, 200, await reports.detail(idPart));
    if (extra[0] !== 'files' || extra.length < 2 || extra.length > 3) {
      throw new HttpError(404, 'not_found', 'Not found.');
    }
    const name = extra.slice(1).join('/');
    const file = await reports.file(idPart, name);
    const asAttachment =
      name === 'package.zip' || url.searchParams.get('download') === '1';
    res.writeHead(200, {
      'Content-Type': file.contentType,
      'Content-Length': file.bytes.length,
      'Content-Disposition': `${asAttachment ? 'attachment' : 'inline'}; filename="${file.fileName}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // The report may show only its own images and styles: no script, frame or form can run.
      // (The preview iframe is additionally sandboxed by the app.)
      'Content-Security-Policy':
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    });
    res.end(file.bytes);
    return;
  }

  // Journey definitions (Day 14). Export reads one journey; import preview reads only; apply creates one.
  //   GET  /api/journeys/:id/export          the portable file for one saved journey
  //   POST /api/journey-imports/preview      { projectId, document }  validate and describe, saves nothing
  //   POST /api/journey-imports/apply        { projectId, document }  create one new journey
  if (
    resource === 'journeys' &&
    idPart !== undefined &&
    extra.length === 1 &&
    extra[0] === 'export'
  ) {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return sendJson(res, 200, await exportJourney(store, idPart));
  }
  if (
    resource === 'journey-imports' &&
    (idPart === 'preview' || idPart === 'apply') &&
    extra.length === 0
  ) {
    if (method !== 'POST') return methodNotAllowed(['POST']);
    const importContext = {
      store,
      approvedOrigins: runner.info().approvedOrigins,
      maxRunnableSteps: runner.info().limits.maxSteps,
    };
    const body = await readJsonBody(req);
    return idPart === 'preview'
      ? sendJson(res, 200, await previewImport(importContext, body))
      : sendJson(res, 201, await applyImport(importContext, body));
  }

  if (extra.length > 0) throw new HttpError(404, 'not_found', 'Not found.');
  if (idPart !== undefined && !ID_IN_PATH.test(idPart))
    throw new HttpError(404, 'not_found', 'Not found.');

  if (resource === 'health' && idPart === undefined) {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return sendJson(res, 200, { ok: true });
  }

  if (resource === 'projects') {
    if (idPart === undefined) {
      if (method === 'GET') return sendJson(res, 200, await store.listProjects());
      if (method === 'POST')
        return sendJson(res, 201, await store.createProject(await readJsonBody(req)));
      return methodNotAllowed(['GET', 'POST']);
    }
    if (method === 'GET') return sendJson(res, 200, await store.getProject(idPart));
    if (method === 'PUT')
      return sendJson(
        res,
        200,
        await store.updateProject(idPart, await readJsonBody(req)),
      );
    return methodNotAllowed(['GET', 'PUT']);
  }

  if (resource === 'journeys') {
    if (idPart === undefined) {
      if (method === 'GET') {
        const projectId = url.searchParams.get('projectId') ?? undefined;
        return sendJson(res, 200, await store.listJourneys(projectId));
      }
      if (method === 'POST')
        return sendJson(res, 201, await store.createJourney(await readJsonBody(req)));
      return methodNotAllowed(['GET', 'POST']);
    }
    if (method === 'GET') return sendJson(res, 200, await store.getJourney(idPart));
    if (method === 'PUT')
      return sendJson(
        res,
        200,
        await store.updateJourney(idPart, await readJsonBody(req)),
      );
    return methodNotAllowed(['GET', 'PUT']);
  }

  if (resource === 'runner' && idPart === undefined) {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return sendJson(res, 200, runner.info());
  }

  if (resource === 'baselines') {
    // POST only: approving is an explicit action. Nothing approves a baseline automatically.
    if (idPart !== undefined || method !== 'POST') return methodNotAllowed(['POST']);
    return sendJson(res, 201, await visual.approveBaseline(await readJsonBody(req)));
  }

  if (resource === 'comparisons') {
    if (idPart === undefined) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      // Compares screenshots that already exist. It never starts a browser or recaptures.
      return sendJson(res, 201, {
        results: await visual.compare(await readJsonBody(req)),
      });
    }
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return sendJson(res, 200, await visual.comparisonDetail(idPart));
  }

  if (resource === 'artifacts') {
    // GET /api/artifacts/:id[?download=1] returns the PNG. The id is looked up in the store; the
    // file path is built by the server from the stored run id and artifact id, never from input.
    if (idPart === undefined) throw new HttpError(404, 'not_found', 'Not found.');
    if (method !== 'GET') return methodNotAllowed(['GET']);
    // A run screenshot, a baseline's own copy, or a difference image: all found by id.
    const record = await store.findArtifact(idPart);
    if (!record.hasImage) {
      throw new HttpError(404, 'not_found', 'This capture has no image.');
    }
    let bytes: Buffer;
    try {
      bytes = await readFile(runner.artifacts.resolve(record.folder, idPart));
    } catch {
      throw new HttpError(
        404,
        'image_missing',
        'The image file is missing from the local artifact folder.',
      );
    }
    const download = url.searchParams.get('download') === '1';
    const fileName = `journeyledger-${record.label}.png`;
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': bytes.length,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${fileName}"`,
      // Not cached: if the file is later deleted the viewer must say so, not show a stale copy.
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    res.end(bytes);
    return;
  }

  if (resource === 'runs') {
    if (idPart === undefined) {
      if (method === 'GET') {
        const journeyId = url.searchParams.get('journeyId') ?? undefined;
        const runs = await store.listRuns(journeyId === undefined ? {} : { journeyId });
        return sendJson(res, 200, runs.map(summariseRun));
      }
      if (method === 'POST') {
        // Only a journey id is read. Nothing in the body can choose a URL, path, browser,
        // command or timeout.
        const body = await readJsonBody(req);
        const journeyId =
          typeof body === 'object' && body !== null && 'journeyId' in body
            ? (body as { journeyId: unknown }).journeyId
            : undefined;
        if (typeof journeyId !== 'string' || !ID_IN_PATH.test(journeyId)) {
          throw new HttpError(400, 'validation', 'The submitted data is not valid.', {
            journeyId: 'Choose a saved journey to run.',
          });
        }
        // The only option a client may set is whether to include an accessibility scan. It must
        // be a real boolean; the scan's profile, scope and time budget are server configuration.
        const wanted =
          typeof body === 'object' && body !== null && 'accessibility' in body
            ? (body as { accessibility: unknown }).accessibility
            : undefined;
        if (wanted !== undefined && typeof wanted !== 'boolean') {
          throw new HttpError(400, 'validation', 'The submitted data is not valid.', {
            accessibility: 'Use true or false.',
          });
        }
        return sendJson(
          res,
          202,
          await runner.start(journeyId, { accessibility: wanted === true }),
        );
      }
      return methodNotAllowed(['GET', 'POST']);
    }
    if (method === 'GET') return sendJson(res, 200, await store.getRun(idPart));
    return methodNotAllowed(['GET']);
  }

  throw new HttpError(404, 'not_found', 'Not found.');
}

/** Build the HTTP server without starting it to listen. */
export function createApiServer(
  store: JsonStore,
  runner: RunManager,
  visual: VisualManager = new VisualManager({ store, artifacts: runner.artifacts }),
  reports: ReportManager = new ReportManager({
    store,
    artifacts: runner.artifacts,
    isRunActive: (runId) => runner.info().activeRunId === runId,
  }),
): http.Server {
  return http.createServer((req, res) => {
    void (async () => {
      try {
        assertLoopbackRequest(req);
        await route(store, runner, visual, reports, req, res);
      } catch (error) {
        sendError(res, error);
      }
    })();
  });
}

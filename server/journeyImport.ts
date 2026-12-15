import type { JourneyDefinition } from '../shared/journeyFile.ts';
import {
  buildJourneyFile,
  MAX_JOURNEY_FILE_BYTES,
  validateJourneyFile,
} from '../shared/journeyFile.ts';
import type { Project, TestJourney } from '../shared/types.ts';
import type { FieldErrors } from '../shared/validation.ts';
import { resolveStepUrl } from './runner/config.ts';
import { ValidationError } from './store.ts';
import type { JsonStore } from './store.ts';

/**
 * Journey export and import (Day 14). Preview only reads. Apply validates what it receives again
 * and saves ONE complete journey through the store's serialized, atomic create. A file can never
 * choose ids, timestamps, the project or the allowed origins.
 */

const ID_PATTERN_FOR_IDS = /^[A-Za-z0-9_-]{1,64}$/;

export interface ImportContext {
  store: JsonStore;
  approvedOrigins: readonly string[];
  /** The runner's current step limit (a journey longer than this can be saved but not run). */
  maxRunnableSteps: number;
}

export interface Warning {
  code: string;
  message: string;
}

/** Export: the file for one saved journey, or a refusal that says why. */
export async function exportJourney(store: JsonStore, journeyId: string) {
  const journey = await store.getJourney(journeyId);
  const built = buildJourneyFile(journey);
  if (!built.ok) {
    throw new ValidationError(
      Object.fromEntries(
        Object.entries(built.errors).map(([key, message]) => [`export.${key}`, message]),
      ),
    );
  }
  return built.value;
}

function parseBody(raw: unknown): { projectId: string; document: unknown } {
  const errors: FieldErrors = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ValidationError({
      _form: 'Expected an object with projectId and document.',
    });
  }
  const body = raw as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (key !== 'projectId' && key !== 'document') {
      errors[key] = `"${key}" is not accepted here.`;
    }
  }
  const { projectId } = body;
  if (typeof projectId !== 'string' || !ID_PATTERN_FOR_IDS.test(projectId)) {
    errors.projectId = 'Choose an existing destination project.';
  }
  if (body.document === undefined) {
    errors.document = 'The journey file content is required.';
  } else if (
    Buffer.byteLength(JSON.stringify(body.document), 'utf8') > MAX_JOURNEY_FILE_BYTES
  ) {
    errors.document = `The journey file is larger than the ${MAX_JOURNEY_FILE_BYTES / 1024} KiB limit.`;
  }
  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return { projectId: projectId as string, document: body.document };
}

function definitionOf(document: unknown): JourneyDefinition {
  const checked = validateJourneyFile(document);
  if (!checked.ok) {
    throw new ValidationError(
      Object.fromEntries(
        Object.entries(checked.errors).map(([key, message]) => [
          key === '_form' ? 'document' : `document.${key}`,
          message,
        ]),
      ),
    );
  }
  return checked.value;
}

/** Resolve every Navigate path against the destination as it is NOW; refuse anything that leaves it. */
function resolveSteps(project: Project, definition: JourneyDefinition) {
  const errors: FieldErrors = {};
  let base: URL | undefined;
  try {
    base = new URL(project.baseUrl);
  } catch {
    errors.projectId = 'The destination project has an address that cannot be used.';
  }
  const resolved = new Map<number, string>();
  if (base) {
    definition.steps.forEach((step, index) => {
      if (step.type !== 'navigate') return;
      const result = resolveStepUrl(base, step.path);
      if (result.ok) resolved.set(index, result.url);
      else errors[`document.journey.steps.${index}.path`] = result.message;
    });
  }
  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return { origin: base?.origin ?? '', resolved };
}

function describe(
  ctx: ImportContext,
  project: Project,
  definition: JourneyDefinition,
  sameName: TestJourney[],
  resolution: ReturnType<typeof resolveSteps>,
) {
  const warnings: Warning[] = [];
  if (!ctx.approvedOrigins.includes(resolution.origin)) {
    warnings.push({
      code: 'target_not_approved',
      message: `${resolution.origin} is not an approved run target of this service, so the imported journey can be saved but not run until whoever starts the service approves that address. The import does not change this.`,
    });
  }
  if (definition.steps.length > ctx.maxRunnableSteps) {
    warnings.push({
      code: 'exceeds_runner_step_limit',
      message: `The journey has ${definition.steps.length} steps; the runner currently accepts at most ${ctx.maxRunnableSteps}.`,
    });
  }
  if (sameName.length > 0) {
    warnings.push({
      code: 'same_name_exists',
      message: `${sameName.length} journey(s) in this project already have the exact name "${definition.name}". Names are not unique: the import adds a separate copy and never changes an existing journey.`,
    });
  }
  return {
    destination: {
      projectId: project.id,
      projectName: project.name,
      baseUrl: project.baseUrl,
      origin: resolution.origin,
      approvedForRuns: ctx.approvedOrigins.includes(resolution.origin),
    },
    journey: {
      name: definition.name,
      description: definition.description ?? null,
      viewport: definition.viewport,
      stepCount: definition.steps.length,
    },
    steps: definition.steps.map((step, index) => ({
      position: index + 1,
      ...step,
      ...(step.type === 'navigate'
        ? { resolvedUrl: resolution.resolved.get(index) ?? null }
        : {}),
    })),
    sameNameJourneys: sameName.map((journey) => ({ id: journey.id, name: journey.name })),
    warnings,
  };
}

async function inspect(ctx: ImportContext, raw: unknown) {
  const { projectId, document } = parseBody(raw);
  const definition = definitionOf(document);
  const project = await ctx.store.getProject(projectId); // 404 when it does not exist
  const resolution = resolveSteps(project, definition);
  const sameName = (await ctx.store.listJourneys(projectId)).filter(
    (journey) => journey.name === definition.name,
  );
  return { projectId, definition, project, resolution, sameName };
}

/** Validate and describe what an import WOULD create. Reads only: nothing is saved or reserved. */
export async function previewImport(ctx: ImportContext, raw: unknown) {
  const { definition, project, resolution, sameName } = await inspect(ctx, raw);
  return {
    mode: 'preview' as const,
    created: false as const,
    formatVersion: 1,
    ...describe(ctx, project, definition, sameName, resolution),
  };
}

/** Create exactly one new journey in the chosen project. */
export async function applyImport(ctx: ImportContext, raw: unknown) {
  const { projectId, definition, project, resolution, sameName } = await inspect(
    ctx,
    raw,
  );
  const created = await ctx.store.createJourney(
    { projectId, ...definition },
    {
      // Runs inside the store's locked read-modify-write, against the project as it is at that moment.
      checkProject: (current) => {
        const errors: FieldErrors = {};
        try {
          resolveSteps(current, definition);
        } catch (error) {
          if (error instanceof ValidationError) Object.assign(errors, error.fields);
          else throw error;
        }
        return Object.keys(errors).length > 0 ? errors : undefined;
      },
    },
  );
  return {
    mode: 'apply' as const,
    created: true as const,
    formatVersion: 1,
    ...describe(ctx, project, definition, sameName, resolution),
    journey: {
      id: created.id,
      projectId: created.projectId,
      name: created.name,
      description: created.description ?? null,
      viewport: created.viewport,
      stepCount: created.steps.length,
      createdAt: created.createdAt,
    },
  };
}

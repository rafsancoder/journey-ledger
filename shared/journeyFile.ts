import type { JourneyStep, Viewport } from './types.ts';
import { STEP_TYPES, VIEWPORTS } from './types.ts';
import type { FieldErrors, ValidationResult } from './validation.ts';
import { LIMITS, validateJourneyInput } from './validation.ts';

/**
 * The portable journey file (Day 14): ONE journey definition per file, as plain JSON.
 *
 *   {
 *     "format": "journeyledger.journey",
 *     "formatVersion": 1,
 *     "journey": { "name", "description"?, "viewport", "steps": [ ... ] }
 *   }
 *
 * `formatVersion` is this file's own contract. It is not the store's schema version, the CLI's
 * output version or the package version. The file carries only what a person authored; the
 * destination project supplies the address. Strings are kept exactly as written: a value that
 * the editor would have trimmed is REJECTED here instead of being silently changed.
 *
 * Pure module: used by the browser-free service, the CLI and the tests.
 */

export const JOURNEY_FILE_FORMAT = 'journeyledger.journey';
export const JOURNEY_FILE_VERSION = 1;
/** Largest file the CLI will read and the largest document the service will take (UTF-8 bytes). */
export const MAX_JOURNEY_FILE_BYTES = 192 * 1024;

export type PortableStep =
  | { type: 'navigate'; path: string }
  | { type: 'click'; selector: string }
  | { type: 'assert-text'; selector: string; expectedText: string };

export interface JourneyDefinition {
  name: string;
  description?: string;
  viewport: Viewport;
  steps: PortableStep[];
}

export interface JourneyFile {
  format: typeof JOURNEY_FILE_FORMAT;
  formatVersion: typeof JOURNEY_FILE_VERSION;
  journey: JourneyDefinition;
}

type Dict = Record<string, unknown>;
const isDict = (value: unknown): value is Dict =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const STEP_FIELDS: Record<PortableStep['type'], readonly string[]> = {
  navigate: ['type', 'path'],
  click: ['type', 'selector'],
  'assert-text': ['type', 'selector', 'expectedText'],
};

/** Every key must be known: an unexpected field is an error, never ignored or merged. */
function rejectUnknownKeys(
  source: Dict,
  allowed: readonly string[],
  at: string,
  errors: FieldErrors,
): void {
  for (const key of Object.keys(source)) {
    if (!allowed.includes(key)) {
      errors[at === '' ? key : `${at}.${key}`] =
        `"${key}" is not a field of this format.`;
    }
  }
}

/** A text field must be a non-empty string that the editor would not change by trimming it. */
function checkExactText(
  value: unknown,
  at: string,
  label: string,
  errors: FieldErrors,
): void {
  if (typeof value !== 'string') {
    errors[at] = `${label} must be text.`;
  } else if (value === '') {
    errors[at] = `${label} must not be empty (leave the field out).`;
  } else if (value !== value.trim()) {
    errors[at] =
      `${label} starts or ends with spaces or line breaks. Files keep text exactly as written, so remove them.`;
  }
}

/**
 * Check a parsed document. On success returns the definition built field by field from the
 * allowed names, so nothing else in the file can reach a stored record. Error keys are
 * `format`, `formatVersion` and `journey.<field>` paths such as `journey.steps.2.selector`.
 */
export function validateJourneyFile(raw: unknown): ValidationResult<JourneyDefinition> {
  if (!isDict(raw)) {
    return { ok: false, errors: { _form: 'A journey file must be a JSON object.' } };
  }
  const errors: FieldErrors = {};
  rejectUnknownKeys(raw, ['format', 'formatVersion', 'journey'], '', errors);

  if (raw.format !== JOURNEY_FILE_FORMAT) {
    errors.format =
      raw.format === undefined
        ? `"format" is missing; expected "${JOURNEY_FILE_FORMAT}".`
        : `This is not a JourneyLedger journey file (expected format "${JOURNEY_FILE_FORMAT}").`;
  }
  const version = raw.formatVersion;
  if (version === undefined) {
    errors.formatVersion = '"formatVersion" is missing.';
  } else if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    errors.formatVersion = '"formatVersion" must be a whole number, 1 or more.';
  } else if (version > JOURNEY_FILE_VERSION) {
    errors.formatVersion = `Format version ${version} is newer than this program understands (it reads version ${JOURNEY_FILE_VERSION}). Update JourneyLedger or export the journey again.`;
  } else if (version !== JOURNEY_FILE_VERSION) {
    errors.formatVersion = `Format version ${version} is not supported (this program reads version ${JOURNEY_FILE_VERSION}).`;
  }

  const journey = raw.journey;
  if (!isDict(journey)) {
    errors.journey = '"journey" must be an object.';
    return { ok: false, errors };
  }
  rejectUnknownKeys(
    journey,
    ['name', 'description', 'viewport', 'steps'],
    'journey',
    errors,
  );
  checkExactText(journey.name, 'journey.name', 'Journey name', errors);
  if (journey.description !== undefined) {
    checkExactText(journey.description, 'journey.description', 'Description', errors);
  }
  if (
    typeof journey.viewport !== 'string' ||
    !VIEWPORTS.includes(journey.viewport as Viewport)
  ) {
    errors['journey.viewport'] = 'Viewport must be "desktop" or "mobile".';
  }

  const steps = journey.steps;
  if (!Array.isArray(steps)) {
    errors['journey.steps'] = 'Steps must be a list.';
  } else if (steps.length > LIMITS.maxSteps) {
    errors['journey.steps'] = `A journey can have at most ${LIMITS.maxSteps} steps.`;
  } else {
    steps.forEach((step: unknown, index: number) => {
      const at = `journey.steps.${index}`;
      if (!isDict(step)) {
        errors[at] = 'Each step must be an object.';
        return;
      }
      const type = step.type;
      if (typeof type !== 'string' || !(STEP_TYPES as readonly string[]).includes(type)) {
        errors[`${at}.type`] =
          `Unsupported step action. Supported: ${STEP_TYPES.join(', ')}.`;
        return;
      }
      const fields = STEP_FIELDS[type as PortableStep['type']];
      rejectUnknownKeys(step, fields, at, errors);
      for (const field of fields) {
        if (field === 'type') continue;
        checkExactText(step[field], `${at}.${field}`, field, errors);
      }
    });
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  // Everything above only checked shape. The editor's own rules (lengths, control characters,
  // path and selector policy, at least one step) are applied by the same function the service
  // uses when a journey is typed in, so the two can never disagree.
  const checked = validateJourneyInput({ projectId: 'import', ...journey });
  if (!checked.ok) {
    const mapped: FieldErrors = {};
    for (const [key, message] of Object.entries(checked.errors)) {
      mapped[key === '_form' ? key : `journey.${key}`] = message;
    }
    return { ok: false, errors: mapped };
  }
  const value = checked.value;
  const definition: JourneyDefinition = {
    name: value.name,
    ...(value.description === undefined ? {} : { description: value.description }),
    viewport: value.viewport,
    steps: value.steps.map((step): PortableStep => {
      if (step.type === 'navigate') return { type: 'navigate', path: step.path };
      if (step.type === 'click') return { type: 'click', selector: step.selector };
      return {
        type: 'assert-text',
        selector: step.selector,
        expectedText: step.expectedText,
      };
    }),
  };
  return { ok: true, value: definition };
}

/** The part of a saved journey that is exported. */
export interface ExportableJourney {
  name: string;
  description?: string | undefined;
  viewport: string;
  steps: readonly JourneyStep[];
}

/**
 * Build the file for a saved journey from explicit fields only (no ids, no timestamps, no project
 * address). The result is run through the same validation an import uses; if the journey cannot
 * be represented exactly, the export is refused with the reasons instead of dropping anything.
 */
export function buildJourneyFile(
  journey: ExportableJourney,
): ValidationResult<JourneyFile> {
  const steps = journey.steps.map((step) => {
    if (step.type === 'navigate') return { type: 'navigate', path: step.path };
    if (step.type === 'click') return { type: 'click', selector: step.selector };
    if (step.type === 'assert-text') {
      return {
        type: 'assert-text',
        selector: step.selector,
        expectedText: step.expectedText,
      };
    }
    // A step type this version does not know: keep it so validation names it and refuses the export.
    return { type: (step as { type: string }).type };
  });
  const document = {
    format: JOURNEY_FILE_FORMAT,
    formatVersion: JOURNEY_FILE_VERSION,
    journey: {
      name: journey.name,
      ...(journey.description === undefined ? {} : { description: journey.description }),
      viewport: journey.viewport,
      steps,
    },
  };
  const checked = validateJourneyFile(document);
  if (!checked.ok) return checked;
  return {
    ok: true,
    value: {
      format: JOURNEY_FILE_FORMAT,
      formatVersion: JOURNEY_FILE_VERSION,
      journey: checked.value,
    },
  };
}

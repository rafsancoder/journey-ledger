import type { JourneyInput, ProjectInput, StepInput } from './types.ts';
import { STEP_TYPES, VIEWPORTS } from './types.ts';

/**
 * Validation shared by the browser (instant feedback) and the server (the real gate).
 * Functions take `unknown` because the server receives arbitrary JSON, and return either the
 * cleaned value or a map of field path -> message (e.g. `steps.1.selector`).
 */

export type FieldErrors = Record<string, string>;
export type ValidationResult<T> =
  { ok: true; value: T } | { ok: false; errors: FieldErrors };

export const LIMITS = {
  name: 100,
  description: 500,
  baseUrl: 200,
  path: 500,
  selector: 300,
  expectedText: 500,
  id: 64,
  maxSteps: 50,
} as const;

/** Hostnames a project may target. `URL.hostname` keeps the brackets on IPv6 literals. */
const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

// eslint-disable-next-line no-control-regex -- matching control characters is the whole point
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/** True for loopback hosts only. Used here and by the server's Host/Origin checks. */
export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK_HOSTNAMES.has(hostname.toLowerCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface TextRule {
  label: string;
  max: number;
  required: boolean;
  allowNewlines?: boolean;
}

/**
 * Read an optional-or-required trimmed string. Returns `undefined` (and records an error
 * when required) for missing or blank values.
 */
function readText(
  source: Record<string, unknown>,
  key: string,
  path: string,
  rule: TextRule,
  errors: FieldErrors,
): string | undefined {
  const raw = source[key];
  if (raw === undefined || raw === null) {
    if (rule.required) errors[path] = `${rule.label} is required.`;
    return undefined;
  }
  if (typeof raw !== 'string') {
    errors[path] = `${rule.label} must be text.`;
    return undefined;
  }
  const value = raw.trim();
  if (value === '') {
    if (rule.required) errors[path] = `${rule.label} is required.`;
    return undefined;
  }
  if (value.length > rule.max) {
    errors[path] = `${rule.label} must be ${rule.max} characters or fewer.`;
    return undefined;
  }
  const badChars = rule.allowNewlines ? CONTROL_CHARS_EXCEPT_NEWLINE : CONTROL_CHARS;
  if (badChars.test(value)) {
    errors[path] = `${rule.label} contains characters that are not allowed.`;
    return undefined;
  }
  return value;
}

/**
 * Check a project base URL against the local-target policy: http or https, a loopback host
 * (localhost, 127.0.0.1, [::1]), no embedded credentials, no query string or fragment.
 * Returns a normalised string without a trailing slash.
 */
export function validateBaseUrl(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'Enter a full URL, for example http://localhost:3000.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'The URL must start with http:// or https://.' };
  }
  if (!isLoopbackHostname(url.hostname)) {
    return {
      ok: false,
      error:
        'Only local targets are allowed for now: localhost, 127.0.0.1 or [::1]. JourneyLedger will not test remote sites.',
    };
  }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, error: 'Do not put a username or password in the URL.' };
  }
  if (url.search !== '' || url.hash !== '') {
    return {
      ok: false,
      error: 'Leave out the query string and #fragment; use a plain base URL.',
    };
  }
  const path = url.pathname.replace(/\/+$/, '');
  return { ok: true, value: `${url.origin}${path}` };
}

const DOT_SEGMENTS: ReadonlySet<string> = new Set([
  '.',
  '..',
  '%2e',
  '%2e%2e',
  '.%2e',
  '%2e.',
]);

/**
 * A navigate path must stay inside the project's base URL: one leading slash, no scheme,
 * no `//host`, no backslashes and no `.`/`..` segments (which could climb out of a base path).
 */
export function validateNavigatePath(path: string): string | undefined {
  if (!path.startsWith('/'))
    return 'The path must start with "/", for example /checkout.';
  if (path.startsWith('//') || path.includes('\\')) {
    return 'The path must be relative to the base URL, not a different address.';
  }
  if (path.includes('://'))
    return 'Use a path only. Do not include http:// or a host name.';
  if (/\s/.test(path)) return 'The path must not contain spaces.';
  const pathOnly = path.split(/[?#]/, 1)[0] ?? '';
  if (pathOnly.split('/').some((segment) => DOT_SEGMENTS.has(segment.toLowerCase()))) {
    return 'The path must not contain "." or ".." segments.';
  }
  return undefined;
}

/**
 * Selectors are CSS selectors only. Playwright also accepts engine prefixes (`xpath=`,
 * `text=`, `role=`, `internal:...`) and `>>` chains; those are refused so a journey stays a
 * plain, reviewable description of one element.
 */
export function validateSelector(selector: string): string | undefined {
  if (
    /^[A-Za-z][\w:-]*\s*=/.test(selector) ||
    selector.startsWith('//') ||
    selector.startsWith('..')
  ) {
    return 'Use a CSS selector such as #submit or [data-test="save"]. Prefixes like text= or xpath= are not supported.';
  }
  if (selector.includes('>>')) {
    return 'Chained selectors with ">>" are not supported. Use a single CSS selector.';
  }
  return undefined;
}

export function validateProjectInput(raw: unknown): ValidationResult<ProjectInput> {
  if (!isRecord(raw)) return { ok: false, errors: { _form: 'Expected an object.' } };
  const errors: FieldErrors = {};

  const name = readText(
    raw,
    'name',
    'name',
    { label: 'Project name', max: LIMITS.name, required: true },
    errors,
  );
  const description = readText(
    raw,
    'description',
    'description',
    {
      label: 'Description',
      max: LIMITS.description,
      required: false,
      allowNewlines: true,
    },
    errors,
  );
  const baseUrlText = readText(
    raw,
    'baseUrl',
    'baseUrl',
    { label: 'Base URL', max: LIMITS.baseUrl, required: true },
    errors,
  );

  let baseUrl: string | undefined;
  if (baseUrlText !== undefined) {
    const result = validateBaseUrl(baseUrlText);
    if (result.ok) baseUrl = result.value;
    else errors.baseUrl = result.error;
  }

  if (Object.keys(errors).length > 0 || name === undefined || baseUrl === undefined) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: description === undefined ? { name, baseUrl } : { name, description, baseUrl },
  };
}

function validateStep(
  raw: unknown,
  index: number,
  errors: FieldErrors,
): StepInput | undefined {
  const at = (field: string) => `steps.${index}.${field}`;
  if (!isRecord(raw)) {
    errors[`steps.${index}`] = 'Each step must be an object.';
    return undefined;
  }
  const type = raw.type;
  if (typeof type !== 'string' || !(STEP_TYPES as readonly string[]).includes(type)) {
    errors[at('type')] = 'Choose Navigate, Click or Assert text.';
    return undefined;
  }

  let id: string | undefined;
  if (raw.id !== undefined) {
    if (
      typeof raw.id !== 'string' ||
      raw.id.length > LIMITS.id ||
      !ID_PATTERN.test(raw.id)
    ) {
      errors[at('id')] = 'Step id is not valid.';
      return undefined;
    }
    id = raw.id;
  }
  const withId = id === undefined ? {} : { id };

  const before = Object.keys(errors).length;
  if (type === 'navigate') {
    const path = readText(
      raw,
      'path',
      at('path'),
      { label: 'Path', max: LIMITS.path, required: true },
      errors,
    );
    if (path !== undefined) {
      const problem = validateNavigatePath(path);
      if (problem) errors[at('path')] = problem;
    }
    if (Object.keys(errors).length > before || path === undefined) return undefined;
    return { ...withId, type, path };
  }

  const selector = readText(
    raw,
    'selector',
    at('selector'),
    { label: 'Selector', max: LIMITS.selector, required: true },
    errors,
  );
  if (selector !== undefined) {
    const problem = validateSelector(selector);
    if (problem) errors[at('selector')] = problem;
  }
  if (type === 'click') {
    if (Object.keys(errors).length > before || selector === undefined) return undefined;
    return { ...withId, type, selector };
  }

  const expectedText = readText(
    raw,
    'expectedText',
    at('expectedText'),
    { label: 'Expected text', max: LIMITS.expectedText, required: true },
    errors,
  );
  if (
    Object.keys(errors).length > before ||
    selector === undefined ||
    expectedText === undefined
  ) {
    return undefined;
  }
  return { ...withId, type: 'assert-text', selector, expectedText };
}

export function validateJourneyInput(raw: unknown): ValidationResult<JourneyInput> {
  if (!isRecord(raw)) return { ok: false, errors: { _form: 'Expected an object.' } };
  const errors: FieldErrors = {};

  const projectId = raw.projectId;
  if (typeof projectId !== 'string' || projectId.trim() === '') {
    errors.projectId = 'Choose a project.';
  } else if (projectId.length > LIMITS.id || !ID_PATTERN.test(projectId)) {
    errors.projectId = 'Project id is not valid.';
  }

  const name = readText(
    raw,
    'name',
    'name',
    { label: 'Journey name', max: LIMITS.name, required: true },
    errors,
  );
  const description = readText(
    raw,
    'description',
    'description',
    {
      label: 'Description',
      max: LIMITS.description,
      required: false,
      allowNewlines: true,
    },
    errors,
  );

  const viewport = raw.viewport;
  if (
    typeof viewport !== 'string' ||
    !(VIEWPORTS as readonly string[]).includes(viewport)
  ) {
    errors.viewport = 'Choose desktop or mobile.';
  }

  const steps: StepInput[] = [];
  if (!Array.isArray(raw.steps)) {
    errors.steps = 'Steps must be a list.';
  } else if (raw.steps.length === 0) {
    errors.steps = 'Add at least one step before saving.';
  } else if (raw.steps.length > LIMITS.maxSteps) {
    errors.steps = `A journey can have at most ${LIMITS.maxSteps} steps.`;
  } else {
    const seen = new Set<string>();
    raw.steps.forEach((rawStep: unknown, index: number) => {
      const step = validateStep(rawStep, index, errors);
      if (!step) return;
      if (step.id !== undefined) {
        if (seen.has(step.id)) errors[`steps.${index}.id`] = 'Step ids must be unique.';
        seen.add(step.id);
      }
      steps.push(step);
    });
  }

  if (
    Object.keys(errors).length > 0 ||
    typeof projectId !== 'string' ||
    name === undefined ||
    typeof viewport !== 'string'
  ) {
    return { ok: false, errors };
  }
  const base = { projectId, name, viewport: viewport as JourneyInput['viewport'], steps };
  return { ok: true, value: description === undefined ? base : { ...base, description } };
}

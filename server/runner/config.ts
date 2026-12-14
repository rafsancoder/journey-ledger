import { ACCESSIBILITY_PROFILE } from '../../shared/accessibility.ts';
import { isLoopbackHostname } from '../../shared/validation.ts';

/**
 * Central runner configuration. Everything here is decided by the person running the service
 * (environment variables or code), never by a request.
 */

export interface RunnerLimits {
  /** Starting Chromium. */
  launchMs: number;
  /** One page load (the setup visit and each Navigate step). */
  navigationMs: number;
  /** One Click, or one Assert text waiting for its text. */
  actionMs: number;
  /** The whole run, including launch and setup. When it passes, the browser is closed. */
  runMs: number;
  /** Longest journey the runner will start. */
  maxSteps: number;
  /** One accessibility scan after the last step. Never extends `runMs`. */
  accessibilityMs: number;
}

export const DEFAULT_LIMITS: RunnerLimits = {
  launchMs: 15_000,
  navigationMs: 10_000,
  actionMs: 5_000,
  runMs: 60_000,
  maxSteps: 20,
  accessibilityMs: ACCESSIBILITY_PROFILE.timeBudgetMs,
};

/** The origin of the bundled demo website (see server/demo). */
export const DEFAULT_DEMO_PORT = 4180;
export const DEFAULT_APPROVED_ORIGINS: readonly string[] = [
  `http://127.0.0.1:${DEFAULT_DEMO_PORT}`,
];

/**
 * Parse a comma-separated list such as `http://127.0.0.1:4180,http://localhost:3000`.
 * Each entry must be a bare http(s) origin on a loopback host with an explicit port: no path,
 * query, fragment or credentials. Throws a readable Error for the first bad entry, so a typo
 * stops the service at startup instead of silently approving the wrong thing.
 */
export function parseApprovedOrigins(text: string): string[] {
  const origins: string[] = [];
  for (const raw of text.split(',').map((part) => part.trim())) {
    if (raw === '') continue;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new Error(`Approved origin "${raw}" is not a valid URL.`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`Approved origin "${raw}" must use http or https.`);
    }
    if (!isLoopbackHostname(url.hostname)) {
      throw new Error(`Approved origin "${raw}" must be localhost, 127.0.0.1 or [::1].`);
    }
    if (url.username !== '' || url.password !== '') {
      throw new Error(`Approved origin "${raw}" must not contain credentials.`);
    }
    if (url.port === '') {
      throw new Error(`Approved origin "${raw}" must include an explicit port.`);
    }
    if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
      throw new Error(
        `Approved origin "${raw}" must be an origin only (no path or query).`,
      );
    }
    if (!origins.includes(url.origin)) origins.push(url.origin);
  }
  return origins;
}

/** Read the limits from the environment, falling back to the defaults. */
export function limitsFromEnv(env: NodeJS.ProcessEnv = process.env): RunnerLimits {
  const read = (name: string, fallback: number): number => {
    const value = env[name];
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new Error(`${name} must be a positive whole number (got "${value}").`);
    }
    return parsed;
  };
  return {
    launchMs: read('JOURNEYLEDGER_LAUNCH_TIMEOUT_MS', DEFAULT_LIMITS.launchMs),
    navigationMs: read(
      'JOURNEYLEDGER_NAVIGATION_TIMEOUT_MS',
      DEFAULT_LIMITS.navigationMs,
    ),
    actionMs: read('JOURNEYLEDGER_ACTION_TIMEOUT_MS', DEFAULT_LIMITS.actionMs),
    runMs: read('JOURNEYLEDGER_RUN_TIMEOUT_MS', DEFAULT_LIMITS.runMs),
    maxSteps: read('JOURNEYLEDGER_MAX_STEPS', DEFAULT_LIMITS.maxSteps),
    accessibilityMs: read(
      'JOURNEYLEDGER_ACCESSIBILITY_TIMEOUT_MS',
      DEFAULT_LIMITS.accessibilityMs,
    ),
  };
}

export function approvedOriginsFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const text = env.JOURNEYLEDGER_APPROVED_ORIGINS;
  if (text === undefined || text.trim() === '') return [...DEFAULT_APPROVED_ORIGINS];
  return parseApprovedOrigins(text);
}

export type TargetCheck =
  { ok: true; origin: string; baseUrl: URL } | { ok: false; message: string };

/** Is this project base URL one of the approved origins? Uses the URL parser, not string checks. */
export function checkTarget(baseUrl: string, approved: readonly string[]): TargetCheck {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { ok: false, message: 'The project base URL is not a valid URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, message: 'Only http and https targets are supported.' };
  }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, message: 'The base URL must not contain credentials.' };
  }
  if (!approved.includes(url.origin)) {
    return {
      ok: false,
      message:
        `${url.origin} is not an approved target. Approved: ${approved.join(', ') || 'none'}. ` +
        'Approved targets are set by whoever starts the service (JOURNEYLEDGER_APPROVED_ORIGINS), not from this screen.',
    };
  }
  return { ok: true, origin: url.origin, baseUrl: url };
}

export type StepUrl = { ok: true; url: string } | { ok: false; message: string };

/**
 * Resolve a saved Navigate path against the base URL and prove the result is still on the
 * approved origin. Day 3 validation already rejects `//`, `\` and `..`; this is a second,
 * independent check on the parsed result.
 */
export function resolveStepUrl(base: URL, savedPath: string): StepUrl {
  let resolved: URL;
  try {
    resolved = new URL(savedPath, base);
  } catch {
    return {
      ok: false,
      message: `"${savedPath}" cannot be resolved against ${base.origin}.`,
    };
  }
  if (resolved.origin !== base.origin) {
    return {
      ok: false,
      message: `"${savedPath}" resolves to ${resolved.origin}, outside the approved origin ${base.origin}.`,
    };
  }
  if (resolved.username !== '' || resolved.password !== '') {
    return { ok: false, message: 'The resolved URL must not contain credentials.' };
  }
  return { ok: true, url: resolved.href };
}

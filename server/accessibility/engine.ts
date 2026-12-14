import { createRequire } from 'node:module';
import type { Page } from 'playwright';
import type {
  AccessibilityScan,
  ScanProfile,
  ScanResults,
} from '../../shared/accessibility.ts';
import { ACCESSIBILITY_PROFILE } from '../../shared/accessibility.ts';
import type { Viewport } from '../../shared/types.ts';
import { normaliseAxeResults } from './normalise.ts';

/**
 * The local accessibility engine: axe-core, loaded from node_modules (never from a CDN).
 *
 * Integration decision (see docs/DECISIONS.md D-023): axe-core is used directly instead of
 * through @axe-core/playwright. That wrapper opens an auxiliary blank page in the browser
 * context while it analyses, which the runner's popup guard would (correctly) treat as an
 * unexpected new window. Rather than loosen the guard, the engine's own script is evaluated in
 * the page that the journey already reached and `axe.run` is called there. Nothing else is
 * opened, so the popup guard and the approved-origin guard stay exactly as they were.
 */

interface AxeEngine {
  version: string;
  /** The engine's whole script as a string, ready to be evaluated in a page. */
  source: string;
  getRules: (tags?: string[]) => { ruleId: string }[];
}

let cached: AxeEngine | undefined;

export function loadAxe(): AxeEngine {
  if (cached) return cached;
  const require = createRequire(import.meta.url);
  const axe = require('axe-core') as Partial<AxeEngine>;
  if (
    typeof axe.version !== 'string' ||
    typeof axe.source !== 'string' ||
    typeof axe.getRules !== 'function'
  ) {
    throw new Error('The installed axe-core package could not be read.');
  }
  cached = axe as AxeEngine;
  return cached;
}

/**
 * The profile that will really be used: the documented tags that the installed engine knows
 * (each must select at least one rule). Tags it does not know are listed, never silently kept.
 */
export function effectiveProfile(engine: AxeEngine, timeBudgetMs: number): ScanProfile {
  const tags: string[] = [];
  const unsupportedTags: string[] = [];
  for (const tag of ACCESSIBILITY_PROFILE.tags) {
    (engine.getRules([tag]).length > 0 ? tags : unsupportedTags).push(tag);
  }
  return {
    id: ACCESSIBILITY_PROFILE.id,
    label: ACCESSIBILITY_PROFILE.label,
    tags,
    unsupportedTags,
    scope: ACCESSIBILITY_PROFILE.scope,
    iframes: ACCESSIBILITY_PROFILE.iframes,
    exclusions: [...ACCESSIBILITY_PROFILE.exclusions],
    timeBudgetMs,
  };
}

/**
 * The scan record a run is created with. Its configuration is fixed from here on: later steps
 * only fill in what happened.
 */
export function newScanRecord(args: {
  id: string;
  runId: string;
  viewport: { name: Viewport; width: number; height: number };
  timeBudgetMs: number;
}): AccessibilityScan {
  const engine = loadAxe();
  return {
    id: args.id,
    runId: args.runId,
    status: 'pending',
    engine: { name: 'axe-core', version: engine.version },
    profile: effectiveProfile(engine, args.timeBudgetMs),
    viewport: { ...args.viewport },
  };
}

/** The options handed to `axe.run`. Rules are never turned off and nothing is excluded. */
export function axeRunOptions(profile: ScanProfile) {
  return {
    runOnly: { type: 'tag' as const, values: [...profile.tags] },
    // Main document only: the engine is told not to look inside iframes.
    iframes: profile.iframes,
    elementRef: false,
    selectors: true,
    ancestry: false,
    xpath: false,
  };
}

/**
 * Inject the engine into the page that is already open and run it there.
 *
 * Integrity: `source` is the installed package's script. The page's own scripts run in the same
 * JavaScript world and could in principle interfere with a global called `axe`; this is a
 * documented limit, acceptable for pages the operator runs locally.
 *
 * Time: this call has no timeout of its own. The caller closes the PAGE when the budget ends,
 * which makes the pending evaluation reject and stops the browser's work.
 *
 * Returns the normalised results, or throws (the caller records an error, never an empty result).
 */
export async function scanPage(
  page: Page,
  profile: ScanProfile,
  source: string = loadAxe().source,
): Promise<ScanResults> {
  await page.evaluate(`${source}\n;undefined`);
  const raw: unknown = await page.evaluate(async (options) => {
    const axe = (globalThis as unknown as { axe?: { run: unknown } }).axe;
    if (!axe || typeof axe.run !== 'function') {
      throw new Error('The accessibility engine was not available in the page.');
    }
    return await (axe.run as (c: Document, o: unknown) => Promise<unknown>)(
      document,
      options,
    );
  }, axeRunOptions(profile));
  const results = normaliseAxeResults(raw);
  if (!results)
    throw new Error('The accessibility engine returned an unreadable result.');
  return results;
}

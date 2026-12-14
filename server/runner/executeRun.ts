import { randomUUID } from 'node:crypto';
import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium, errors } from 'playwright';
import type {
  CaptureKind,
  JourneyStep,
  RunError,
  ScreenshotRecord,
  StepResult,
  TestRun,
} from '../../shared/types.ts';
import { SCREENSHOT_PROFILE } from '../../shared/types.ts';
import { scanPage } from '../accessibility/engine.ts';
import type { ArtifactStore } from '../artifacts.ts';
import { readPngSize } from '../artifacts.ts';
import type { RunnerLimits } from './config.ts';
import { checkTarget, resolveStepUrl } from './config.ts';

/**
 * Executes ONE journey in a fresh Chromium and records what happened on the `run` object.
 *
 * Responsibilities, in order:
 *   1. launch Chromium (a failure here is a run-level error, not a step failure);
 *   2. create an isolated context with the journey's viewport, service workers blocked;
 *   3. guard every request: only the project's approved origin may be contacted;
 *   4. visit the base URL once as setup, then run the steps one by one;
 *   5. stop at the first failing step and mark the rest skipped;
 *   6. ALWAYS close the context and browser and clear the timer, whatever happened.
 *
 * The run-time limit works by closing the browser, which makes any in-flight Playwright call
 * reject straight away; it does not just stop waiting while the browser keeps running.
 *
 * What the request guard is, and is not: it aborts HTTP(S) requests that leave the approved
 * origin and treats popups and off-origin navigation as unsupported. It is a safety net for
 * pages YOU run locally, not a sandbox for hostile websites (it does not cover WebSockets,
 * for example, and it cannot protect against a browser vulnerability).
 */

export interface ExecuteDeps {
  limits: RunnerLimits;
  /** Approved origins; the run's project must be on one of them. */
  approvedOrigins: readonly string[];
  /** Best-effort progress hook, called after each state change. Errors are ignored. */
  onProgress?: (run: TestRun) => Promise<void>;
  /** Test seam: start the browser. Defaults to headless Chromium. */
  launchBrowser?: (launchTimeoutMs: number) => Promise<Browser>;
  /** Where screenshots are saved. Without it (and without `run.evidence`) nothing is captured. */
  artifacts?: ArtifactStore;
  /** Test seam: artifact id generator. */
  newArtifactId?: () => string;
  /** Test seam: replaces the engine script injected for an accessibility scan. */
  axeSource?: string;
}

/** A capture needs at least this much of the run's time budget left, or it is skipped. */
const MIN_CAPTURE_BUDGET_MS = 300;
/** Kept back from the budget so a capture can never be the reason the run times out. */
const CAPTURE_SAFETY_MS = 150;

/** Kept back from the run budget so a scan can never be the reason the run times out. */
const SCAN_CLEANUP_RESERVE_MS = 1500;
/** A scan needs at least this much budget, or it is skipped. */
const MIN_SCAN_BUDGET_MS = 1000;

/** A failure that belongs to the step being executed. */
class StepFailure extends Error {}
/** The run-level time limit fired. */
class RunTimedOut extends Error {}

const firstLine = (text: string): string => (text.split('\n')[0] ?? '').trim();
const truncate = (text: string, max = 200): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;
const seconds = (ms: number): string => `${ms / 1000} s`;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function newStepResults(steps: readonly JourneyStep[]): StepResult[] {
  return steps.map((step, index) => ({
    stepId: step.id,
    position: index + 1,
    step: { ...step },
    status: 'pending' as const,
  }));
}

export async function executeRun(run: TestRun, deps: ExecuteDeps): Promise<void> {
  const { limits } = deps;
  const startedAtMs = Date.parse(run.startedAt);
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let finished = false; // once true, nothing may touch the run any more
  let timedOut = false;
  let fatal: string | null = null; // popup or off-origin navigation: unsupported
  const blocked = new Set<string>();

  const progress = async () => {
    if (finished) return;
    try {
      await deps.onProgress?.(run);
    } catch (error) {
      console.error('Could not save run progress:', error);
    }
  };

  const timer = setTimeout(() => {
    timedOut = true;
    // Closing the browser makes every pending Playwright call reject immediately.
    void browser?.close().catch(() => undefined);
  }, limits.runMs);

  let runError: RunError | undefined;
  let currentIndex = -1;

  /**
   * Screenshot of the page exactly as it is now, in the existing context. It never reopens the
   * page, repeats an action or waits for anything, so a failure image shows the real failure.
   * It never throws: a capture problem is recorded next to the step, and the step's own result
   * (and any assertion or navigation error) is left exactly as it was.
   *
   * The screenshot has its own Playwright timeout (not a Promise.race that would leave the
   * browser working), limited by what is left of the run's time budget. If the budget is
   * nearly gone, the page is closed, or the run has ended, the capture is skipped and the
   * reason is recorded, so required shutdown is never delayed.
   */
  const capture = async (page: Page, result: StepResult, kind: CaptureKind) => {
    const evidence = run.evidence;
    if (!evidence || !deps.artifacts) return;
    const id = deps.newArtifactId ? deps.newArtifactId() : randomUUID();
    const base = {
      id,
      runId: run.id,
      stepId: result.stepId,
      position: result.position,
      kind,
      capturedAt: new Date().toISOString(),
    };
    const record = (
      extra: Partial<ScreenshotRecord> & Pick<ScreenshotRecord, 'status'>,
    ) => {
      evidence.screenshots.push({ ...base, ...extra });
    };

    const remaining = limits.runMs - (Date.now() - startedAtMs);
    if (finished || timedOut) {
      return record({
        status: 'skipped',
        reason: 'The run time limit was reached, so no screenshot was taken.',
      });
    }
    if (remaining < MIN_CAPTURE_BUDGET_MS) {
      return record({
        status: 'skipped',
        reason: 'Too little of the run time limit was left to take a screenshot.',
      });
    }
    if (page.isClosed() || !browser?.isConnected()) {
      return record({
        status: 'skipped',
        reason: 'The page or browser was already closed, so no screenshot was taken.',
      });
    }

    const timeout = Math.max(
      1,
      Math.min(SCREENSHOT_PROFILE.timeoutMs, remaining - CAPTURE_SAFETY_MS),
    );
    const started = Date.now();
    try {
      const pageUrl = page.url();
      const png = await page.screenshot({
        type: 'png',
        fullPage: false,
        scale: SCREENSHOT_PROFILE.scale,
        caret: SCREENSHOT_PROFILE.caret,
        animations: SCREENSHOT_PROFILE.animations,
        timeout,
      });
      const size = readPngSize(png);
      // The record is added only after the file is safely on disk.
      await deps.artifacts.write(run.id, id, png);
      record({
        status: 'captured',
        durationMs: Date.now() - started,
        width: size.width,
        height: size.height,
        byteSize: png.length,
        pageUrl,
      });
    } catch (error) {
      record({
        status: 'failed',
        durationMs: Date.now() - started,
        reason: timedOut
          ? 'The run time limit was reached while taking the screenshot.'
          : `Screenshot failed: ${
              error instanceof errors.TimeoutError
                ? `it did not finish within ${seconds(timeout)}`
                : errorText(error)
            }`,
      });
    }
  };

  /**
   * One accessibility scan of the live page, after the last step and its screenshot attempt and
   * before the context is closed. It only runs for a run that was started with scanning on, and
   * only when every step succeeded.
   *
   * It never throws and never touches `run.status` or a step result: whatever happens here is
   * recorded on `run.accessibility` alone. The time budget is the configured one, cut down to
   * what is left of the run's own limit (minus a cleanup reserve), so it can never extend the
   * run. When the budget ends the PAGE is closed, which rejects the pending evaluation and stops
   * the browser's work; the orchestrator then closes the context and browser as usual.
   */
  const scanFinalState = async (page: Page) => {
    const scan = run.accessibility;
    if (!scan || scan.status !== 'pending') return;
    const last = run.steps[run.steps.length - 1];
    if (!last) {
      scan.status = 'skipped';
      scan.reason = 'The journey has no steps, so there is no final page state to scan.';
      return;
    }
    scan.checkpoint = {
      kind: 'final-step',
      stepId: last.stepId,
      position: last.position,
    };
    const shot = run.evidence?.screenshots.find(
      (s) =>
        s.stepId === last.stepId && s.kind === 'after-step' && s.status === 'captured',
    );
    if (shot) scan.nearbyScreenshotId = shot.id;

    const remaining = limits.runMs - (Date.now() - startedAtMs);
    const budget = Math.min(limits.accessibilityMs, remaining - SCAN_CLEANUP_RESERVE_MS);
    if (finished || timedOut || page.isClosed() || !browser?.isConnected()) {
      scan.status = 'skipped';
      scan.reason = 'The run time limit was reached, so the scan was not started.';
      return;
    }
    if (budget < MIN_SCAN_BUDGET_MS) {
      scan.status = 'skipped';
      scan.reason =
        'Too little time was available to scan the page and still clean up. The scan budget is cut to what is left of the run time limit.';
      return;
    }

    scan.status = 'running';
    scan.budgetMs = budget;
    scan.startedAt = new Date().toISOString();
    scan.pageUrl = page.url();
    await progress(); // a restart now finds the scan `running` and records it as interrupted

    let scanTimedOut = false;
    const scanTimer = setTimeout(() => {
      scanTimedOut = true;
      void page.close({ runBeforeUnload: false }).catch(() => undefined);
    }, budget);
    const started = Date.now();
    try {
      scan.results = await scanPage(page, scan.profile, deps.axeSource);
      scan.status = 'completed';
    } catch (error) {
      delete scan.results;
      if (scanTimedOut) {
        scan.status = 'timeout';
        scan.reason = `The scan did not finish within ${seconds(budget)}, so the page was closed to stop it. This is not a result: nothing is known about the page's accessibility.`;
      } else if (timedOut) {
        scan.status = 'timeout';
        scan.reason =
          'The run time limit was reached during the scan. This is not a result: nothing is known about the page’s accessibility.';
        run.notes.push('The run time limit was reached during the accessibility scan.');
      } else {
        scan.status = 'error';
        scan.reason = `The scanner failed: ${errorText(error)}. This is not a result: nothing is known about the page's accessibility.`;
      }
    } finally {
      clearTimeout(scanTimer);
      scan.completedAt = new Date().toISOString();
      scan.durationMs = Date.now() - started;
    }
  };

  try {
    const target = checkTarget(run.project.baseUrl, deps.approvedOrigins);
    if (!target.ok) throw new SetupFailure(target.message);

    // 1. Launch.
    try {
      const launch =
        deps.launchBrowser ??
        ((timeout: number) => chromium.launch({ headless: true, timeout }));
      browser = await launch(limits.launchMs);
    } catch (error) {
      throw new LaunchFailure(describeLaunchError(error));
    }
    if (timedOut) throw new RunTimedOut();
    if (run.evidence) run.evidence.environment.browserVersion = browser.version();

    // 2. Fresh isolated context: no cookies or storage shared with any other run.
    context = await browser.newContext({
      viewport: run.viewportSize,
      serviceWorkers: 'block',
      acceptDownloads: false,
    });
    const page = await context.newPage();
    page.on('dialog', (dialog) => void dialog.dismiss().catch(() => undefined));

    // 3. Guards.
    // Why not simply `route.continue()`? Chromium follows redirects internally and does NOT
    // route the redirect target, so an approved page could bounce the browser to another
    // port unnoticed (tested: the other server was contacted). Instead every request is made
    // from Node with redirects switched off, each hop's Location is checked against the
    // approved origin, and only then is the response handed to the browser.
    const context2 = context;
    await context.route('**/*', async (route) => {
      const request = route.request();
      const block = (url: string, why: string) => {
        if (!finished) {
          blocked.add(describeBlocked(url));
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
            fatal ??= `${why} ${describeBlocked(url)}, which is not an approved target.`;
          }
        }
        return route.abort('blockedbyclient').catch(() => undefined);
      };

      if (!isAllowedUrl(request.url(), target.origin)) {
        return block(request.url(), 'The page tried to navigate to');
      }
      if (!request.url().startsWith('http'))
        return route.continue().catch(() => undefined);

      try {
        const response = await route.fetch({
          maxRedirects: 0,
          timeout: limits.navigationMs,
        });
        let hop = response;
        let at = request.url();
        for (let hops = 0; isRedirect(hop); hops += 1) {
          const next = new URL(hop.headers()['location'] ?? '', at);
          if (!isAllowedUrl(next.href, target.origin)) {
            return block(next.href, 'The page was redirected to');
          }
          if (request.method() !== 'GET' || hops >= 10) {
            return block(next.href, 'Redirect not supported:');
          }
          at = next.href;
          // Look ahead one hop at a time; the browser performs the real redirect itself.
          hop = await context2.request.get(at, {
            maxRedirects: 0,
            timeout: limits.navigationMs,
          });
        }
        return await route.fulfill({ response });
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        const reason = /ECONNREFUSED/.test(text)
          ? 'connectionrefused'
          : /ECONNRESET/.test(text)
            ? 'connectionreset'
            : 'failed';
        return route.abort(reason).catch(() => undefined);
      }
    });
    context.on('page', (popup: Page) => {
      if (popup === page || finished) return;
      fatal ??= 'The page tried to open a new window or tab, which is not supported.';
      void popup.close().catch(() => undefined);
    });

    // 4a. Setup: open the approved base URL. A failure here belongs to the run, not step 1.
    try {
      await visit(page, target.baseUrl.href, limits, () => fatal);
    } catch (error) {
      if (timedOut) throw new RunTimedOut();
      throw new SetupFailure(
        `Could not open the project's base URL ${target.baseUrl.origin}: ${errorText(error)}`,
      );
    }

    // Record what the page actually reports (not what we hoped to configure). Fixed code, no
    // user input; a problem here is ignored because it only affects optional metadata.
    if (run.evidence) {
      try {
        const effective = await page.evaluate(() => ({
          locale: navigator.language,
          timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
          colorScheme: matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light',
          deviceScaleFactor: window.devicePixelRatio,
        }));
        const env = run.evidence.environment;
        env.locale = effective.locale;
        env.timezoneId = effective.timezoneId;
        env.colorScheme = effective.colorScheme;
        env.deviceScaleFactor = effective.deviceScaleFactor;
      } catch {
        run.notes.push('Could not read the browser locale, time zone or colour scheme.');
      }
    }

    // 4b. Steps.
    for (let index = 0; index < run.steps.length; index += 1) {
      currentIndex = index;
      const result = run.steps[index] as StepResult;
      result.status = 'running';
      await progress();
      const stepStart = Date.now();
      try {
        result.message = await executeStep(
          page,
          result.step,
          target.baseUrl,
          limits,
          () => fatal,
        );
        result.status = 'passed';
        result.durationMs = Date.now() - stepStart;
        // Evidence is separate from the result: a capture problem cannot change `passed`.
        await capture(page, result, 'after-step');
      } catch (error) {
        result.durationMs = Date.now() - stepStart;
        if (timedOut) throw new RunTimedOut();
        result.status = 'failed';
        result.message =
          error instanceof StepFailure
            ? error.message
            : `Unexpected problem: ${errorText(error)}`;
        if (!(error instanceof StepFailure) && browser && !browser.isConnected()) {
          throw new InternalFailure('The browser closed unexpectedly during the run.');
        }
        // One best-effort picture of the page as it is right now, before cleanup. Never
        // reopens the page or repeats the failed action.
        await capture(page, result, 'failure');
        break; // stop; remaining steps are marked skipped below
      }
      await progress();
    }

    // 4c. Accessibility checkpoint: every step succeeded and the last screenshot attempt is
    // done. A failed or interrupted journey never reaches here and is recorded as skipped below.
    if (run.accessibility && !run.steps.some((s) => s.status !== 'passed') && !fatal) {
      await scanFinalState(page);
    }
  } catch (error) {
    if (timedOut || error instanceof RunTimedOut) {
      runError = {
        code: 'run_timeout',
        message: `The run exceeded its time limit of ${seconds(limits.runMs)}, so the browser was closed.`,
      };
      const current = run.steps[currentIndex];
      if (current && current.status === 'running') {
        current.status = 'failed';
        current.message = `Still running when the run time limit of ${seconds(limits.runMs)} was reached.`;
      }
    } else if (error instanceof LaunchFailure) {
      runError = { code: 'browser_launch_failed', message: error.message };
    } else if (error instanceof SetupFailure) {
      runError = { code: 'setup_failed', message: error.message };
    } else {
      runError = {
        code: 'internal_error',
        message:
          error instanceof InternalFailure
            ? error.message
            : `Unexpected internal problem: ${truncate(errorText(error))}`,
      };
      const current = run.steps[currentIndex];
      if (current && current.status === 'running') {
        current.status = 'failed';
        current.message = 'The run stopped unexpectedly while this step was running.';
      }
    }
  } finally {
    // 6. Cleanup always happens, and a cleanup problem is reported, not swallowed.
    clearTimeout(timer);
    const notes: string[] = [];
    if (context) {
      try {
        await withCap(context.close(), 10_000, 'closing the browser context');
      } catch (error) {
        notes.push(`Cleanup: ${errorText(error)}`);
      }
    }
    if (browser) {
      try {
        await withCap(browser.close(), 10_000, 'closing the browser');
      } catch (error) {
        notes.push(`Cleanup: ${errorText(error)}`);
      }
    }
    finished = true; // late callbacks (routes, popups, dialogs) are ignored from here on
    for (const origin of [...blocked].slice(0, 10)) {
      run.notes.push(`Blocked a request to ${origin} (not the approved origin).`);
    }
    run.notes.push(...notes);

    // Final state of the run object.
    const failedStep = run.steps.find((s) => s.status === 'failed');
    const skipReason = runError
      ? 'Skipped because the run could not be completed.'
      : failedStep
        ? `Skipped because step ${failedStep.position} failed.`
        : 'Not executed.';
    for (const step of run.steps) {
      if (step.status === 'pending' || step.status === 'running') {
        step.status = 'skipped';
        step.message = skipReason;
      }
    }
    // A scan that never started is recorded as skipped, with the reason: never as "no problems".
    const scan = run.accessibility;
    if (scan && (scan.status === 'pending' || scan.status === 'running')) {
      if (scan.status === 'running') {
        scan.status = 'error';
        scan.reason = 'The scan did not finish.';
      } else {
        scan.status = 'skipped';
        scan.reason = runError
          ? `The run could not be completed (${runError.message}), so the final page state was not reached.`
          : failedStep
            ? `Step ${failedStep.position} failed, so the final page state of the journey was not reached.`
            : fatal
              ? 'The page tried to leave the approved origin, so it was not scanned.'
              : 'The journey did not reach its final step, so no scan was made.';
      }
    }
    if (runError) {
      run.status = 'error';
      run.error = runError;
    } else {
      run.status = failedStep ? 'failed' : 'passed';
    }
    const finishedMs = Date.now();
    run.finishedAt = new Date(finishedMs).toISOString();
    run.durationMs = Math.max(0, finishedMs - startedAtMs);
  }
}

class SetupFailure extends Error {}
class LaunchFailure extends Error {}
class InternalFailure extends Error {}

function isRedirect(response: {
  status: () => number;
  headers: () => Record<string, string>;
}) {
  const status = response.status();
  return status >= 300 && status < 400 && response.headers()['location'] !== undefined;
}

function isAllowedUrl(url: string, approvedOrigin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === 'data:' || parsed.protocol === 'blob:') return true;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return parsed.origin === approvedOrigin;
}

function describeBlocked(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.origin === 'null' ? `${parsed.protocol}…` : parsed.origin;
  } catch {
    return 'an invalid address';
  }
}

function errorText(error: unknown): string {
  return truncate(firstLine(error instanceof Error ? error.message : String(error)), 300);
}

function describeLaunchError(error: unknown): string {
  const text = errorText(error);
  if (/Executable doesn't exist|browserType\.launch/i.test(text)) {
    return `Chromium could not be started. Install it with "npx playwright install chromium". (${text})`;
  }
  return `Chromium could not be started: ${text}`;
}

async function withCap(work: Promise<unknown>, ms: number, what: string): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      work,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out ${what}.`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Load a URL and check the outcome. Used by the setup visit and by Navigate steps. */
async function visit(
  page: Page,
  url: string,
  limits: RunnerLimits,
  getFatal: () => string | null,
): Promise<string> {
  let status: number | null;
  try {
    const response = await page.goto(url, {
      timeout: limits.navigationMs,
      waitUntil: 'load',
    });
    status = response ? response.status() : null;
  } catch (error) {
    const fatal = getFatal();
    if (fatal) throw new StepFailure(fatal);
    if (error instanceof errors.TimeoutError) {
      throw new StepFailure(
        `The page did not finish loading within ${seconds(limits.navigationMs)}.`,
      );
    }
    const text = errorText(error);
    if (/ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_EMPTY_RESPONSE/.test(text)) {
      throw new StepFailure(
        `Could not connect to ${new URL(url).origin}. Is the app running? (${text})`,
      );
    }
    throw new StepFailure(`Navigation failed: ${text}`);
  }
  const fatal = getFatal();
  if (fatal) throw new StepFailure(fatal);
  if (status !== null && status >= 400) {
    throw new StepFailure(`The server answered HTTP ${status} for ${url}.`);
  }
  return status === null ? `Loaded ${url}.` : `Loaded ${url} (HTTP ${status}).`;
}

/** Run one step. Returns a short note for the record, or throws StepFailure. */
async function executeStep(
  page: Page,
  step: JourneyStep,
  baseUrl: URL,
  limits: RunnerLimits,
  getFatal: () => string | null,
): Promise<string> {
  switch (step.type) {
    case 'navigate': {
      const resolved = resolveStepUrl(baseUrl, step.path);
      if (!resolved.ok) throw new StepFailure(resolved.message);
      return visit(page, resolved.url, limits, getFatal);
    }
    case 'click': {
      try {
        // No `force`: Playwright waits for the element to be visible, stable, enabled and
        // not covered, and a real obstruction is reported rather than bypassed.
        await page.locator(step.selector).click({ timeout: limits.actionMs });
      } catch (error) {
        throw new StepFailure(
          describeLocatorError(error, step.selector, limits.actionMs),
        );
      }
      const fatal = getFatal();
      if (fatal) throw new StepFailure(fatal);
      return `Clicked ${step.selector}.`;
    }
    case 'assert-text':
      return assertText(
        page,
        step.selector,
        step.expectedText,
        limits.actionMs,
        getFatal,
      );
  }
}

/**
 * Assertion contract (unchanged since Day 3, see D-012): the element's text must CONTAIN
 * `expectedText`, compared literally and case-sensitively. No regular expression, no
 * whitespace normalisation: the raw `textContent` is compared as it is.
 *
 * It re-reads the element until the text appears or the time runs out, so a message that
 * changes shortly after a click is waited for instead of failing on the first read.
 */
async function assertText(
  page: Page,
  selector: string,
  expected: string,
  timeoutMs: number,
  getFatal: () => string | null,
): Promise<string> {
  const locator = page.locator(selector);
  const deadline = Date.now() + timeoutMs;
  let lastText: string | null = null;

  for (;;) {
    const fatal = getFatal();
    if (fatal) throw new StepFailure(fatal);
    const slice = Math.max(1, Math.min(deadline - Date.now(), 250));
    try {
      lastText = (await locator.textContent({ timeout: slice })) ?? '';
      if (lastText.includes(expected)) return `Found the expected text in ${selector}.`;
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) {
        throw new StepFailure(describeLocatorError(error, selector, timeoutMs));
      }
      // Element not there yet: keep waiting until the deadline.
    }
    if (Date.now() >= deadline) break;
    await sleep(100);
  }

  if (lastText === null) {
    throw new StepFailure(
      `No element matching ${selector} appeared within ${seconds(timeoutMs)}.`,
    );
  }
  throw new StepFailure(
    `Expected ${selector} to contain "${expected}" within ${seconds(timeoutMs)}, but its text was "${truncate(lastText)}".`,
  );
}

function describeLocatorError(
  error: unknown,
  selector: string,
  timeoutMs: number,
): string {
  const text = errorText(error);
  if (/strict mode violation/i.test(text)) {
    return `The selector ${selector} matches more than one element. Use a more specific selector.`;
  }
  if (error instanceof errors.TimeoutError) {
    return `Could not click ${selector} within ${seconds(timeoutMs)}: the element was missing, hidden, disabled or covered by another element.`;
  }
  return `Problem with selector ${selector}: ${text}`;
}

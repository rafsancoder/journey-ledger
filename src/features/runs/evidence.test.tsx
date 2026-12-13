import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  CaptureStatus,
  ScreenshotRecord,
  StepResult,
  TestRun,
} from '../../../shared/types.ts';
import { SCREENSHOT_PROFILE } from '../../../shared/types.ts';
import { JsonStore } from '../../../server/store.ts';
import { App } from '../../App';
import { startTestApi, type TestApi } from '../../test/apiHarness';
import { goTo, settle } from '../../test/helpers';

/**
 * The screenshot viewer. Runs are written straight into the data file (no browser needed), so
 * every evidence state, including the awkward ones, can be shown deterministically.
 */

let api: TestApi;
beforeEach(async () => {
  api = await startTestApi();
});
afterEach(async () => {
  await settle();
  cleanup();
  await api.dispose();
});

async function makeRun(
  build: (run: TestRun) => void,
  options: { withEvidence?: boolean; status?: TestRun['status'] } = {},
) {
  const store = new JsonStore({ filePath: api.filePath });
  const project = await store.createProject({
    name: 'Demo site',
    baseUrl: 'http://127.0.0.1:4180',
  });
  const journey = await store.createJourney({
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps: [
      { type: 'navigate', path: '/' },
      { type: 'click', selector: '#go' },
      { type: 'assert-text', selector: '#status', expectedText: 'Done' },
    ],
  });
  const steps: StepResult[] = journey.steps.map((step, index) => ({
    stepId: step.id,
    position: index + 1,
    step,
    status: 'passed',
    durationMs: 120,
    message: 'ok',
  }));
  const run: TestRun = {
    id: 'run-evidence',
    projectId: project.id,
    journeyId: journey.id,
    project,
    journey,
    viewport: 'desktop',
    viewportSize: { width: 1280, height: 800 },
    status: options.status ?? 'passed',
    startedAt: '2026-12-14T10:00:00.000Z',
    finishedAt: '2026-12-14T10:00:03.000Z',
    durationMs: 3000,
    steps,
    notes: [],
    ...(options.withEvidence === false
      ? {}
      : {
          evidence: {
            environment: {
              viewport: { name: 'desktop', width: 1280, height: 800 },
              deviceScaleFactor: 1,
              settings: { ...SCREENSHOT_PROFILE },
              browserName: 'chromium',
              browserVersion: '147.0.1',
              playwrightVersion: '1.66.0',
              os: 'Windows_NT 10.0 (x64)',
              locale: 'en-US',
              timezoneId: 'UTC',
              colorScheme: 'light',
              targetRevision: 'unknown',
            },
            screenshots: [],
          },
        }),
  };
  build(run);
  await store.createRun(run);
  return run;
}

const shot = (
  run: TestRun,
  position: number,
  status: CaptureStatus,
  extra: Partial<ScreenshotRecord> = {},
): ScreenshotRecord => ({
  id: `shot-${position}${extra.kind === 'failure' ? '-f' : ''}`,
  runId: run.id,
  stepId: run.steps[position - 1]!.stepId,
  position,
  kind: 'after-step',
  status,
  capturedAt: '2026-12-14T10:00:01.000Z',
  ...(status === 'captured'
    ? { width: 1280, height: 800, byteSize: 5000, pageUrl: 'http://127.0.0.1:4180/' }
    : {}),
  ...extra,
});

const headerOf = () =>
  screen.getByRole('heading', { name: 'Start task' }).closest('section')!;

function open(runId: string) {
  goTo(`#/runs/${runId}`);
  return render(<App />);
}

describe('screenshot viewer', () => {
  it('shows each screenshot beside its step, with open and download links', async () => {
    const run = await makeRun((r) => {
      r.evidence!.screenshots = [1, 2, 3].map((n) => shot(r, n, 'captured'));
    });
    open(run.id);

    expect(
      await screen.findByText('Screenshots complete: 3 of 3 executed steps.'),
    ).toBeTruthy();
    const steps = within(
      screen.getByRole('heading', { name: 'Steps, in order' }).closest('section')!,
    );
    const images = steps.getAllByRole('img');
    expect(images).toHaveLength(3);
    expect(images[0]?.getAttribute('alt')).toBe(
      'Screenshot after step 1, navigate step, desktop viewport',
    );
    expect(images[0]?.getAttribute('src')).toBe('/api/artifacts/shot-1');
    // The real size is declared so the layout does not jump and the ratio is kept.
    expect(images[0]?.getAttribute('width')).toBe('1280');
    expect(images[0]?.getAttribute('height')).toBe('800');

    const open1 = steps.getAllByRole('link', {
      name: /Open original, screenshot after step 1/,
    });
    expect(open1[0]?.getAttribute('href')).toBe('/api/artifacts/shot-1');
    expect(open1[0]?.getAttribute('target')).toBe('_blank');
    expect(open1[0]?.getAttribute('rel')).toContain('noopener');
    const download = steps.getByRole('link', {
      name: /Download PNG, screenshot after step 2/,
    });
    expect(download.getAttribute('href')).toBe('/api/artifacts/shot-2?download=1');
    expect(download.hasAttribute('download')).toBe(true);
    expect(steps.getAllByText(/Desktop viewport · 1280×800 px/)).toHaveLength(3);
  });

  it('never implies a visual comparison passed', async () => {
    const run = await makeRun((r) => {
      r.evidence!.screenshots = [shot(r, 1, 'captured')];
    });
    open(run.id);
    await screen.findByText('Screenshot evidence');
    // Without an approved baseline the run says so: unreviewed is never a visual pass.
    expect(
      screen.getByText(/compared with a baseline only after you approve one/),
    ).toBeTruthy();
    expect((await screen.findAllByText('Unreviewed')).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(
      /matches baseline|visual(ly)? (check )?passed/i,
    );
  });

  it('lists the capture settings and environment, with the tested revision as unknown', async () => {
    const run = await makeRun((r) => {
      r.evidence!.screenshots = [shot(r, 1, 'captured')];
    });
    open(run.id);
    const summary = await screen.findByText('Capture settings and environment');
    const details = summary.closest('details')!;
    const text = details.textContent ?? '';
    expect(text).toContain('PNG, viewport only (not the full page)');
    expect(text).toContain('css (one image pixel per CSS pixel)');
    expect(text).toContain('allow (left running)');
    expect(text).toContain('chromium 147.0.1');
    expect(text).toContain('1.66.0');
    expect(text).toContain('Windows_NT 10.0 (x64)');
    expect(text).toContain('UTC');
    expect(
      within(details).getByText('Tested application revision').nextSibling?.textContent,
    ).toBe('Unknown');
    expect(text).toContain('not guaranteed to be identical');
    // Optional metadata that was not recorded says so instead of inventing a value.
    expect(
      within(details).getByText('JourneyLedger revision').nextSibling?.textContent,
    ).toBe('Not recorded');
  });

  it('reports "Passed · screenshots incomplete" and the reason, keeping the result passed', async () => {
    const run = await makeRun((r) => {
      r.evidence!.screenshots = [
        shot(r, 1, 'captured'),
        shot(r, 2, 'failed', {
          reason: 'Screenshot failed: ENOSPC: no space left on device',
        }),
        shot(r, 3, 'skipped', {
          reason: 'Too little of the run time limit was left to take a screenshot.',
        }),
      ];
    });
    open(run.id);
    expect(await screen.findByText('Screenshots incomplete (1 of 3)')).toBeTruthy();
    expect(within(headerOf()).getByText('Passed')).toBeTruthy();
    expect(
      screen.getByText('Screenshots incomplete: 1 of 3 executed steps.'),
    ).toBeTruthy();
    expect(screen.getByText('Screenshot failed')).toBeTruthy();
    expect(screen.getByText(/ENOSPC/)).toBeTruthy();
    expect(screen.getByText('Screenshot skipped')).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(1);

    goTo('#/runs');
    expect(await screen.findByText('Screenshots incomplete (1 of 3)')).toBeTruthy();
  });

  it('marks a failure screenshot clearly and shows none for the skipped step', async () => {
    const run = await makeRun((r) => {
      r.status = 'failed';
      r.steps[2]!.status = 'failed';
      r.steps[2]!.message =
        'Expected #status to contain "Done", but its text was "Working".';
      r.steps.push({
        stepId: 'later',
        position: 4,
        step: { id: 'later', type: 'click', selector: '#go' },
        status: 'skipped',
        message: 'Skipped because step 3 failed.',
      });
      r.evidence!.screenshots = [
        shot(r, 1, 'captured'),
        shot(r, 2, 'captured'),
        shot(r, 3, 'captured', { kind: 'failure' }),
      ];
    });
    open(run.id);
    expect(
      await screen.findByText('Failure screenshot', { selector: 'span' }),
    ).toBeTruthy();
    const alt = screen
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt'))
      .join('|');
    expect(alt).toContain('Failure screenshot 3');
    expect(alt).not.toContain('step 4');
    expect(screen.getByText('Skipped because step 3 failed.')).toBeTruthy();
    expect(screen.getByText('Screenshots complete: 3 of 3 executed steps.')).toBeTruthy();
  });

  it('explains that an older run has no screenshots, without treating it as broken', async () => {
    const run = await makeRun(() => undefined, { withEvidence: false });
    open(run.id);
    expect(
      await screen.findByText('Screenshots were not captured for this run.'),
    ).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByText('Capture settings and environment')).toBeNull();
    expect(within(headerOf()).getByText('Passed')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a clear message when the image file is missing', async () => {
    const run = await makeRun((r) => {
      r.evidence!.screenshots = [shot(r, 1, 'captured')];
    });
    open(run.id);
    const image = (await screen.findAllByRole('img'))[0]!;
    fireEvent.error(image);
    expect(await screen.findByText('The image file is missing')).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    // Nothing to open or download any more (the buttons are hidden from everyone).
    expect(screen.queryByRole('link', { name: /Open original/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Download PNG/ })).toBeNull();
  });

  it('says screenshots will appear while a run is still going', async () => {
    const run = await makeRun((r) => {
      r.status = 'running';
      delete r.finishedAt;
      delete r.durationMs;
      r.steps[1]!.status = 'running';
      r.steps[2]!.status = 'pending';
      r.evidence!.screenshots = [shot(r, 1, 'captured')];
    });
    open(run.id);
    expect(
      await screen.findByText(
        'Screenshots appear here as each step finishes (1 so far).',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Screenshots incomplete/)).toBeNull();
  });
});

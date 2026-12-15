import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCESSIBILITY_PROFILE } from '../../../shared/accessibility.ts';
import type { TestRun } from '../../../shared/types.ts';
import { SCREENSHOT_PROFILE, VIEWPORT_SIZES } from '../../../shared/types.ts';
import { ArtifactStore } from '../../../server/artifacts.ts';
import { JsonStore } from '../../../server/store.ts';
import { App } from '../../App';
import { startTestApi, type TestApi } from '../../test/apiHarness';
import { goTo, settle } from '../../test/helpers';

/**
 * The Reports screens against the real local API. Runs here are SYNTHETIC (written straight into
 * a temporary data file, with a tiny generated PNG as their screenshot) so that every state can be
 * reached without a browser. The full real-browser path is tested in server/reports.
 */

let api: TestApi;
let store: JsonStore;
let counter = 0;

beforeEach(async () => {
  api = await startTestApi();
  store = new JsonStore({ filePath: api.filePath });
  window.location.hash = '';
});
afterEach(async () => {
  await settle();
  cleanup();
  await api.dispose();
});

async function makeRun(
  options: { withImage?: boolean; status?: TestRun['status']; badScan?: boolean } = {},
): Promise<TestRun> {
  const project = await store.createProject({
    name: 'Demo site',
    baseUrl: 'http://127.0.0.1:4180',
  });
  const journey = await store.createJourney({
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/' }],
  });
  const id = `run-${(counter += 1)}`;
  const step = journey.steps[0]!;
  const shotId = `shot-${counter}`;
  const status = options.status ?? 'passed';
  const run: TestRun = {
    id,
    projectId: project.id,
    journeyId: journey.id,
    project,
    journey,
    viewport: 'desktop',
    viewportSize: { ...VIEWPORT_SIZES.desktop },
    status,
    startedAt: new Date(Date.now() + counter * 1000).toISOString(),
    ...(status === 'running'
      ? {}
      : { finishedAt: new Date().toISOString(), durationMs: 1000 }),
    steps: [{ stepId: step.id, position: 1, step, status: 'passed' }],
    notes: [],
    evidence: {
      environment: {
        viewport: { name: 'desktop', ...VIEWPORT_SIZES.desktop },
        deviceScaleFactor: 1,
        settings: { ...SCREENSHOT_PROFILE },
        browserName: 'chromium',
        targetRevision: 'unknown',
      },
      screenshots: options.withImage
        ? [
            {
              id: shotId,
              runId: id,
              stepId: step.id,
              position: 1,
              kind: 'after-step',
              status: 'captured',
              capturedAt: new Date().toISOString(),
              width: 4,
              height: 4,
            },
          ]
        : [],
    },
    ...(options.badScan
      ? {
          accessibility: {
            id: `scan-${counter}`,
            runId: 'some-other-run',
            status: 'skipped' as const,
            engine: { name: 'axe-core' as const, version: '4.14.1' },
            profile: {
              ...ACCESSIBILITY_PROFILE,
              tags: [...ACCESSIBILITY_PROFILE.tags],
              exclusions: [],
              unsupportedTags: [],
            },
            viewport: { name: 'desktop' as const, ...VIEWPORT_SIZES.desktop },
            reason: 'Synthetic scan that points at another run.',
          },
        }
      : {}),
  } as TestRun;
  await store.createRun(run);
  if (options.withImage) {
    const png = new PNG({ width: 4, height: 4 });
    png.data.fill(200);
    await new ArtifactStore(path.join(path.dirname(api.filePath), 'artifacts')).write(
      id,
      shotId,
      PNG.sync.write(png),
    );
  }
  return run;
}

const openRun = async (id: string) => {
  render(<App />);
  goTo(`#/runs/${id}`);
  await screen.findByRole('heading', { name: 'Evidence report' });
};

describe('Reports screens', () => {
  it('shows an explanatory empty state when nothing was generated', async () => {
    render(<App />);
    goTo('#/reports');
    expect(await screen.findByText('No reports yet')).toBeTruthy();
    expect(screen.getByText(/without\s+JourneyLedger/i)).toBeTruthy();
  });

  it('offers Generate report only for a finished run and says what it does not do', async () => {
    const finished = await makeRun();
    await openRun(finished.id);
    const button = screen.getByRole('button', { name: 'Generate report' });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(
      screen.getByText(
        /does not run the journey again, take screenshots, compare images/i,
      ),
    ).toBeTruthy();
  });

  it('does not offer a report while the run is still in progress', async () => {
    const running = await makeRun({ status: 'running' });
    await openRun(running.id);
    expect(screen.queryByRole('button', { name: 'Generate report' })).toBeNull();
    expect(screen.getByText(/once this run has finished/i)).toBeTruthy();
  });

  it('generates a ready report, shows the package steps, a sandboxed preview and a download link', async () => {
    const run = await makeRun({ withImage: true });
    await openRun(run.id);
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

    // The report page opens by itself.
    const download = await screen.findByRole('link', { name: /Download report package/ });
    expect(download.getAttribute('href')).toMatch(
      /^\/api\/reports\/[A-Za-z0-9_-]+\/files\/package\.zip$/,
    );
    expect(download.hasAttribute('download')).toBe(true);
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(screen.getByText(/Extract the whole ZIP into a folder/)).toBeTruthy();
    expect(
      screen.getByText(/needs no internet connection, scripts or running/),
    ).toBeTruthy();

    const frame = screen.getByTitle(/Report preview/);
    expect(frame.tagName).toBe('IFRAME');
    // No scripts, forms or popups: only same-origin so the report's own images can load.
    expect(frame.getAttribute('sandbox')).toBe('allow-same-origin');
    expect(frame.getAttribute('src')).toMatch(/\/files\/index\.html$/);

    // The Markdown tab shows the real report.md as text, not rendered.
    fireEvent.click(screen.getByRole('button', { name: /Markdown text/ }));
    const text = await screen.findByLabelText('report.md, as plain text');
    expect(text.textContent).toContain('# Evidence report: Start task');
    expect(text.textContent).toContain('assets/img-001-');
  });

  it('marks a report with missing evidence as a warning and lists the gaps', async () => {
    const run = await makeRun(); // no screenshot record at all for an executed step
    await openRun(run.id);
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    expect(await screen.findByText('Ready, evidence incomplete')).toBeTruthy();
    expect(screen.getByText(/Nothing was substituted/)).toBeTruthy();
    expect(
      screen.getByText(/no screenshot record exists for this executed step/),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: /Download report package/ })).toBeTruthy();
  });

  it('shows the reason when generation is refused and publishes nothing', async () => {
    const run = await makeRun({ badScan: true });
    await openRun(run.id);
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/accessibility scan belongs to another run/i);
    goTo('#/reports');
    expect(await screen.findByText('No reports yet')).toBeTruthy();
  });

  it('lists reports with run and generation time, and reopens them after a restart', async () => {
    const run = await makeRun({ withImage: true });
    await openRun(run.id);
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    await screen.findByRole('link', { name: /Download report package/ });
    cleanup();

    await api.restart();
    store = new JsonStore({ filePath: api.filePath });
    render(<App />);
    goTo('#/reports');
    const heading = await screen.findByRole('heading', { name: /Start task/ });
    const item = heading.closest('li') as HTMLElement;
    expect(within(item).getByText('Ready')).toBeTruthy();
    expect(within(item).getAllByText(/report generated/i).length).toBeGreaterThan(0);
    expect(
      within(item)
        .getByRole('link', { name: /Open the run/ })
        .getAttribute('href'),
    ).toBe(`#/runs/${run.id}`);
  });

  it('reports a missing package honestly: error state, no download, record kept', async () => {
    const run = await makeRun({ withImage: true });
    await openRun(run.id);
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    await screen.findByRole('link', { name: /Download report package/ });
    const id = window.location.hash.split('/').pop()!;
    cleanup();
    await rm(path.join(path.dirname(api.filePath), 'reports', id, 'package.zip'));

    render(<App />);
    goTo('#/reports');
    expect(await screen.findByText('Package missing')).toBeTruthy();
    goTo(`#/reports/${id}`);
    expect(
      await screen.findByText('The report package is no longer on disk'),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Download report package/ })).toBeNull();
    expect(screen.getByText('Download is not available.')).toBeTruthy();
    await waitFor(() => expect(screen.getByTitle(/Report preview/)).toBeTruthy());
  });
});

describe('Overview reflects saved scans truthfully (Day 9)', () => {
  it('lists a scan that did not complete, and never shows it as zero findings or "no scans"', async () => {
    await makeRun({ badScan: true });
    render(<App />);
    goTo('#/');
    await screen.findByText('Accessibility overview');
    const main = within(screen.getByRole('main'));
    // The scan is shown with its real status, linked to the findings page.
    expect(main.getByText(/Scan skipped/)).toBeTruthy();
    expect(main.getByText(/1 scanned run, none completed/)).toBeTruthy();
    expect(main.queryByText('No scans run yet')).toBeNull();
    expect(main.queryByText(/No accessibility scans have been run/)).toBeNull();
    // No completed scan means no number: a dash, never 0.
    expect(main.queryByText(/Accessibility scans are not available/)).toBeNull();
    expect(main.queryByText(/planned for Day/)).toBeNull();
  });
});

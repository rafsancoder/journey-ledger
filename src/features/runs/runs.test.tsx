import type { AddressInfo } from 'node:net';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDemoServer } from '../../../server/demo/demoServer.ts';
import { DEFAULT_LIMITS } from '../../../server/runner/config.ts';
import {
  demoJourneys,
  DEMO_FAILING_NAME,
  DEMO_PASSING_NAME,
} from '../../../server/demo/seed.ts';
import { App } from '../../App';
import { startTestApi, type TestApi } from '../../test/apiHarness';
import { goTo, settle } from '../../test/helpers';
import { runDisabledReason } from './runTarget';

/**
 * The user-facing run workflow with a REAL service, REAL Chromium and the REAL demo site.
 * Only the browser's `fetch('/api')` is pointed at the in-process service.
 */

let demoOrigin = '';
let demo: ReturnType<typeof createDemoServer>;
let api: TestApi;

beforeAll(async () => {
  demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await demo.close();
});

beforeEach(async () => {
  api = await startTestApi({
    approvedOrigins: [demoOrigin],
    limits: { ...DEFAULT_LIMITS, actionMs: 2_000, navigationMs: 5_000 },
  });
});
afterEach(async () => {
  await settle();
  await api.dispose();
});

async function post(path: string, body: unknown) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await response.json()) as { id: string };
}

async function seed(baseUrl = demoOrigin) {
  const project = await post('/api/projects', { name: 'Demo site', baseUrl });
  for (const journey of demoJourneys(project.id)) await post('/api/journeys', journey);
}

const SLOW = { timeout: 30_000 };

function refresh(hash: string) {
  cleanup();
  goTo(hash);
  return render(<App />);
}

describe('empty states and explanations', () => {
  it('shows an honest empty runs page', async () => {
    goTo('#/runs');
    render(<App />);
    expect(await screen.findByText('No runs yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Choose a journey to run' })).toBeTruthy();
  });

  it('disables Run journey, and says why, when the target is not approved', async () => {
    await seed('http://localhost:1234');
    goTo('#/journeys');
    render(<App />);
    const button = await screen.findByRole('button', {
      name: `Run journey ${DEMO_PASSING_NAME}`,
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText(/is not an approved target/).length).toBeGreaterThan(0);
  });

  it('explains approval in plain text from the runner configuration', () => {
    const reason = runDisabledReason(
      {
        id: 'p',
        name: 'P',
        baseUrl: 'http://localhost:1234',
        createdAt: '',
        updatedAt: '',
      },
      {
        activeRunId: null,
        approvedOrigins: ['http://127.0.0.1:4180'],
        limits: DEFAULT_LIMITS,
      },
    );
    expect(reason).toContain('http://localhost:1234');
    expect(reason).toContain('http://127.0.0.1:4180');
  });

  it('shows a clear message for a run id that does not exist', async () => {
    goTo('#/runs/missing-run');
    render(<App />);
    expect(await screen.findByText('Could not load the run')).toBeTruthy();
    expect(screen.getByText('Run not found.')).toBeTruthy();
  });
});

describe('run workflow (real Chromium)', () => {
  it('runs the passing and the failing demo journeys and keeps both results across a refresh and a restart', async () => {
    await seed();
    goTo('#/journeys');
    render(<App />);

    // 1-2. Run the passing journey from the list.
    fireEvent.click(
      await screen.findByRole('button', { name: `Run journey ${DEMO_PASSING_NAME}` }),
    );
    // The button locks at once (no accidental second start) and we land on the result.
    expect(await screen.findByText('Steps, in order', {}, SLOW)).toBeTruthy();

    // 3. The page updates by itself until the run finishes.
    expect(await screen.findByText('All 3 steps succeeded.', {}, SLOW)).toBeTruthy();
    const stepsSection = screen
      .getByRole('heading', { name: 'Steps, in order' })
      .closest('section')!;
    expect(within(stepsSection).getAllByText('Passed')).toHaveLength(3);
    expect(
      screen.getByText(/viewport-sized browser window, not a real phone/),
    ).toBeTruthy();

    // 4. Run the failing journey.
    goTo('#/journeys');
    fireEvent.click(
      await screen.findByRole('button', { name: `Run journey ${DEMO_FAILING_NAME}` }),
    );
    expect(await screen.findByText('Failed at step 3', {}, SLOW)).toBeTruthy();
    expect(
      screen.getByText(/Task finished successfully/, { selector: 'dd' }),
    ).toBeTruthy();
    expect(screen.getByText('Skipped because step 3 failed.')).toBeTruthy();
    const failedRunHash = window.location.hash;

    // 5. Refresh: the failure is still there, with its skipped step.
    refresh(failedRunHash);
    expect(await screen.findByText('Failed at step 3', {}, SLOW)).toBeTruthy();
    expect(screen.getAllByText('Skipped').length).toBe(1);

    // 6. The runs list shows both results.
    goTo('#/runs');
    expect(await screen.findByText(/2 runs, newest first/)).toBeTruthy();
    expect(screen.getByText('3 of 3 steps passed')).toBeTruthy();
    expect(screen.getByText(/2 of 4 steps passed/)).toBeTruthy();

    // 7. Restart the service: results come back from the file.
    await api.restart();
    refresh('#/runs');
    expect(await screen.findByText(/2 runs, newest first/)).toBeTruthy();

    // 8. The overview counts runs, and labels them as runs.
    goTo('#/');
    const main = within(screen.getByRole('main'));
    expect(await main.findByText('Journey runs')).toBeTruthy();
    expect(main.getByText('1 passed · 1 failed')).toBeTruthy();
    expect(main.getAllByText(DEMO_PASSING_NAME).length).toBeGreaterThan(0);
  }, 120_000);

  it('shows the service busy message when a run is started while another is active', async () => {
    await seed();
    const journeys = (await (await fetch('/api/journeys')).json()) as {
      id: string;
      name: string;
    }[];
    const passing = journeys.find((j) => j.name === DEMO_PASSING_NAME)!;

    // A run is already in progress (started elsewhere, e.g. another browser tab).
    const first = await fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ journeyId: passing.id }),
    });
    expect(first.status).toBe(202);

    goTo('#/journeys');
    render(<App />);
    fireEvent.click(
      await screen.findByRole('button', { name: `Run journey ${DEMO_FAILING_NAME}` }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Another run is already in progress');
    // The button is usable again afterwards.
    expect(
      (
        screen.getByRole('button', {
          name: `Run journey ${DEMO_FAILING_NAME}`,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect((await (await fetch('/api/runs')).json()) as unknown[]).toHaveLength(1);
    await api.stop(); // waits for the active run to finish before closing
  }, 60_000);
});

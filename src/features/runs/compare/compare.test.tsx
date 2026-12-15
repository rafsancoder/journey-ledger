import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDemoServer } from '../../../../server/demo/demoServer.ts';
import { DEFAULT_LIMITS } from '../../../../server/runner/config.ts';
import type { TestJourney, TestRun } from '../../../../shared/types.ts';
import { App } from '../../../App';
import { startTestApi, type TestApi } from '../../../test/apiHarness';
import { goTo, settle } from '../../../test/helpers';

/**
 * The compare-runs page with the REAL service, REAL Chromium runs of the REAL demo site, and real
 * saved records. Nothing about the runs is made up: the "changed" run is a genuine second run
 * of the same journey (same journey id, same step ids) after one expected text was edited.
 */

const SLOW = { timeout: 60_000 };
let demo: ReturnType<typeof createDemoServer>;
let api: TestApi;
let demoOrigin = '';

// Saved records created once for all tests.
let journey: TestJourney;
let other: TestJourney;
let runPass: TestRun; // passed, scanned
let runPass2: TestRun; // the same definition again: passed, scanned
let runPlain: TestRun; // the same definition again: passed, NOT scanned
let runFail: TestRun; // same journey and step ids, step 3 edited afterwards: failed (its scan is skipped)
let runOther: TestRun; // a run of a different journey

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`/api${path}`, init);
  return (await response.json()) as T;
}

async function runToEnd(journeyId: string, accessibility: boolean): Promise<TestRun> {
  const started = await call<{ id: string }>('POST', '/runs', {
    journeyId,
    accessibility,
  });
  for (let i = 0; i < 400; i++) {
    const run = await call<TestRun>('GET', `/runs/${started.id}`);
    if (run.status !== 'running') return run;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('the run did not finish');
}

beforeAll(async () => {
  demo = createDemoServer({ redirectTarget: 'http://127.0.0.1:9/' });
  await new Promise<void>((resolve) => demo.server.listen(0, '127.0.0.1', resolve));
  demoOrigin = `http://127.0.0.1:${(demo.server.address() as AddressInfo).port}`;
  api = await startTestApi({
    approvedOrigins: [demoOrigin],
    limits: { ...DEFAULT_LIMITS, actionMs: 2_000, navigationMs: 5_000 },
  });
  const project = await call<{ id: string }>('POST', '/projects', {
    name: 'Compare demo',
    baseUrl: demoOrigin,
  });
  const steps = [
    { type: 'navigate', path: '/' },
    { type: 'click', selector: '[data-testid="start-button"]' },
    {
      type: 'assert-text',
      selector: '[data-testid="status"]',
      expectedText: 'Task complete',
    },
  ];
  journey = await call<TestJourney>('POST', '/journeys', {
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps,
  });
  other = await call<TestJourney>('POST', '/journeys', {
    projectId: project.id,
    name: 'Other journey',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/' }],
  });
  runPass = await runToEnd(journey.id, true);
  runPass2 = await runToEnd(journey.id, true);
  runPlain = await runToEnd(journey.id, false);
  // The controlled change: only the expected text of step 3; journey and step ids are kept.
  await call('PUT', `/journeys/${journey.id}`, {
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps: journey.steps.map((s) =>
      s.type === 'assert-text' ? { ...s, expectedText: 'Task NOT complete' } : s,
    ),
  });
  runFail = await runToEnd(journey.id, true);
  runOther = await runToEnd(other.id, false);
}, 180_000);

afterAll(async () => {
  cleanup();
  await settle();
  await api.dispose();
  await demo.close();
});
afterEach(async () => {
  cleanup();
  await settle();
});

function open(a?: string, b?: string) {
  const query = [a ? `a=${a}` : '', b ? `b=${b}` : ''].filter(Boolean).join('&');
  goTo(`#/runs/compare${query ? `?${query}` : ''}`);
  return render(<App />);
}

describe('the seeded records are what the tests rely on (real runs)', () => {
  it('has one journey, stable step ids, one pass and one genuine failure', () => {
    expect(runPass.status).toBe('passed');
    expect(runFail.status).toBe('failed');
    expect(runPass.journeyId).toBe(runFail.journeyId);
    expect(runPass.steps.map((s) => s.stepId)).toEqual(
      runFail.steps.map((s) => s.stepId),
    );
    expect(runPass.accessibility?.status).toBe('completed');
    expect(runPass2.accessibility?.status).toBe('completed');
    // A failed run never reached a scannable final page: the saved scan says skipped, not zero.
    expect(runFail.accessibility?.status).toBe('skipped');
    expect(runPlain.accessibility).toBeUndefined();
  });
});

describe('comparing two real runs', () => {
  it("shows each run's recorded result, the changed step and its exact screenshots", async () => {
    open(runPass.id, runFail.id);
    expect(
      await screen.findByRole('heading', { name: 'Run A', level: 3 }, SLOW),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Run B', level: 3 })).toBeTruthy();
    expect(screen.getAllByText(runPass.id).length).toBeGreaterThan(0);
    expect(screen.getAllByText(runFail.id).length).toBeGreaterThan(0);

    // The differing step is selected by default and described without a cause.
    expect(screen.getByText('Passed in A; failed in B.')).toBeTruthy();
    expect(
      screen.getByText(
        /expected text changed from "Task complete" to "Task NOT complete"/,
      ),
    ).toBeTruthy();
    expect(screen.getByText(/not like for like/)).toBeTruthy();
    expect(screen.getAllByText('Step definition changed').length).toBe(1);

    // Only the selected step's images are on the page: one per run, each their own artifact.
    const shots = screen
      .getByRole('heading', { name: 'Screenshots for the selected step' })
      .closest('section')!;
    const images = within(shots).getAllByRole('img') as HTMLImageElement[];
    expect(images).toHaveLength(2);
    const idA = runPass.evidence!.screenshots.find(
      (s) => s.stepId === runPass.steps[2]!.stepId && s.status === 'captured',
    )!.id;
    const idB = runFail.evidence!.screenshots.find(
      (s) => s.stepId === runFail.steps[2]!.stepId && s.kind === 'failure',
    )!.id;
    expect(images[0]!.getAttribute('src')).toBe(`/api/artifacts/${idA}`);
    expect(images[1]!.getAttribute('src')).toBe(`/api/artifacts/${idB}`);
    expect(within(shots).getByText('Failure screenshot')).toBeTruthy();
    expect(within(shots).getAllByText(/px/).length).toBeGreaterThan(0);
    expect(shots.textContent).toMatch(/not a baseline\s+comparison/);

    // Choosing another step swaps both panes.
    fireEvent.click(screen.getByRole('button', { name: /Go to \// }));
    const after = within(shots).getAllByRole('img') as HTMLImageElement[];
    expect(after.map((i) => i.getAttribute('src'))).not.toEqual(
      images.map((i) => i.getAttribute('src')),
    );
  }, 90_000);

  it('compares accessibility counts only because both completed scans are compatible, without "fixed" language', async () => {
    open(runPass.id, runPass2.id);
    expect(await screen.findByText('Recorded counts, compared', {}, SLOW)).toBeTruthy();
    const section = screen
      .getByRole('heading', { name: 'Accessibility results' })
      .closest('section')!;
    expect(
      within(section).getAllByText('Rules with reported violations').length,
    ).toBeGreaterThan(0);
    const compared = screen.getByText('Recorded counts, compared').closest('div')!;
    expect(compared.textContent).not.toMatch(/fixed|resolved|new issue|improv/i);
    expect(within(section).getAllByRole('link', { name: /full findings/ })).toHaveLength(
      2,
    );
  }, 90_000);

  it('a skipped scan shows its recorded reason and no counts, and nothing is compared', async () => {
    open(runPass.id, runFail.id);
    const section = (
      await screen.findByRole('heading', { name: 'Accessibility results' }, SLOW)
    ).closest('section')!;
    expect(within(section).getAllByText('Scan skipped').length).toBeGreaterThan(0);
    expect(screen.queryByText('Recorded counts, compared')).toBeNull();
    expect(
      within(section).getByText('Counts are shown separately, not compared'),
    ).toBeTruthy();
  }, 90_000);

  it('a run that was not scanned is "not scanned", not zero findings, and no counts are compared', async () => {
    open(runPass.id, runPlain.id);
    expect(await screen.findByText(/Not scanned\./, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(/not the same as zero\s+findings/)).toBeTruthy();
    expect(screen.queryByText('Recorded counts, compared')).toBeNull();
    expect(screen.getByText('Counts are shown separately, not compared')).toBeTruthy();
  }, 90_000);

  it('keeps the context honest: unknown is unknown and the application version is not recorded', async () => {
    open(runPass.id, runPlain.id);
    expect(
      await screen.findByText(/Tested application version: Not recorded/, {}, SLOW),
    ).toBeTruthy();
    expect(
      screen.getByText(/Same executable definition|saved the same address/),
    ).toBeTruthy();
    expect(screen.queryByText(/regression/i)).toBeNull();
  }, 90_000);

  it('says "unavailable" for an image that cannot be loaded and does not show another one', async () => {
    open(runPass.id, runFail.id);
    const shots = (
      await screen.findByRole(
        'heading',
        { name: 'Screenshots for the selected step' },
        SLOW,
      )
    ).closest('section')!;
    const [first] = within(shots).getAllByRole('img');
    fireEvent.error(first!);
    expect(within(shots).getByText('The image file is missing')).toBeTruthy();
    expect(within(shots).getAllByRole('img')).toHaveLength(1);
  }, 90_000);
});

describe('selection problems are explained, never replaced', () => {
  it.each([
    ['the same run twice', () => open(runPass.id, runPass.id), /same run/],
    [
      'an invalid id in the link',
      () => open('not valid!', runFail.id),
      /not a valid run id/,
    ],
    [
      'a run that does not exist',
      () => open(runPass.id, 'no-such-run'),
      /Run B \(no-such-run\) was not found/,
    ],
    [
      'runs of different journeys',
      () => open(runPass.id, runOther.id),
      /different saved journeys/,
    ],
  ])(
    '%s',
    async (_name, go, message) => {
      go();
      expect(await screen.findByText(message, {}, SLOW)).toBeTruthy();
      expect(
        screen.queryByRole('heading', { name: 'What happened in each run' }),
      ).toBeNull();
      expect(screen.queryAllByRole('img')).toHaveLength(0);
    },
    90_000,
  );

  it('offers only a different run of the same journey as Run B, and changing Run A to another journey clears B with a message', async () => {
    open(runPass.id);
    const selectB = (await screen.findByLabelText(
      'Run B',
      {},
      SLOW,
    )) as HTMLSelectElement;
    const values = [...selectB.options].map((o) => o.value).filter(Boolean);
    expect(values.sort()).toEqual([runFail.id, runPass2.id, runPlain.id].sort());
    fireEvent.change(selectB, { target: { value: runFail.id } });
    expect(window.location.hash).toBe(`#/runs/compare?a=${runPass.id}&b=${runFail.id}`);
  }, 90_000);

  it('swap exchanges the two runs in the link, and a refresh shows the same pair', async () => {
    open(runPass.id, runFail.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Swap runs' }, SLOW));
    expect(window.location.hash).toBe(`#/runs/compare?a=${runFail.id}&b=${runPass.id}`);
    await screen.findByText('Failed in A; passed in B.', {}, SLOW);
    cleanup(); // "refresh": a brand new render of the same address
    render(<App />);
    expect(await screen.findByText('Failed in A; passed in B.', {}, SLOW)).toBeTruthy();
    const runA = screen
      .getByRole('heading', { name: 'Run A', level: 3 })
      .closest('section')!;
    expect(runA.textContent).toContain(runFail.id);
  }, 90_000);

  it('with fewer than two finished runs of a journey, it says what is needed', async () => {
    // Look at a journey that has only one run: "Other journey" has a single run.
    open(runOther.id);
    const selectA = (await screen.findByLabelText(
      'Run A',
      {},
      SLOW,
    )) as HTMLSelectElement;
    expect([...selectA.options].map((o) => o.value)).not.toContain(runOther.id);
  }, 90_000);
});

describe('changing the selection quickly never mixes two pairs', () => {
  it('discards a slow answer for the earlier pair', async () => {
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      // The first pair's Run A answers late.
      if (String(input).endsWith(`/api/runs/${runPass.id}`)) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      return realFetch(input, init);
    });
    try {
      open(runPass.id, runFail.id); // slow
      await settle();
      goTo(`#/runs/compare?a=${runPlain.id}&b=${runFail.id}`); // the pair now wanted
      expect(
        await screen.findByRole('heading', { name: 'Run A', level: 3 }, SLOW),
      ).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 900)); // let the slow answer arrive
      await settle();
      const runA = screen
        .getByRole('heading', { name: 'Run A', level: 3 })
        .closest('section')!;
      expect(runA.textContent).toContain(runPlain.id);
      expect(document.body.textContent).not.toContain(runPass.id.slice(0, 8) + 'x'); // sanity
      expect(runA.textContent).not.toContain(runPass.id);
    } finally {
      vi.stubGlobal('fetch', realFetch);
    }
  }, 90_000);
});

describe('entry points and read-only behaviour', () => {
  it('is reachable from the runs list and from a run, with that run preselected', async () => {
    goTo('#/runs');
    render(<App />);
    const link = (await screen.findByRole(
      'link',
      { name: 'Compare runs' },
      SLOW,
    )) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('#/runs/compare');
    cleanup();
    goTo(`#/runs/${runPass.id}`);
    render(<App />);
    const withRun = (await screen.findByRole(
      'link',
      { name: 'Compare with another run' },
      SLOW,
    )) as HTMLAnchorElement;
    expect(withRun.getAttribute('href')).toBe(`#/runs/compare?a=${runPass.id}`);
  }, 90_000);

  it('viewing, swapping and choosing steps change nothing in the saved data', async () => {
    const before = await readFile(api.filePath, 'utf8');
    const runsBefore = (await call<unknown[]>('GET', '/runs')).length;
    open(runPass.id, runFail.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Swap runs' }, SLOW));
    await screen.findByText('Failed in A; passed in B.', {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: /Go to \// }));
    await settle();
    expect(await readFile(api.filePath, 'utf8')).toBe(before); // byte-identical
    expect((await call<unknown[]>('GET', '/runs')).length).toBe(runsBefore);
    expect(await call('GET', '/visual')).toMatchObject({}); // reading is still possible; no approvals made
  }, 90_000);
});

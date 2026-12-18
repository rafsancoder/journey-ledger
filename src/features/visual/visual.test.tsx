import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ScreenshotRecord, StepResult, TestRun } from '../../../shared/types.ts';
import { SCREENSHOT_PROFILE, VIEWPORT_SIZES } from '../../../shared/types.ts';
import { ArtifactStore } from '../../../server/artifacts.ts';
import { JsonStore } from '../../../server/store.ts';
import { makePng } from '../../../server/visual/fixtures.ts';
import { VisualManager } from '../../../server/visual/visualManager.ts';
import { App } from '../../App';
import { startTestApi, type TestApi } from '../../test/apiHarness';
import { goTo, settle } from '../../test/helpers';

/**
 * The visual review screens, driven against the real local API with small synthetic PNG files
 * (no browser). The real-browser sequence is exercised separately.
 */

const W = VIEWPORT_SIZES.mobile.width;
const H = VIEWPORT_SIZES.mobile.height;
const WHITE = makePng(W, H);
const BLOCK = makePng(W, H, [255, 255, 255, 255], {
  x: 10,
  y: 10,
  w: 40,
  h: 20,
  color: [255, 0, 0, 255],
});

let api: TestApi;
let store: JsonStore;
let artifacts: ArtifactStore;
let manager: VisualManager;
let projectId = '';
let journeyId = '';
let counter = 0;

beforeEach(async () => {
  api = await startTestApi();
  store = new JsonStore({ filePath: api.filePath });
  artifacts = new ArtifactStore(path.join(path.dirname(api.filePath), 'artifacts'));
  manager = new VisualManager({ store, artifacts });
  const project = await store.createProject({
    name: 'Demo site',
    baseUrl: 'http://127.0.0.1:4180',
  });
  projectId = project.id;
  const journey = await store.createJourney({
    projectId,
    name: 'Start task',
    viewport: 'mobile',
    steps: [{ type: 'navigate', path: '/' }],
  });
  journeyId = journey.id;
});
afterEach(async () => {
  await settle();
  cleanup();
  await api.dispose();
});

async function makeRun(image: Buffer, status: TestRun['status'] = 'passed') {
  const project = await store.getProject(projectId);
  const journey = await store.getJourney(journeyId);
  const id = `run-${(counter += 1)}-${randomUUID().slice(0, 6)}`;
  const steps: StepResult[] = journey.steps.map((step, index) => ({
    stepId: step.id,
    position: index + 1,
    step,
    status: 'passed',
    durationMs: 50,
    message: 'ok',
  }));
  const shotId = randomUUID();
  await artifacts.write(id, shotId, image);
  const shot: ScreenshotRecord = {
    id: shotId,
    runId: id,
    stepId: steps[0]!.stepId,
    position: 1,
    kind: 'after-step',
    status: 'captured',
    capturedAt: '2026-12-14T10:00:01.000Z',
    width: W,
    height: H,
    byteSize: image.length,
  };
  const run: TestRun = {
    id,
    projectId,
    journeyId,
    project,
    journey,
    viewport: 'mobile',
    viewportSize: { ...VIEWPORT_SIZES.mobile },
    status,
    startedAt: new Date(Date.now() + counter * 1000).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: 1000,
    steps,
    notes: [],
    evidence: {
      environment: {
        viewport: { name: 'mobile', ...VIEWPORT_SIZES.mobile },
        deviceScaleFactor: 1,
        settings: { ...SCREENSHOT_PROFILE },
        browserName: 'chromium',
        browserVersion: '160.0.1',
        playwrightVersion: '1.66.0',
        os: 'Windows_NT 10.0 (x64)',
        locale: 'en-US',
        timezoneId: 'UTC',
        colorScheme: 'light',
        targetRevision: 'unknown',
      },
      screenshots: [shot],
    },
  };
  await store.createRun(run);
  return { run, shot };
}

const open = (hash: string) => {
  goTo(hash);
  render(<App />);
};

describe('run details: approving a baseline', () => {
  it('jumps to a section of a long run page and moves keyboard focus there (Day 11)', async () => {
    const { run } = await makeRun(WHITE);
    open(`#/runs/${run.id}`);
    const nav = await screen.findByRole('navigation', { name: 'Sections of this run' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Evidence report' }));
    const heading = await screen.findByRole('heading', { name: 'Evidence report' });
    expect(document.activeElement).toBe(heading);
  });

  it('explains why the compare button is unavailable before any baseline exists (Day 11)', async () => {
    const { run } = await makeRun(WHITE);
    open(`#/runs/${run.id}`);
    const compare = await screen.findByRole('button', {
      name: 'Compare run with baselines',
    });
    expect(compare.hasAttribute('disabled')).toBe(true);
    const reason = screen.getByText(/Nothing to compare yet/);
    expect(compare.getAttribute('aria-describedby')).toBe(reason.id);
  });

  it('shows an unreviewed screenshot, reviews it, and approves only after confirmation', async () => {
    const { run } = await makeRun(WHITE);
    open(`#/runs/${run.id}`);

    await screen.findByRole('heading', { name: 'Visual comparison' });
    expect(
      await screen.findByText(/Functional checks passed · visual review incomplete/),
    ).toBeTruthy();
    expect(screen.getByText('Unreviewed')).toBeTruthy();
    expect(screen.queryByText(/Matched/)).toBeNull();
    // Nothing is approved just because the run passed.
    expect((await store.snapshot()).baselines).toEqual([]);

    fireEvent.click(
      await screen.findByRole('button', { name: /Review to approve as baseline/ }),
    );
    const panel = await screen.findByRole('region', {
      name: /Review step 1 before approving/,
    });
    expect(within(panel).getByText(/first baseline/)).toBeTruthy();
    expect(within(panel).getByText('Demo site')).toBeTruthy();
    expect(within(panel).getByText('Start task')).toBeTruthy();
    expect(within(panel).getByText(/chromium 160\.0\.1/)).toBeTruthy();
    expect(within(panel).getByRole('img')).toBeTruthy();
    // Still nothing approved while the review is open.
    expect((await store.snapshot()).baselines).toEqual([]);

    fireEvent.change(within(panel).getByLabelText(/Note/), {
      target: { value: 'looks right' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Approve as baseline' }));

    await screen.findByText('Baseline approved.');
    const data = await store.snapshot();
    expect(data.baselines).toHaveLength(1);
    expect(data.baselines[0]).toMatchObject({ version: 1, note: 'looks right' });
    expect(await screen.findByText(/Active baseline: v1/)).toBeTruthy();
    // The baseline's own source image cannot be compared with itself.
    expect(screen.queryByRole('button', { name: /^Compare with baseline/ })).toBeNull();
    // Re-approving the screenshot that already is the baseline would only add an identical
    // version, so it is not offered (Day 9).
    expect(
      screen.queryByRole('button', { name: /Review to replace baseline/ }),
    ).toBeNull();
    expect(screen.getByText(/already the active baseline \(v1\)/)).toBeTruthy();
  });

  it('lets the person cancel a review without approving anything', async () => {
    const { run } = await makeRun(WHITE);
    open(`#/runs/${run.id}`);
    const trigger = await screen.findByRole('button', {
      name: /Review to approve as baseline/,
    });
    fireEvent.click(trigger);
    // Keyboard focus moves into the review (the opening button is replaced by it) ...
    const panel = await screen.findByRole('region', { name: /Review step 1/ });
    await waitFor(() => expect(document.activeElement).toBe(panel));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: /Review step 1/ })).toBeNull();
    // ... and returns to the button that opened it when the review closes, not to <body>.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: /Review to approve as baseline/ }),
      ),
    );
    expect((await store.snapshot()).baselines).toEqual([]);
  });

  it('explains why a failed run offers nothing to approve', async () => {
    const { run } = await makeRun(WHITE, 'failed');
    open(`#/runs/${run.id}`);
    await screen.findByRole('heading', { name: 'Visual comparison' });
    expect(
      await screen.findByText(/Only screenshots from a run that passed/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Review to approve/ })).toBeNull();
  });

  it('shows a conflict message and writes nothing when another approval won', async () => {
    const first = await makeRun(WHITE);
    const second = await makeRun(WHITE);
    open(`#/runs/${first.run.id}`);
    fireEvent.click(
      await screen.findByRole('button', { name: /Review to approve as baseline/ }),
    );
    const panel = await screen.findByRole('region', { name: /Review step 1/ });
    // Meanwhile somebody approves another screenshot for the same step.
    await manager.approveBaseline({
      runId: second.run.id,
      stepId: second.run.steps[0]!.stepId,
      artifactId: second.shot.id,
      expectedActiveVersionId: null,
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Approve as baseline' }));
    const alert = await within(panel).findByRole('alert');
    expect(alert.textContent).toMatch(/Another baseline was approved/);
    expect((await store.snapshot()).baselines).toHaveLength(1);
  });
});

describe('comparing, inspecting and replacing', () => {
  async function approved() {
    const first = await makeRun(WHITE);
    const v1 = await manager.approveBaseline({
      runId: first.run.id,
      stepId: first.run.steps[0]!.stepId,
      artifactId: first.shot.id,
      expectedActiveVersionId: null,
    });
    return { first, v1 };
  }

  it('reports "matched" only when everything matched, and keeps the functional result separate', async () => {
    await approved();
    const second = await makeRun(WHITE);
    open(`#/runs/${second.run.id}`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Compare run with baselines' }),
    );
    expect(await screen.findByText('1 comparison saved.')).toBeTruthy();
    expect(
      await screen.findByText(
        /Functional checks passed · all 1 screenshot matched within the configured tolerance/,
      ),
    ).toBeTruthy();
    expect(screen.getByText('Matched')).toBeTruthy();
  });

  it('says "Functional checks passed · visual change detected" and opens the comparison viewer', async () => {
    const { v1 } = await approved();
    const second = await makeRun(BLOCK);
    open(`#/runs/${second.run.id}`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Compare run with baselines' }),
    );
    expect(
      await screen.findByText(
        /Functional checks passed · visual change detected/,
        undefined,
        {
          timeout: 15_000,
        },
      ),
    ).toBeTruthy();
    expect(
      await screen.findByText(/800 of 372\d{3}|800 of \d+ pixels differ/, undefined, {
        timeout: 15_000,
      }),
    ).toBeTruthy();

    fireEvent.click(await screen.findByRole('link', { name: /View comparison/ }));
    await screen.findByRole('heading', { name: 'Visual change detected', level: 2 });
    expect(screen.getByText(/not necessarily a bug/)).toBeTruthy();
    // Baseline, current and difference are all shown, with a colour legend.
    for (const label of [
      `Baseline v${v1.version} image`,
      'Current image',
      'Difference image',
    ]) {
      expect(await screen.findByAltText(label)).toBeTruthy();
    }
    expect(screen.getByLabelText('Difference image colours')).toBeTruthy();
    expect(screen.getByText(/Pixel sensitivity/)).toBeTruthy();
    expect(screen.getByText('0.1')).toBeTruthy();
    const originals = screen.getAllByRole('link', { name: /Open original/ });
    expect(originals).toHaveLength(3);
    for (const link of originals)
      expect(link.getAttribute('href')).toMatch(/^\/api\/artifacts\//);
  }, 30_000);

  it('approves an intentional change as v2, and the old comparison still shows v1', async () => {
    const { v1 } = await approved();
    const changed = await makeRun(BLOCK);
    await manager.compare({ runId: changed.run.id });
    const [old] = (await store.snapshot()).comparisons;
    open(`#/visual-changes/${old!.id}`);

    fireEvent.click(
      await screen.findByRole('button', {
        name: /Review to approve as new baseline version/,
      }),
    );
    const panel = await screen.findByRole('region', { name: /Review step 1/ });
    expect(within(panel).getByText(/replaces baseline v1/)).toBeTruthy();
    fireEvent.click(
      within(panel).getByRole('button', { name: 'Approve as new baseline version' }),
    );

    await waitFor(async () => expect((await store.snapshot()).baselines).toHaveLength(2));
    // Reopened after the replacement: it still reports the baseline it was made against.
    expect(await screen.findByText(/since replaced by v2/)).toBeTruthy();
    expect(screen.getByText(/Version 1, approved/)).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Visual change detected', level: 2 }),
    ).toBeTruthy();
    const after = (await store.snapshot()).comparisons.find((c) => c.id === old!.id);
    expect(after).toEqual(old);
    expect((await store.snapshot()).baselines[0]!.id).toBe(v1.id);
  });

  it('explains an incompatible comparison instead of showing a result', async () => {
    await approved();
    const odd = await makeRun(makePng(W, H + 5));
    await manager.compare({ runId: odd.run.id });
    const [c] = (await store.snapshot()).comparisons;
    open(`#/visual-changes/${c!.id}`);
    await screen.findByRole('heading', { name: 'These images could not be compared' });
    expect(screen.getByText(/never resized/)).toBeTruthy();
    expect(screen.getByText(/No difference image/)).toBeTruthy();
    expect(screen.queryByLabelText('Difference image colours')).toBeNull();
  });
});

describe('Visual Changes page', () => {
  it('starts empty, then lists runs, comparisons and baseline history after a restart', async () => {
    open('#/visual-changes');
    expect(await screen.findByText('No screenshots to review yet')).toBeTruthy();
    cleanup();

    const first = await makeRun(WHITE);
    await manager.approveBaseline({
      runId: first.run.id,
      stepId: first.run.steps[0]!.stepId,
      artifactId: first.shot.id,
      expectedActiveVersionId: null,
    });
    const second = await makeRun(BLOCK);
    await manager.compare({ runId: second.run.id });
    await api.restart();

    open('#/visual-changes');
    // Tab counts come from the saved records: two runs, one comparison, one baseline.
    expect(
      await screen.findByRole('tab', { name: /Screenshots to review\s*2/ }),
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Saved comparisons\s*1/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Approved baselines\s*1/ })).toBeTruthy();
    expect((await screen.findAllByText('Visual change detected')).length).toBeGreaterThan(
      0,
    );
    // Each thumbnail shows the exact saved screenshot of its own run.
    const sources = Array.from(document.querySelectorAll('img')).map((i) =>
      i.getAttribute('src'),
    );
    expect(sources).toContain(`/api/artifacts/${second.shot.id}`);
    expect(sources).toContain(`/api/artifacts/${first.shot.id}`);
    fireEvent.click(screen.getByRole('tab', { name: /Saved comparisons/ }));
    expect(screen.getByText(/against baseline v1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Approved baselines/ }));
    expect(screen.getByText('Active')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Screenshots to review/ }));
    // The run that has no comparison yet is "unreviewed" or "not compared", never "matched".
    expect(screen.queryByText('Matched')).toBeNull();
  });

  it('shows a clear message for a comparison that does not exist', async () => {
    open('#/visual-changes/not-a-real-id');
    expect(await screen.findByText(/Could not load the comparison/)).toBeTruthy();
    expect(screen.getByText(/not found/i)).toBeTruthy();
  });
});

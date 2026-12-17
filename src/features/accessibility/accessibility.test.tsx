import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AccessibilityScan,
  AxeRuleFinding,
  ScanCounts,
  ScanResults,
} from '../../../shared/accessibility.ts';
import type { TestRun } from '../../../shared/types.ts';
import { SCREENSHOT_PROFILE, VIEWPORT_SIZES } from '../../../shared/types.ts';
import { JsonStore } from '../../../server/store.ts';
import { App } from '../../App';
import { startTestApi, type TestApi } from '../../test/apiHarness';
import { goTo, settle } from '../../test/helpers';

/**
 * The accessibility screens against the real local API. Scan records here are SYNTHETIC (written
 * straight into a temporary data file) so that rare shapes can be shown on purpose; they are not
 * findings from a real browser. Real-browser scans are tested in server/accessibility.
 */

let api: TestApi;
let store: JsonStore;
let counter = 0;

beforeEach(async () => {
  api = await startTestApi();
  store = new JsonStore({ filePath: api.filePath });
});
afterEach(async () => {
  await settle();
  cleanup();
  await api.dispose();
});

const rule = (id: string, extra: Partial<AxeRuleFinding> = {}): AxeRuleFinding => ({
  id,
  impact: 'serious',
  description: `Description for ${id}`,
  help: `Help text for ${id}`,
  helpUrl: `https://dequeuniversity.com/rules/axe/4.14/${id}?application=axeAPI`,
  tags: ['wcag2a'],
  nodeEntryCount: 1,
  nodes: [
    {
      target: [`#${id}`],
      html: `<div id="${id}"></div>`,
      impact: 'serious',
      failureSummary: 'Fix any of the following:\n  Something is wrong',
    },
  ],
  ...extra,
});

const zeroCounts: ScanCounts = {
  violationRules: 0,
  violationNodeEntries: 0,
  violationUniqueTargets: 0,
  needsReviewRules: 0,
  needsReviewNodeEntries: 0,
  needsReviewUniqueTargets: 0,
  passedRules: 12,
  inapplicableRules: 40,
  omittedNodeEntries: 0,
};

function results(
  violations: AxeRuleFinding[],
  needsReview: AxeRuleFinding[],
): ScanResults {
  const entries = (rules: AxeRuleFinding[]) =>
    rules.reduce((sum, r) => sum + r.nodeEntryCount, 0);
  const targets = (rules: AxeRuleFinding[]) =>
    new Set(rules.flatMap((r) => r.nodes.map((n) => JSON.stringify(n.target)))).size;
  return {
    violations,
    needsReview,
    passes: [{ id: 'html-has-lang', description: '', help: '', helpUrl: '', tags: [] }],
    inapplicable: [
      { id: 'video-caption', description: '', help: '', helpUrl: '', tags: [] },
    ],
    counts: {
      ...zeroCounts,
      violationRules: violations.length,
      violationNodeEntries: entries(violations),
      violationUniqueTargets: targets(violations),
      needsReviewRules: needsReview.length,
      needsReviewNodeEntries: entries(needsReview),
      needsReviewUniqueTargets: targets(needsReview),
    },
  };
}

async function makeRun(
  scan?: Partial<AccessibilityScan> & { results?: ScanResults },
  runStatus: TestRun['status'] = 'passed',
) {
  const project = await store.createProject({
    name: 'Demo site',
    baseUrl: 'http://127.0.0.1:4180',
  });
  const journey = await store.createJourney({
    projectId: project.id,
    name: 'Start task',
    viewport: 'desktop',
    steps: [{ type: 'navigate', path: '/a11y' }],
  });
  const id = `run-${(counter += 1)}`;
  const run: TestRun = {
    id,
    projectId: project.id,
    journeyId: journey.id,
    project,
    journey,
    viewport: 'desktop',
    viewportSize: { ...VIEWPORT_SIZES.desktop },
    status: runStatus,
    startedAt: new Date(Date.now() + counter * 1000).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: 1000,
    steps: [
      {
        stepId: journey.steps[0]!.id,
        position: 1,
        step: journey.steps[0]!,
        status: 'passed',
      },
    ],
    notes: [],
    evidence: {
      environment: {
        viewport: { name: 'desktop', ...VIEWPORT_SIZES.desktop },
        deviceScaleFactor: 1,
        settings: { ...SCREENSHOT_PROFILE },
        browserName: 'chromium',
        targetRevision: 'unknown',
      },
      screenshots: [],
    },
    ...(scan
      ? {
          accessibility: {
            id: `scan-${counter}`,
            runId: id,
            status: 'completed',
            engine: { name: 'axe-core', version: '4.14.1' },
            profile: {
              id: 'wcag-a-aa-v1',
              label: 'profile',
              tags: ['wcag2a', 'wcag2aa'],
              unsupportedTags: [],
              scope: 'main-document',
              iframes: false,
              exclusions: [],
              timeBudgetMs: 10_000,
            },
            viewport: { name: 'desktop', ...VIEWPORT_SIZES.desktop },
            checkpoint: { kind: 'final-step', stepId: 's', position: 1 },
            pageUrl: 'http://127.0.0.1:4180/a11y',
            startedAt: '2026-12-14T10:00:00.000Z',
            completedAt: '2026-12-14T10:00:01.000Z',
            durationMs: 1000,
            ...scan,
          } as AccessibilityScan,
        }
      : {}),
  };
  await store.createRun(run);
  return run;
}

const open = (hash: string) => {
  goTo(hash);
  render(<App />);
};

describe('Accessibility section on the run page', () => {
  it('says an older run was not scanned and offers a NEW run, leaving the old one alone', async () => {
    const run = await makeRun();
    open(`#/runs/${run.id}`);
    expect(
      await screen.findByText('Accessibility was not scanned for this run.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: /Start a new run of Start task with accessibility scan/,
      }),
    ).toBeTruthy();
    expect(screen.queryByText(/No automated violations/)).toBeNull();
    expect((await store.getRun(run.id)).accessibility).toBeUndefined();
  });

  it('shows a skipped scan as skipped, with its reason and no counts', async () => {
    const run = await makeRun(
      {
        status: 'skipped',
        reason: 'Step 2 failed, so the final page state of the journey was not reached.',
      },
      'failed',
    );
    open(`#/runs/${run.id}`);
    const section = (
      await screen.findByRole('heading', { name: 'Accessibility scan' })
    ).closest('section')!;
    expect(within(section).getByText('Scan skipped')).toBeTruthy();
    expect(within(section).getByText(/Step 2 failed/)).toBeTruthy();
    expect(within(section).queryByText(/No automated violations/)).toBeNull();
    expect(within(section).queryByText(/0 rules/)).toBeNull();
  });
});

describe('findings page', () => {
  it('lists violations and needs-review separately, with rule and node-entry counts', async () => {
    const run = await makeRun({
      results: results(
        [
          rule('label', {
            impact: 'critical',
            nodes: [{ target: ['input'], html: '<input>', impact: 'critical' }],
          }),
          rule('color-contrast', { impact: 'serious' }),
        ],
        [
          rule('aria-valid-attr-value', {
            impact: null,
            nodes: [{ target: ['#x'], html: '<div>', impact: null }],
          }),
        ],
      ),
    });
    open(`#/accessibility/${run.id}`);
    expect(
      await screen.findByRole('heading', { name: /Violations \(2 rules\)/ }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Needs review \(1 rule\)/ })).toBeTruthy();
    expect(screen.getByText('Scan completed')).toBeTruthy();
    expect(screen.getByText(/Node entries are counted per rule/)).toBeTruthy();
    expect(screen.getAllByText(/1 affected node entry/).length).toBe(3);
    // Unspecified impact is shown as such.
    expect(screen.getByText('Impact: Not specified')).toBeTruthy();
    expect(screen.getByText('Impact: Critical')).toBeTruthy();
    // The scope is stated, and no score or certification wording appears.
    expect(screen.getByText(/Main document only/)).toBeTruthy();
    expect(screen.getByText(/not a WCAG audit or certification/)).toBeTruthy();
    expect(screen.queryByText(/100%/)).toBeNull();
    expect(screen.queryByText(/certified/i)).toBeNull();
    expect(screen.queryByText(/score/i)).toBeNull();
  });

  it('renders HTML snippets and selectors as text, never as elements', async () => {
    const hostile =
      '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
    const run = await makeRun({
      results: results(
        [
          rule('image-alt', {
            nodes: [
              {
                target: [['#host', '.inner']],
                html: hostile,
                impact: 'critical',
                failureSummary: '<b>bold?</b>',
              },
            ],
          }),
        ],
        [],
      ),
    });
    open(`#/accessibility/${run.id}`);
    expect(await screen.findByText(hostile)).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(document.querySelector('main script, #root script')).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
    expect(screen.getByText('<b>bold?</b>')).toBeTruthy();
    // The nested target keeps its grouping.
    expect(screen.getByText('[#host >> .inner]')).toBeTruthy();
  });

  it('links to rule guidance only when the address is safe', async () => {
    const run = await makeRun({
      results: results(
        [
          rule('label'),
          rule('evil', { helpUrl: 'javascript:alert(1)' }),
          rule('elsewhere', { helpUrl: 'https://evil.example/rules/x' }),
        ],
        [],
      ),
    });
    open(`#/accessibility/${run.id}`);
    await screen.findByRole('heading', { name: /Violations/ });
    const links = screen.getAllByRole('link', { name: /Read the rule guidance/ });
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute('href')).toMatch(/^https:\/\/dequeuniversity\.com\//);
    expect(links[0]?.getAttribute('rel')).toContain('noopener');
    expect(screen.getAllByText(/No safe guidance link/)).toHaveLength(2);
  });

  it('filters by impact with a labelled control, including the unspecified case', async () => {
    const run = await makeRun({
      results: results(
        [rule('label', { impact: 'critical' }), rule('region', { impact: 'minor' })],
        [rule('maybe', { impact: null })],
      ),
    });
    open(`#/accessibility/${run.id}`);
    const filter = await screen.findByLabelText('Filter by impact');
    fireEvent.change(filter, { target: { value: 'critical' } });
    expect(screen.getByText('Help text for label')).toBeTruthy();
    expect(screen.queryByText('Help text for region')).toBeNull();
    expect(screen.getByText(/Showing 1 of 2 rules/)).toBeTruthy();
    fireEvent.change(filter, { target: { value: 'unspecified' } });
    expect(screen.getByText('Help text for maybe')).toBeTruthy();
    expect(screen.queryByText('Help text for label')).toBeNull();
    fireEvent.change(filter, { target: { value: 'all' } });
    expect(screen.getByText('Help text for region')).toBeTruthy();
  });

  it('says "no automated violations" only for a completed scan, and never calls it accessible', async () => {
    const run = await makeRun({ results: results([], []) });
    open(`#/accessibility/${run.id}`);
    expect(
      (
        await screen.findAllByText(
          'No automated violations detected in this scanned state',
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/not a claim that the page is accessible/)).toBeTruthy();
  });

  it.each([
    ['skipped', 'Scan skipped', 'The scan was skipped'],
    ['timeout', 'Scan timed out', 'The scan timed out'],
    ['error', 'Scan failed', 'The scan failed'],
    ['interrupted', 'Scan interrupted', 'The scan was interrupted'],
  ] as const)(
    'shows a %s scan honestly: its reason, no counts, no "no violations"',
    async (status, badge, title) => {
      const run = await makeRun({ status, reason: `Reason for ${status}.` });
      open(`#/accessibility/${run.id}`);
      expect(await screen.findByText(badge)).toBeTruthy();
      expect(screen.getByText(title)).toBeTruthy();
      expect(screen.getByText(`Reason for ${status}.`)).toBeTruthy();
      expect(screen.queryByText(/No automated violations/)).toBeNull();
      expect(screen.queryByRole('heading', { name: /Violations/ })).toBeNull();
    },
  );

  it('explains a run that was not scanned', async () => {
    const run = await makeRun();
    open(`#/accessibility/${run.id}`);
    expect(
      await screen.findByText('Accessibility was not scanned for this run.'),
    ).toBeTruthy();
  });

  it('shows the real scope, engine and checkpoint of the scan', async () => {
    const run = await makeRun({ results: results([], []) });
    open(`#/accessibility/${run.id}`);
    await screen.findByText(/axe-core 4.14.1/);
    expect(screen.getByText('http://127.0.0.1:4180/a11y')).toBeTruthy();
    expect(screen.getByText(/After the final step \(step 1\)/)).toBeTruthy();
    expect(screen.getByText(/iframes not entered/)).toBeTruthy();
  });
});

describe('accessibility list page', () => {
  it('shows an empty state when nothing was scanned', async () => {
    await makeRun();
    open('#/accessibility');
    expect(
      await screen.findByRole('heading', { name: 'No accessibility scans yet' }),
    ).toBeTruthy();
    expect(screen.getByText(/1 existing run was made without a scan/)).toBeTruthy();
  });

  it('lists scanned runs with their scan status next to the journey result', async () => {
    const done = await makeRun({ results: results([rule('label')], []) });
    await makeRun({ status: 'timeout', reason: 'Took too long.' });
    await makeRun();
    open('#/accessibility');
    await screen.findByText('Scan completed');
    expect(screen.getByText('Scan timed out')).toBeTruthy();
    // The completed scan shows its own findings in labelled units; a scan that timed out shows none.
    const cards = screen.getAllByRole('listitem').filter((li) => li.querySelector('dl'));
    const completed = cards.find((li) => li.textContent?.includes('Scan completed'));
    expect(completed?.textContent).toMatch(/Rules with violations1\s*1 node entry/);
    const timedOut = cards.find((li) => li.textContent?.includes('Scan timed out'));
    expect(timedOut?.textContent).toContain('No result recorded');
    expect(screen.getByText('Took too long.')).toBeTruthy();
    expect(screen.getByText(/1 other run was not scanned/)).toBeTruthy();
    // "View findings" and "Open run" are different destinations.
    const findings = screen
      .getAllByRole('link', { name: /View findings/ })
      .find((a) => a.getAttribute('href') === `#/accessibility/${done.id}`);
    expect(findings).toBeTruthy();
    const openRun = screen
      .getAllByRole('link', { name: /Open the run/ })
      .find((a) => a.getAttribute('href') === `#/runs/${done.id}`);
    expect(openRun).toBeTruthy();
  });

  it('is reachable from the sidebar and no longer a placeholder', async () => {
    open('#/accessibility');
    await screen.findByRole('heading', { name: 'No accessibility scans yet' });
    expect(screen.queryByText(/Roadmap: Day 7/)).toBeNull();
  });
});

describe('starting a run', () => {
  it('has an unticked "Include accessibility scan" checkbox, and only sends the option when it is ticked', async () => {
    // A service that approves the demo origin, so the controls are enabled. The POST to /api/runs
    // is intercepted (and refused with a stub answer) so no browser is started by this test.
    await api.dispose();
    api = await startTestApi({ approvedOrigins: ['http://127.0.0.1:4180'] });
    store = new JsonStore({ filePath: api.filePath });
    const bodies: unknown[] = [];
    const forwarded = globalThis.fetch;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/api/runs') && init?.method === 'POST') {
        bodies.push(JSON.parse(String(init.body)));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'stub', message: 'Stubbed: no run started.' },
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return forwarded(input, init);
    });
    const project = await store.createProject({
      name: 'P',
      baseUrl: 'http://127.0.0.1:4180',
    });
    await store.createJourney({
      projectId: project.id,
      name: 'J',
      viewport: 'desktop',
      steps: [{ type: 'navigate', path: '/' }],
    });
    open('#/journeys');
    const box = (await screen.findByLabelText(
      'Include accessibility scan',
    )) as HTMLInputElement;
    expect(box.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Run journey J' }));
    await screen.findByText('Stubbed: no run started.');
    expect(bodies).toEqual([{ journeyId: expect.any(String) }]);

    fireEvent.click(box);
    expect(box.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Run journey J' }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual({ journeyId: expect.any(String), accessibility: true });
  });
});

import { describe, expect, it } from 'vitest';
import type { RunSummary } from '../../../shared/types.ts';
import {
  attentionItems,
  missingEvidence,
  plural,
  scanCell,
  shortId,
} from './overviewModel';

function run(over: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'a4a7634f-6546-4bf0-a2ee-0e73c32af154',
    projectId: 'p',
    journeyId: 'j',
    projectName: 'Demo',
    journeyName: 'Start task',
    viewport: 'desktop',
    status: 'passed',
    startedAt: '2026-12-17T14:48:00.000Z',
    stepCount: 3,
    passedSteps: 3,
    evidence: { status: 'complete', captured: 3, expected: 3 },
    ...over,
  } as RunSummary;
}

describe('overview model', () => {
  it('uses singular and plural correctly', () => {
    expect(plural(1, 'rule')).toBe('1 rule');
    expect(plural(2, 'rule')).toBe('2 rules');
    expect(plural(0, 'run')).toBe('0 runs');
  });

  it('shortens a run id to eight characters', () => {
    expect(shortId('a4a7634f-6546-4bf0-a2ee-0e73c32af154')).toBe('a4a7634f');
  });

  it('keeps the scan state separate from the journey result', () => {
    expect(scanCell(run()).kind).toBe('not-requested');
    const scanned = run({
      accessibility: {
        scanId: 's',
        status: 'completed',
        counts: { violationRules: 1 } as never,
      },
    });
    expect(scanCell(scanned)).toMatchObject({
      kind: 'findings',
      detail: '1 rule with violations',
    });
    // The run still passed: the scan did not change it.
    expect(scanned.status).toBe('passed');
    const failedScan = run({ accessibility: { scanId: 's', status: 'error' } });
    expect(scanCell(failedScan)).toEqual({ kind: 'problem', label: 'Scan failed' });
  });

  it('only reports missing screenshots when some are missing', () => {
    expect(missingEvidence(run())).toBeUndefined();
    expect(
      missingEvidence(
        run({ evidence: { status: 'incomplete', captured: 1, expected: 3 } }),
      ),
    ).toBe('Screenshots incomplete (1 of 3)');
  });

  it('lists attention items per category and never sums them', () => {
    expect(attentionItems([run()])).toEqual([]);
    const items = attentionItems([
      run({ id: 'f1', status: 'failed', failedStep: 2 }),
      run({ id: 'e1', evidence: { status: 'incomplete', captured: 1, expected: 3 } }),
      run({
        id: 's1',
        accessibility: {
          scanId: 's',
          status: 'completed',
          counts: { violationRules: 2 } as never,
        },
      }),
    ]);
    expect(items.map((i) => i.key)).toEqual([
      'not-passed',
      'missing-evidence',
      'findings',
    ]);
    expect(items[0]?.text).toContain('1 run did not pass');
    expect(items[0]?.text).toContain('step 2');
    expect(items[2]?.text).toContain('2 rules with violations');
  });
});

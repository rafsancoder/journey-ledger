import { describe, expect, it } from 'vitest';
import { demoFindings, demoJourneys } from './demoData';
import { summarise } from './summarise';
import type { DemoFinding, DemoJourney } from './types';

const journey = (id: string, latestStatus: DemoJourney['latestStatus']): DemoJourney => ({
  id,
  name: id,
  project: 'p',
  latestStatus,
});

const finding = (id: string, status: DemoFinding['status']): DemoFinding => ({
  id,
  title: id,
  severity: 'minor',
  page: '/',
  status,
});

describe('summarise', () => {
  it('returns zeros for empty input', () => {
    expect(summarise([], [])).toEqual({
      totalJourneys: 0,
      passedJourneys: 0,
      failedJourneys: 0,
      notRunJourneys: 0,
      accessibilityFindings: 0,
    });
  });

  it('counts each status separately and keeps total = passed + failed + not-run', () => {
    const totals = summarise(
      [
        journey('a', 'passed'),
        journey('b', 'passed'),
        journey('c', 'failed'),
        journey('d', 'not-run'),
      ],
      [],
    );
    expect(totals).toMatchObject({
      totalJourneys: 4,
      passedJourneys: 2,
      failedJourneys: 1,
      notRunJourneys: 1,
    });
  });

  it('does not count resolved findings as accessibility findings', () => {
    const totals = summarise(
      [],
      [finding('a', 'open'), finding('b', 'in-review'), finding('c', 'resolved')],
    );
    expect(totals.accessibilityFindings).toBe(2);
  });

  it('is consistent for the demo data', () => {
    const t = summarise(demoJourneys, demoFindings);
    expect(t.passedJourneys + t.failedJourneys + t.notRunJourneys).toBe(t.totalJourneys);
  });
});

import { describe, expect, it } from 'vitest';
import type { Project, RunnerInfo, RunSummary } from '../../../shared/types.ts';
import { resolveLocation } from '../../app/routes';
import { shortId } from '../../components/ShortId';
import { runMatches } from './RunsPage';
import { blockedTarget, runDisabledReason } from './runTarget';

const run = {
  id: 'abcd1234-0000',
  journeyName: 'Checkout',
  projectName: 'Shop',
} as RunSummary;
const project = { id: 'p1', name: 'Shop', baseUrl: 'http://localhost:3000' } as Project;
const runner = (origins: string[]) => ({ approvedOrigins: origins }) as RunnerInfo;

describe('run search', () => {
  it('matches journey, project or any part of the id, ignoring case', () => {
    expect(runMatches(run, '')).toBe(true);
    expect(runMatches(run, 'checkout')).toBe(true);
    expect(runMatches(run, 'SHOP')).toBe(true);
    expect(runMatches(run, 'abcd')).toBe(true);
    expect(runMatches(run, 'zzz')).toBe(false);
  });
});

describe('target not approved', () => {
  it('is reported for a different origin, port or host, and keeps the technical sentence', () => {
    for (const approved of ['http://127.0.0.1:3000', 'http://localhost:3001']) {
      const blocked = blockedTarget(project, runner([approved]));
      expect(blocked?.origin).toBe('http://localhost:3000');
      expect(runDisabledReason(project, runner([approved]))).toMatch(
        /not an approved target/,
      );
    }
  });

  it('is absent when the exact origin is approved', () => {
    expect(blockedTarget(project, runner(['http://localhost:3000']))).toBeUndefined();
    expect(runDisabledReason(project, runner(['http://localhost:3000']))).toBeUndefined();
  });
});

describe('short ids and the project filter route', () => {
  it('shortens to a fixed length without changing the full id', () => {
    expect(shortId('abcd1234-0000')).toHaveLength(8);
    expect(shortId('abcd1234-0000')).toBe('abcd1234');
  });

  it('accepts a valid project query on the journeys list and nothing else', () => {
    expect(resolveLocation('#/journeys?project=p-1')?.route.id).toBe('journeys');
    expect(resolveLocation('#/journeys?project=')?.route.id).toBeUndefined();
    expect(resolveLocation('#/projects?project=p-1')).toBeUndefined();
  });
});

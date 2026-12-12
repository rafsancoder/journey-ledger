import { describe, expect, it } from 'vitest';
import { ROUTES, hrefFor, routeFromHash } from './routes';

describe('routeFromHash', () => {
  it.each(['', '#', '#/', '/'])('treats %j as the overview', (hash) => {
    expect(routeFromHash(hash)?.id).toBe('overview');
  });

  it('resolves a known route, with or without a trailing slash', () => {
    expect(routeFromHash('#/projects')?.id).toBe('projects');
    expect(routeFromHash('#/projects/')?.id).toBe('projects');
  });

  it('returns undefined for unknown paths instead of guessing', () => {
    expect(routeFromHash('#/nope')).toBeUndefined();
    expect(routeFromHash('#/projects/123')).toBeUndefined();
    expect(routeFromHash('#main-content')).toBeUndefined();
  });
});

describe('ROUTES', () => {
  it('has unique ids and paths, and every nav link resolves to its own route', () => {
    expect(new Set(ROUTES.map((r) => r.id)).size).toBe(ROUTES.length);
    expect(new Set(ROUTES.map((r) => r.path)).size).toBe(ROUTES.length);
    for (const route of ROUTES) {
      expect(routeFromHash(hrefFor(route))).toBe(route);
    }
  });

  it('lists the eight required sections in order', () => {
    expect(ROUTES.map((r) => r.label)).toEqual([
      'Overview',
      'Projects',
      'Test Journeys',
      'Test Runs',
      'Visual Changes',
      'Accessibility',
      'Reports',
      'Settings',
    ]);
  });

  it('gives every non-overview route a roadmap note', () => {
    for (const route of ROUTES.filter((r) => r.id !== 'overview')) {
      expect(route.plannedFor).toBeTruthy();
    }
  });
});

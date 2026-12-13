import { describe, expect, it } from 'vitest';
import { ROUTES, hrefFor, resolveLocation } from './routes';

describe('resolveLocation', () => {
  it.each(['', '#', '#/', '/'])('treats %j as the overview list', (hash) => {
    expect(resolveLocation(hash)).toMatchObject({
      route: { id: 'overview' },
      view: { kind: 'list' },
    });
  });

  it('resolves a section list, with or without a trailing slash', () => {
    expect(resolveLocation('#/projects')?.route.id).toBe('projects');
    expect(resolveLocation('#/projects/')?.route.id).toBe('projects');
  });

  it('resolves the new and edit views of sections that manage records', () => {
    expect(resolveLocation('#/projects/new')).toMatchObject({
      route: { id: 'projects' },
      view: { kind: 'new' },
      title: 'New project',
    });
    expect(resolveLocation('#/journeys/3f2a-9c')).toMatchObject({
      route: { id: 'journeys' },
      view: { kind: 'edit', id: '3f2a-9c' },
      title: 'Edit journey',
    });
  });

  it('returns undefined for anything else instead of guessing', () => {
    expect(resolveLocation('#/nope')).toBeUndefined();
    expect(resolveLocation('#/runs/new')).toBeUndefined(); // not built: no create/edit views
    expect(resolveLocation('#/projects/a/b')).toBeUndefined();
    expect(resolveLocation('#/projects/has space')).toBeUndefined();
    expect(resolveLocation('#/projects/<script>')).toBeUndefined();
    expect(resolveLocation('#main-content')).toBeUndefined();
    expect(resolveLocation(`#/projects/${'a'.repeat(65)}`)).toBeUndefined();
  });
});

describe('ROUTES', () => {
  it('has unique ids and paths, and every nav link resolves to its own route', () => {
    expect(new Set(ROUTES.map((r) => r.id)).size).toBe(ROUTES.length);
    expect(new Set(ROUTES.map((r) => r.path)).size).toBe(ROUTES.length);
    for (const route of ROUTES) {
      expect(resolveLocation(hrefFor(route))?.route).toBe(route);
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

  it('gives every section that is not built a roadmap note, and no built section one', () => {
    for (const route of ROUTES) {
      const built = route.id === 'overview' || route.noun !== undefined;
      expect(Boolean(route.plannedFor)).toBe(!built);
    }
  });
});

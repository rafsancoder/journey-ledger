import { describe, expect, it } from 'vitest';
import { ROUTES, compareHref, hrefFor, resolveLocation } from './routes';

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

  it('resolves a run id to a read-only detail view, and never a create or edit view', () => {
    const detail = resolveLocation('#/runs/3f2a-9c');
    expect(detail?.route.id).toBe('runs');
    expect(detail?.view).toEqual({ kind: 'detail', id: '3f2a-9c' });
    expect(detail?.title).toBe('Run details');
    expect(resolveLocation('#/runs/new')).toBeUndefined();
    expect(resolveLocation('#/runs/has space')).toBeUndefined();
    expect(resolveLocation('#/runs')?.view).toEqual({ kind: 'list' });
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

  it('lists the eight sections in order (Settings is left out of the sidebar)', () => {
    expect(ROUTES.map((r) => r.label)).toEqual([
      'Overview',
      'Projects',
      'Journeys',
      'Runs',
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

describe('compare-runs location', () => {
  it('reads the two run ids from the query and keeps them as written', () => {
    expect(resolveLocation('#/runs/compare?a=run-1&b=run-2')).toMatchObject({
      route: { id: 'runs' },
      view: { kind: 'compare', a: 'run-1', b: 'run-2', invalid: [] },
      title: 'Compare runs',
    });
    expect(resolveLocation('#/runs/compare')?.view).toEqual({
      kind: 'compare',
      a: null,
      b: null,
      invalid: [],
    });
    expect(resolveLocation('#/runs/compare?a=only-a')?.view).toMatchObject({
      a: 'only-a',
      b: null,
    });
  });

  it('flags an invalid id instead of using or dropping it silently', () => {
    expect(resolveLocation('#/runs/compare?a=<script>&b=ok')?.view).toEqual({
      kind: 'compare',
      a: null,
      b: 'ok',
      invalid: ['a'],
    });
    expect(
      resolveLocation(`#/runs/compare?a=${'x'.repeat(65)}&b=%2e%2e`)?.view,
    ).toMatchObject({ invalid: ['a', 'b'] });
  });

  it('builds the link back from the same two ids, and a query is not accepted elsewhere', () => {
    expect(compareHref('a1', 'b2')).toBe('#/runs/compare?a=a1&b=b2');
    expect(compareHref()).toBe('#/runs/compare');
    expect(resolveLocation('#/runs/abc?x=1')).toBeUndefined();
    expect(resolveLocation('#/projects?x=1')).toBeUndefined();
  });
});

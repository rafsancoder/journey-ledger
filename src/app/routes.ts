import type { IconName } from '../components/Icon';

export type RouteId =
  | 'overview'
  | 'projects'
  | 'journeys'
  | 'runs'
  | 'visual-changes'
  | 'accessibility'
  | 'reports'
  | 'settings';

export interface RouteDef {
  id: RouteId;
  /** Path as written after the `#`, e.g. `/projects`. Overview is `/`. */
  path: string;
  /** Sidebar label. */
  label: string;
  /** Page title shown in the header and `document.title`. */
  title: string;
  icon: IconName;
  /** Sections with create/edit pages name the thing they manage, e.g. `project`. */
  noun?: string;
  /** For sections that are not built yet: where the roadmap places them. */
  plannedFor?: string;
}

/** Single source of truth for navigation: the sidebar and the router both read this. */
export const ROUTES: readonly RouteDef[] = [
  { id: 'overview', path: '/', label: 'Overview', title: 'Overview', icon: 'overview' },
  {
    id: 'projects',
    path: '/projects',
    label: 'Projects',
    title: 'Projects',
    icon: 'projects',
    noun: 'project',
  },
  {
    id: 'journeys',
    path: '/journeys',
    label: 'Test Journeys',
    title: 'Test Journeys',
    icon: 'journeys',
    noun: 'journey',
  },
  {
    id: 'runs',
    path: '/runs',
    label: 'Test Runs',
    title: 'Test Runs',
    icon: 'runs',
    noun: 'run',
  },
  {
    id: 'visual-changes',
    path: '/visual-changes',
    label: 'Visual Changes',
    title: 'Visual Changes',
    icon: 'visual',
    noun: 'comparison',
  },
  {
    id: 'accessibility',
    path: '/accessibility',
    label: 'Accessibility',
    title: 'Accessibility',
    icon: 'accessibility',
    noun: 'scan',
  },
  {
    id: 'reports',
    path: '/reports',
    label: 'Reports',
    title: 'Reports',
    icon: 'reports',
    noun: 'report',
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'Settings',
    title: 'Settings',
    icon: 'settings',
    plannedFor: 'Not yet scheduled in the roadmap.',
  },
];

/** Link target for a route, for use in `href`. */
export function hrefFor(route: RouteDef): string {
  return `#${route.path}`;
}

/** What a section is showing: its list, the "new" form, or the edit form for one record. */
export type View =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'edit'; id: string }
  /** A saved record that is viewed, not edited (a run result). */
  | { kind: 'detail'; id: string };

export interface AppLocation {
  route: RouteDef;
  view: View;
  /** Header text and `document.title`, e.g. "Edit project". */
  title: string;
}

const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Map `window.location.hash` to a location. Accepts `""`, `"#"`, `"#/"` (overview),
 * `"#/projects"`, and, for sections that manage records, `"#/projects/new"` and
 * `"#/projects/<id>"`. Returns `undefined` for anything else so the shell shows an explicit
 * "not found" page instead of silently guessing.
 */
export function resolveLocation(hash: string): AppLocation | undefined {
  const withoutHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const trimmed = withoutHash.replace(/\/+$/, '');
  const path = trimmed === '' ? '/' : trimmed;

  const exact = ROUTES.find((route) => route.path === path);
  if (exact) return { route: exact, view: { kind: 'list' }, title: exact.title };

  const match = /^(\/[a-z-]+)\/([^/]+)$/.exec(path);
  if (!match) return undefined;
  const route = ROUTES.find((r) => r.path === match[1] && r.noun !== undefined);
  const segment = match[2];
  if (!route?.noun || segment === undefined) return undefined;
  if (route.id === 'visual-changes') {
    // A saved comparison is viewed, never edited or created from a form.
    if (!RECORD_ID.test(segment) || segment === 'new') return undefined;
    return { route, view: { kind: 'detail', id: segment }, title: 'Comparison details' };
  }
  if (route.id === 'accessibility') {
    // A scan belongs to a run and is viewed by that run's id; it is never edited or created here.
    if (!RECORD_ID.test(segment) || segment === 'new') return undefined;
    return {
      route,
      view: { kind: 'detail', id: segment },
      title: 'Accessibility findings',
    };
  }
  if (route.id === 'reports') {
    // A report is generated from a run and then only viewed; there is no form and no editing.
    if (!RECORD_ID.test(segment) || segment === 'new') return undefined;
    return { route, view: { kind: 'detail', id: segment }, title: 'Evidence report' };
  }
  if (route.id === 'runs') {
    // Runs are created by pressing Run journey, never by a form, and are not edited.
    if (!RECORD_ID.test(segment) || segment === 'new') return undefined;
    return { route, view: { kind: 'detail', id: segment }, title: 'Run details' };
  }
  if (segment === 'new') {
    return { route, view: { kind: 'new' }, title: `New ${route.noun}` };
  }
  if (!RECORD_ID.test(segment)) return undefined;
  return { route, view: { kind: 'edit', id: segment }, title: `Edit ${route.noun}` };
}

export const OVERVIEW_ROUTE: RouteDef = ROUTES[0] as RouteDef;

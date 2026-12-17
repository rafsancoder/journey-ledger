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
  /** `false` keeps the route working for old links but leaves it out of the sidebar. */
  nav?: boolean;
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
    label: 'Journeys',
    title: 'Journeys',
    icon: 'journeys',
    noun: 'journey',
  },
  {
    id: 'runs',
    path: '/runs',
    label: 'Runs',
    title: 'Runs',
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
    nav: false,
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
  | { kind: 'detail'; id: string }
  /**
   * Two saved runs of one journey, read-only (`#/runs/compare?a=<id>&b=<id>`). `a` and `b` are
   * the ids exactly as written in the link; `invalid` names a parameter that is present but is
   * not a valid run id, so the page can say so instead of guessing.
   */
  | { kind: 'compare'; a: string | null; b: string | null; invalid: ('a' | 'b')[] };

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
  const queryAt = withoutHash.indexOf('?');
  const query = queryAt >= 0 ? withoutHash.slice(queryAt + 1) : null;
  const trimmed = (queryAt >= 0 ? withoutHash.slice(0, queryAt) : withoutHash).replace(
    /\/+$/,
    '',
  );
  const path = trimmed === '' ? '/' : trimmed;

  if (path === '/runs/compare') {
    const runsRoute = ROUTES.find((r) => r.id === 'runs') as RouteDef;
    const params = new URLSearchParams(query ?? '');
    const read = (name: 'a' | 'b') => params.get(name);
    const invalid: ('a' | 'b')[] = [];
    const pick = (name: 'a' | 'b'): string | null => {
      const value = read(name);
      if (value === null || value === '') return null;
      if (!RECORD_ID.test(value)) {
        invalid.push(name);
        return null;
      }
      return value;
    };
    const a = pick('a');
    const b = pick('b');
    return {
      route: runsRoute,
      view: { kind: 'compare', a, b, invalid },
      title: 'Compare runs',
    };
  }
  // The journeys list may be filtered by project (`#/journeys?project=<id>`). Anywhere else, other than
  // the compare page, a "?" is not a page we know.
  if (path === '/journeys' && query !== null) {
    const project = new URLSearchParams(query).get('project');
    if (project === null || !RECORD_ID.test(project)) return undefined;
    const journeysRoute = ROUTES.find((r) => r.id === 'journeys') as RouteDef;
    return { route: journeysRoute, view: { kind: 'list' }, title: journeysRoute.title };
  }
  if (query !== null) return undefined;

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

/** The address of the compare page, with the selected run ids when given. */
export function compareHref(a?: string | null, b?: string | null): string {
  const params = new URLSearchParams();
  if (a) params.set('a', a);
  if (b) params.set('b', b);
  const query = params.toString();
  return `#/runs/compare${query ? `?${query}` : ''}`;
}

export const OVERVIEW_ROUTE: RouteDef = ROUTES[0] as RouteDef;

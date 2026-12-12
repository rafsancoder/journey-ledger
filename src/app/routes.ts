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
  /** For routes without a Day 2 interface: where the roadmap places the feature. */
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
    plannedFor: 'Roadmap: Day 3 (local project and journey definitions).',
  },
  {
    id: 'journeys',
    path: '/journeys',
    label: 'Test Journeys',
    title: 'Test Journeys',
    icon: 'journeys',
    plannedFor: 'Roadmap: Day 3 (local project and journey definitions).',
  },
  {
    id: 'runs',
    path: '/runs',
    label: 'Test Runs',
    title: 'Test Runs',
    icon: 'runs',
    plannedFor: 'Roadmap: Day 4 (Playwright execution of supported steps).',
  },
  {
    id: 'visual-changes',
    path: '/visual-changes',
    label: 'Visual Changes',
    title: 'Visual Changes',
    icon: 'visual',
    plannedFor: 'Roadmap: Day 6 (baseline approval and comparison).',
  },
  {
    id: 'accessibility',
    path: '/accessibility',
    label: 'Accessibility',
    title: 'Accessibility',
    icon: 'accessibility',
    plannedFor: 'Roadmap: Day 7 (axe-core accessibility scanning).',
  },
  {
    id: 'reports',
    path: '/reports',
    label: 'Reports',
    title: 'Reports',
    icon: 'reports',
    plannedFor: 'Roadmap: Day 8 (local HTML and Markdown reports).',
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

/**
 * Map `window.location.hash` to a route. Accepts `""`, `"#"`, `"#/"` (overview) and
 * `"#/projects"` or `"#/projects/"`. Returns `undefined` for anything else so the shell
 * can show an explicit "not found" page instead of silently guessing.
 */
export function routeFromHash(hash: string): RouteDef | undefined {
  const withoutHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const trimmed = withoutHash.replace(/\/+$/, '');
  const path = trimmed === '' ? '/' : trimmed;
  return ROUTES.find((route) => route.path === path);
}

export const OVERVIEW_ROUTE: RouteDef = ROUTES[0] as RouteDef;

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { resolveLocation, type AppLocation } from './routes';
import { useHash } from './useHash';

const DESKTOP_QUERY = '(min-width: 1024px)'; // Tailwind `lg`

interface AppShellProps {
  /** Receives the resolved location (or `undefined` for an unknown hash) and renders the page. */
  children: (location: AppLocation | undefined) => ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const hash = useHash();
  const location = resolveLocation(hash);
  const route = location?.route;
  const pageTitle = location?.title ?? 'Page not found';
  // Changes whenever the visible page changes (including list -> new -> edit), so focus
  // moves to the new heading each time.
  const routeKey = location
    ? `${location.route.id}:${location.view.kind}:${location.view.kind === 'edit' ? location.view.id : ''}`
    : `unknown:${hash}`;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusToMenu = useRef(false);

  // Keep the tab title in step with the page.
  useEffect(() => {
    document.title = `${pageTitle} · JourneyLedger`;
  }, [pageTitle]);

  // After a route change, move focus to the new page heading. Skipped on first load so the
  // page does not steal focus from the browser's own address bar / start position.
  const previousRouteKey = useRef(routeKey);
  useEffect(() => {
    if (previousRouteKey.current !== routeKey) {
      previousRouteKey.current = routeKey;
      titleRef.current?.focus();
    }
  }, [routeKey]);

  // Drawer focus management: into the drawer when it opens, back to the menu button when
  // it is dismissed. (Done in an effect because the page is `inert` until the commit.)
  useEffect(() => {
    if (drawerOpen) {
      closeButtonRef.current?.focus();
    } else if (restoreFocusToMenu.current) {
      restoreFocusToMenu.current = false;
      menuButtonRef.current?.focus();
    }
  }, [drawerOpen]);

  // Escape closes the drawer.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        restoreFocusToMenu.current = true;
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // If the window grows to desktop width while the drawer is open, close it.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const dismissDrawer = useCallback(() => {
    restoreFocusToMenu.current = true;
    setDrawerOpen(false);
  }, []);

  const navigateAndClose = useCallback(() => setDrawerOpen(false), []);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      {/* A same-page hash link would collide with the hash router, so focus is moved by script. */}
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 text-sm font-semibold text-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>

      <Sidebar
        currentRoute={route}
        open={drawerOpen}
        closeButtonRef={closeButtonRef}
        onNavigate={navigateAndClose}
        onDismiss={dismissDrawer}
      />

      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={dismissDrawer}
          className="fixed inset-0 z-30 bg-ink/40 lg:hidden"
        />
      ) : null}

      {/* `inert` keeps keyboard focus and screen readers inside the open drawer. */}
      <div className="flex min-w-0 flex-col" inert={drawerOpen}>
        <Header
          pageTitle={pageTitle}
          drawerOpen={drawerOpen}
          menuButtonRef={menuButtonRef}
          titleRef={titleRef}
          onOpenMenu={() => setDrawerOpen(true)}
        />
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          {children(location)}
        </main>
      </div>
    </div>
  );
}

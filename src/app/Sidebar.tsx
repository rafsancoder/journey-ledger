import type { RefObject } from 'react';
import { Icon } from '../components/Icon';
import { ROUTES, hrefFor, type RouteDef } from './routes';

interface SidebarProps {
  /** `undefined` when the current hash matches no route (the "not found" page). */
  currentRoute: RouteDef | undefined;
  /** Mobile drawer state. On large screens the sidebar is always visible. */
  open: boolean;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  /** Called after a link is chosen; the page itself then takes focus. */
  onNavigate: () => void;
  /** Called when the user dismisses the drawer without navigating. */
  onDismiss: () => void;
}

export function Sidebar({
  currentRoute,
  open,
  closeButtonRef,
  onNavigate,
  onDismiss,
}: SidebarProps) {
  // Below `lg` the sidebar is an off-canvas drawer. `invisible` removes it from the tab
  // order and the accessibility tree while closed; `lg:visible` restores it on desktop.
  const stateClasses = open
    ? 'translate-x-0'
    : 'max-lg:invisible max-lg:-translate-x-full';

  return (
    <aside
      id="primary-navigation"
      className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface transition-transform lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none lg:translate-x-0 ${stateClasses}`}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <span className="flex items-center gap-2.5 text-base font-semibold">
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-control bg-linear-to-br from-brand-blue via-brand-pink to-brand-coral text-sm font-bold text-ink"
          >
            JL
          </span>
          JourneyLedger
        </span>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onDismiss}
          aria-label="Close navigation menu"
          className="inline-flex size-11 items-center justify-center rounded-control text-muted hover:bg-canvas hover:text-ink lg:hidden"
        >
          <Icon name="close" />
        </button>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {ROUTES.filter((route) => route.nav !== false).map((route) => {
            const isCurrent = currentRoute?.id === route.id;
            return (
              <li key={route.id}>
                <a
                  href={hrefFor(route)}
                  onClick={onNavigate}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium ${
                    isCurrent
                      ? 'bg-accent-soft text-accent'
                      : 'text-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  <Icon name={route.icon} />
                  {route.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <a
        href="#/welcome"
        onClick={onNavigate}
        className="mx-3 mb-2 flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium text-muted hover:bg-canvas hover:text-ink"
      >
        <Icon name="info" />
        Welcome and demo video
      </a>
      <div className="shrink-0 border-t border-border px-4 py-3 text-xs text-muted">
        <p className="flex items-center gap-2 font-medium text-ink">
          <span aria-hidden="true" className="size-2 rounded-full bg-pass" />
          Local workspace
        </p>
        <details className="mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-accent underline-offset-2 hover:underline">
            About data storage
          </summary>
          <p className="mt-1.5">
            Projects, journeys, run results, screenshots, baselines, accessibility scans
            and reports are saved in this computer's data folder. Nothing is uploaded.
          </p>
        </details>
      </div>
    </aside>
  );
}

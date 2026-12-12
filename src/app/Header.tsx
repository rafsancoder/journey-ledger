import type { RefObject } from 'react';
import { DemoBadge } from '../components/DemoBadge';
import { Icon } from '../components/Icon';

interface HeaderProps {
  pageTitle: string;
  drawerOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onOpenMenu: () => void;
}

/**
 * Top bar. It owns the page's single `<h1>`, which also receives focus after navigation
 * so keyboard and screen-reader users land on the new page rather than on the old link.
 */
export function Header({
  pageTitle,
  drawerOpen,
  menuButtonRef,
  titleRef,
  onOpenMenu,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation menu"
        aria-expanded={drawerOpen}
        aria-controls="primary-navigation"
        className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink hover:bg-canvas lg:hidden"
      >
        <Icon name="menu" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">JourneyLedger</p>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="truncate text-lg leading-tight font-semibold"
        >
          {pageTitle}
        </h1>
      </div>

      <DemoBadge label="Demo data" />
    </header>
  );
}

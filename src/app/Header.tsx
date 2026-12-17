import type { RefObject } from 'react';
import { Icon } from '../components/Icon';

interface HeaderProps {
  pageTitle: string;
  drawerOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onOpenMenu: () => void;
}

/**
 * Page heading bar. It owns the page's single `<h1>`, which also receives focus after navigation
 * so keyboard and screen-reader users land on the new page rather than on the old link. Its inner
 * box has the same width and padding as `<main>`, so the heading lines up with the content below.
 */
export function Header({
  pageTitle,
  drawerOpen,
  menuButtonRef,
  titleRef,
  onOpenMenu,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-canvas/85 backdrop-blur lg:static lg:border-b-0 lg:bg-transparent lg:backdrop-blur-none">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8 lg:pt-8 lg:pb-0">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          aria-controls="primary-navigation"
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink hover:bg-surface lg:hidden"
        >
          <Icon name="menu" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted lg:hidden">JourneyLedger</p>
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="truncate text-xl leading-tight font-semibold lg:text-page"
          >
            {pageTitle}
          </h1>
        </div>
      </div>
    </header>
  );
}

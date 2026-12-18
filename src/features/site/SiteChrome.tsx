import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEMO_HASH } from './pages';
import { LINKS } from '../landing/media';
import { pillDark } from '../landing/ui';
import { SITE_PAGES, type SitePage } from './pages';

const navLink =
  'inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium text-muted hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:shadow-card';

/** Shared header, mobile menu and footer of every public page. */
export function SiteChrome({
  current,
  children,
}: {
  current: SitePage;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const items = SITE_PAGES.map((page) => (
    <a
      key={page.id}
      href={page.hash}
      aria-current={page.id === current.id ? 'page' : undefined}
      onClick={() => setMenuOpen(false)}
      className={navLink}
    >
      {page.label}
    </a>
  ));

  return (
    <div className="lp-root min-h-screen bg-canvas text-ink">
      <a
        href="#/"
        onClick={(event) => {
          event.preventDefault();
          (
            document.getElementById('lp-main') ?? document.getElementById('site-main')
          )?.focus();
        }}
        className="sr-only z-50 rounded-full bg-surface px-4 py-2 text-sm font-semibold text-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-border/70 bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <a
            href="#/"
            className="flex items-center gap-2.5 text-[17px] font-semibold whitespace-nowrap"
            aria-label="JourneyLedger, home"
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-[10px] bg-linear-to-br from-brand-blue via-brand-pink to-brand-coral text-sm font-bold"
            >
              JL
            </span>
            JourneyLedger
          </a>
          <nav aria-label="Pages" className="hidden items-center gap-1 lg:flex">
            {items}
          </nav>
          <div className="flex items-center gap-2">
            <a href={DEMO_HASH} className={`${pillDark} max-xl:hidden !min-h-11`}>
              Watch the demo
            </a>
            <button
              ref={menuButton}
              type="button"
              aria-expanded={menuOpen}
              aria-controls="site-mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border-strong bg-surface lg:hidden"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {menuOpen ? (
                  <path d="M6 6l12 12M18 6 6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
        {menuOpen ? (
          <nav
            id="site-mobile-menu"
            aria-label="Pages menu"
            className="flex flex-col border-t border-border bg-canvas px-5 py-3 lg:hidden"
          >
            {items}
          </nav>
        ) : null}
      </header>

      {children}

      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-10 text-sm text-muted sm:px-8 md:grid-cols-[1.5fr_1fr]">
          <div>
            <p className="text-base font-semibold text-ink">JourneyLedger</p>
            <p className="mt-2 max-w-md leading-relaxed">
              Local-first visual QA and journey evidence. Projects, screenshots and
              reports stay on your own computer.
            </p>
          </div>
          <nav aria-label="Footer pages">
            <p className="text-base font-semibold text-ink">Pages</p>
            <ul className="mt-1 flex flex-wrap gap-x-5">
              {SITE_PAGES.map((page) => (
                <li key={page.id}>
                  <a
                    href={page.hash}
                    className="inline-flex min-h-11 items-center underline"
                  >
                    {page.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={LINKS.repository}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-11 items-center underline"
                >
                  Source code
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}

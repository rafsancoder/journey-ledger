import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DemoVideo, type DemoVideoHandle } from './DemoVideo';
import { HeroScene } from './HeroScene';
import { CHECKS, GALLERY, isPublicSite, LINKS } from './media';
import { pillDark, pillLight } from './ui';
import './landing.css';

const NAV = [
  { id: 'features', label: 'Features' },
  { id: 'checks', label: 'What it checks' },
  { id: 'screens', label: 'Screens' },
  { id: 'how', label: 'How it works' },
  { id: 'demo', label: 'Demo' },
] as const;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Scrolls inside the page without touching the URL hash (the hash is the app's router). */
function scrollToSection(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const heading = el.querySelector<HTMLElement>('h2');
  heading?.focus({ preventScroll: true });
}

function SectionHeading({
  id,
  eyebrow,
  children,
}: {
  id: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold tracking-wide text-muted uppercase">
        {eyebrow}
      </p>
      <h2
        id={`${id}-heading`}
        tabIndex={-1}
        className="mt-3 text-[clamp(1.9rem,4vw,2.9rem)] leading-[1.1] font-semibold tracking-tight outline-none"
      >
        {children}
      </h2>
    </div>
  );
}

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure
      className="overflow-hidden rounded-card border border-border bg-canvas"
      aria-label={label}
    >
      <div aria-hidden="true">{children}</div>
    </figure>
  );
}

const STEPS = [
  {
    n: 1,
    title: 'Define your journey',
    text: 'Save a short list of steps for a page on your own computer: open an address, click an element, check some text. Choose a desktop or mobile-sized window.',
    visual: (
      <ul className="space-y-2 p-4 text-[13px]">
        {[
          ['Navigate', '/'],
          ['Click', '[data-testid="start-button"]'],
          ['Assert text', '“Task complete”'],
        ].map(([a, b], i) => (
          <li
            key={a}
            className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2"
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-white">
              {i + 1}
            </span>
            <span className="font-semibold">{a}</span>
            <span className="truncate text-muted">{b}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    n: 2,
    title: 'Run and inspect the evidence',
    text: 'JourneyLedger runs the steps in headless Chromium. Every step is recorded as passed, failed or skipped, with a screenshot saved for it.',
    visual: (
      <div className="space-y-2 p-4 text-[13px]">
        {['Navigate', 'Click', 'Assert text'].map((s) => (
          <div
            key={s}
            className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2"
          >
            <span className="font-semibold">{s}</span>
            <span className="rounded-full bg-pass-soft px-2 py-0.5 text-[11px] font-semibold text-pass">
              ✓ Passed
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: 3,
    title: 'Compare results and export a report',
    text: 'Put two saved runs of the same journey side by side, then export the pair as a report that opens in any browser with no app and no internet.',
    visual: (
      <div className="grid grid-cols-2 gap-3 p-4 text-[12px]">
        {[
          ['Run A', '#5c8dff'],
          ['Run B', '#ff6b4a'],
        ].map(([label, color]) => (
          <div key={label} className="rounded-lg border border-border bg-surface p-2.5">
            <p className="font-semibold">{label}</p>
            <div className="mt-2 h-14 rounded-md border border-border bg-canvas p-2">
              <div className="h-5 w-12 rounded" style={{ background: color }} />
            </div>
          </div>
        ))}
      </div>
    ),
  },
];

const FEATURES: { title: string; text: string; span: string; visual: ReactNode }[] = [
  {
    title: 'Saved browser journeys',
    text: 'Navigate, click and assert text, in a desktop or mobile-sized window. Move a journey between projects as a portable file.',
    span: 'lg:col-span-4',
    visual: (
      <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
        {['Navigate →', 'Click →', 'Assert text'].map((s) => (
          <span
            key={s}
            className="rounded-full border border-border bg-canvas px-3 py-1.5"
          >
            {s}
          </span>
        ))}
        <span className="rounded-full bg-accent-soft px-3 py-1.5 text-accent">
          Desktop · Mobile
        </span>
      </div>
    ),
  },
  {
    title: 'Screenshot evidence',
    text: 'One screenshot per step, kept with the run, so you can see what the page looked like.',
    span: 'lg:col-span-2',
    visual: (
      <div className="h-16 rounded-lg border border-border bg-canvas p-2">
        <div className="h-3 w-16 rounded bg-ink" />
        <div className="mt-2 h-1.5 w-24 rounded bg-border-strong" />
      </div>
    ),
  },
  {
    title: 'Compare recorded runs',
    text: 'Two saved runs of the same journey, aligned step by step with their screenshots. It shows both; it does not decide which is right.',
    span: 'lg:col-span-2',
    visual: (
      <div className="flex gap-2">
        <div className="h-14 flex-1 rounded-lg border border-border bg-canvas p-2">
          <div className="h-4 w-10 rounded bg-brand-blue" />
        </div>
        <div className="h-14 flex-1 rounded-lg border border-border bg-canvas p-2">
          <div className="h-4 w-10 rounded bg-brand-coral" />
        </div>
      </div>
    ),
  },
  {
    title: 'Accessibility findings',
    text: 'An optional automated scan of the final page. A run without a scan says “not scanned”, never “zero problems”.',
    span: 'lg:col-span-2',
    visual: (
      <div className="space-y-1.5 text-[12px]">
        <p className="rounded-md bg-sev-serious-soft px-2 py-1 font-semibold text-sev-serious">
          Serious · button-name
        </p>
        <p className="rounded-md bg-idle-soft px-2 py-1 text-idle">Not scanned</p>
      </div>
    ),
  },
  {
    title: 'Offline reports',
    text: 'HTML, Markdown and images in one ZIP. Opens without the app or a network, for one run or a pair.',
    span: 'lg:col-span-2',
    visual: (
      <div className="space-y-1.5">
        <div className="h-1.5 w-full rounded bg-border-strong" />
        <div className="h-1.5 w-5/6 rounded bg-border-strong" />
        <p className="pt-1 text-[11px] text-muted">report.zip</p>
      </div>
    ),
  },
];

export function LandingPage({ chrome = true }: { chrome?: boolean } = {}) {
  // The public copy of this page has no app behind it and no link to the private repository.
  const publicSite = isPublicSite();
  const root = useRef<HTMLDivElement | null>(null);
  const video = useRef<DemoVideoHandle | null>(null);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);
  const stage = useRef<HTMLDivElement | null>(null);
  const menuButton = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    document.title = 'JourneyLedger: turn every user journey into evidence';
    window.scrollTo(0, 0);
  }, []);

  // The scene only animates while it is on screen and the tab is visible; leaving the page removes
  // both listeners (there is nothing else to clean up: no canvas, no animation loop).
  useEffect(() => {
    const el = stage.current;
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    let io: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(
        ([entry]) => setInView(entry?.isIntersecting ?? true),
        {
          threshold: 0.05,
        },
      );
      io.observe(el);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      io?.disconnect();
    };
  }, []);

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

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setMenuOpen(false);
    scrollToSection(id);
  };
  const watch = (event: React.MouseEvent) => {
    event.preventDefault();
    setMenuOpen(false);
    scrollToSection('demo');
    video.current?.play();
  };

  const navLink =
    'inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium text-muted hover:text-ink';

  return (
    <div
      ref={root}
      data-paused={paused || reduced || !inView || tabHidden ? 'true' : 'false'}
      className="lp-root min-h-screen bg-canvas text-ink"
    >
      {chrome ? (
        <>
          <a
            href="#/welcome"
            onClick={(event) => {
              event.preventDefault();
              document.getElementById('lp-main')?.focus();
            }}
            className="sr-only z-50 rounded-full bg-surface px-4 py-2 text-sm font-semibold text-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to main content
          </a>

          <header className="sticky top-0 z-30 border-b border-border/70 bg-canvas/85 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
              <a
                href="#/welcome"
                className="flex items-center gap-2.5 text-[17px] font-semibold"
                aria-label="JourneyLedger, welcome page"
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 items-center justify-center rounded-[10px] bg-linear-to-br from-brand-blue via-brand-pink to-brand-coral text-sm font-bold"
                >
                  JL
                </span>
                JourneyLedger
              </a>
              <nav
                aria-label="Welcome page"
                className="hidden items-center gap-1 md:flex"
              >
                {NAV.map((item) => (
                  <a
                    key={item.id}
                    href="#/welcome"
                    onClick={go(item.id)}
                    className={navLink}
                  >
                    {item.label}
                  </a>
                ))}
                {publicSite ? null : (
                  <a
                    href={LINKS.docs}
                    target="_blank"
                    rel="noreferrer"
                    className={navLink}
                  >
                    Documentation
                  </a>
                )}
              </nav>
              <div className="flex items-center gap-2">
                {publicSite ? null : (
                  <a href="#/" className={`${pillDark} !min-h-11`}>
                    Open app
                  </a>
                )}
                <button
                  ref={menuButton}
                  type="button"
                  aria-expanded={menuOpen}
                  aria-controls="lp-mobile-menu"
                  aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                  onClick={() => setMenuOpen((open) => !open)}
                  className="inline-flex size-11 items-center justify-center rounded-full border border-border-strong bg-surface md:hidden"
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
                id="lp-mobile-menu"
                aria-label="Welcome page menu"
                className="border-t border-border bg-canvas px-5 py-3 md:hidden"
              >
                <ul className="flex flex-col">
                  {NAV.map((item) => (
                    <li key={item.id}>
                      <a
                        href="#/welcome"
                        onClick={go(item.id)}
                        className={`${navLink} w-full`}
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                  {publicSite ? null : (
                    <li>
                      <a
                        href={LINKS.docs}
                        target="_blank"
                        rel="noreferrer"
                        className={`${navLink} w-full`}
                      >
                        Documentation
                      </a>
                    </li>
                  )}
                </ul>
              </nav>
            ) : null}
          </header>
        </>
      ) : null}

      <main id="lp-main" tabIndex={-1} className="outline-none">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="lp-atmosphere pointer-events-none absolute inset-0"
          />
          <div className="relative mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 pt-12 pb-12 text-center sm:px-8 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6 lg:pt-14 lg:pb-16 lg:text-left">
            <div>
              <p className="lp-reveal inline-flex rounded-full border border-border bg-surface/80 px-4 py-1.5 text-sm font-medium text-muted">
                Local-first · runs on your own computer
              </p>
              <h1
                id="hero-title"
                className="lp-reveal mx-auto mt-6 max-w-4xl text-[clamp(2.4rem,7vw,4.75rem)] leading-[1.04] font-semibold tracking-tight lg:mx-0 lg:text-[clamp(3rem,4.6vw,4.25rem)]"
              >
                Turn every user journey into evidence.
              </h1>
              <p className="lp-reveal mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-muted sm:text-lg lg:mx-0 lg:max-w-xl">
                Run browser checks, review screenshots, compare saved runs, and export a
                clear report.
              </p>
              <div className="lp-reveal mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                {publicSite ? null : (
                  <a href="#/" className={pillDark}>
                    Open app
                  </a>
                )}
                <a
                  href="#/welcome"
                  onClick={watch}
                  className={publicSite ? pillDark : pillLight}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                  Watch demo
                </a>
              </div>

              <p className="lp-reveal mt-6 text-sm text-muted">
                Needs Node.js and Chromium on your own computer.{' '}
                <a
                  href="#/welcome"
                  onClick={go('start')}
                  className="font-medium text-accent underline"
                >
                  {publicSite ? 'How to try it' : 'See the setup commands'}
                </a>
              </p>
            </div>

            <div ref={stage} className="relative">
              <HeroScene
                rootRef={root}
                paused={paused || reduced || !inView || tabHidden}
                still={reduced}
              />
              {reduced ? null : (
                <div className="mt-2 flex justify-center">
                  <button
                    type="button"
                    aria-pressed={paused}
                    onClick={() => setPaused((p) => !p)}
                    className="mx-auto mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-border-strong bg-surface/90 px-4 text-sm font-medium text-ink hover:bg-surface"
                  >
                    {paused ? 'Resume motion' : 'Pause motion'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Demo */}
        <section
          id="demo"
          aria-labelledby="demo-heading"
          className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8"
        >
          <SectionHeading id="demo" eyebrow="Demo">
            See a journey become a report.
          </SectionHeading>
          <div className="mx-auto mt-10 max-w-[1040px]">
            <DemoVideo ref={video} />
          </div>
        </section>

        {/* How it works */}
        <section
          id="how"
          aria-labelledby="how-heading"
          className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8"
        >
          <SectionHeading id="how" eyebrow="How it works">
            Three steps, all on your computer.
          </SectionHeading>
          <ol className="mt-12 grid gap-6 lg:grid-cols-3">
            {STEPS.map((step) => (
              <li
                key={step.n}
                className="flex min-w-0 flex-col rounded-panel border border-border bg-surface p-5 shadow-card"
              >
                <Frame label={`Illustration for step ${step.n}`}>{step.visual}</Frame>
                <p className="mt-6 text-sm font-semibold text-muted">Step {step.n}</p>
                <h3 className="mt-1 text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8"
        >
          <SectionHeading id="features" eyebrow="Features">
            Everything the evidence needs, kept apart.
          </SectionHeading>
          <p className="mx-auto mt-4 max-w-2xl text-center text-[17px] text-muted">
            A passed journey, a missing screenshot, a visual difference and an
            accessibility finding are different things. JourneyLedger never merges them
            into one green tick.
          </p>
          <ul className="mt-12 grid gap-5 lg:grid-cols-6">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className={`flex flex-col justify-between gap-6 rounded-panel border border-border bg-surface p-6 shadow-card ${f.span}`}
              >
                <div>
                  <h3 className="text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.text}</p>
                </div>
                <div aria-hidden="true">{f.visual}</div>
              </li>
            ))}
          </ul>
        </section>

        {/* What it checks */}
        <section
          id="checks"
          aria-labelledby="checks-heading"
          className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8"
        >
          <SectionHeading id="checks" eyebrow="What it checks">
            Four results, never one green tick.
          </SectionHeading>
          <p className="mx-auto mt-4 max-w-2xl text-center text-[17px] text-muted">
            Each result answers one question and is shown on its own. A good result in one
            place says nothing about the others.
          </p>
          <dl className="mt-12 grid gap-5 md:grid-cols-2">
            {CHECKS.map((c) => (
              <div
                key={c.title}
                className="rounded-panel border border-border bg-surface p-6 shadow-card"
              >
                <dt className="text-lg font-semibold">{c.title}</dt>
                <dd className="mt-1 text-[15px] font-medium text-ink">{c.question}</dd>
                <dd className="mt-2 text-[15px] leading-relaxed text-muted">{c.text}</dd>
                <dd className="mt-3 text-[14px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">It does not say: </span>
                  {c.limit}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Screens */}
        <section
          id="screens"
          aria-labelledby="screens-heading"
          className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8"
        >
          <SectionHeading id="screens" eyebrow="Screens">
            The real interface, up close.
          </SectionHeading>
          <p className="mx-auto mt-4 max-w-2xl text-center text-[17px] text-muted">
            These are screenshots of JourneyLedger running on its own demo website. No
            real application, account or personal data.
          </p>
          <ul className="mt-12 grid gap-6 md:grid-cols-2">
            {GALLERY.map((shot) => (
              <li key={shot.id}>
                <figure className="flex h-full flex-col rounded-panel border border-border bg-surface p-4 shadow-card">
                  <a
                    href={shot.src}
                    target="_blank"
                    rel="noopener"
                    aria-label={`Open the ${shot.title} screenshot at full size`}
                    className="block overflow-hidden rounded-card border border-border"
                  >
                    <img
                      src={shot.src}
                      alt={shot.alt}
                      width={1440}
                      height={900}
                      loading="lazy"
                      decoding="async"
                      className="block h-auto w-full"
                    />
                  </a>
                  <figcaption className="mt-4 px-1 pb-1">
                    <span className="block text-base font-semibold">{shot.title}</span>
                    <span className="mt-1 block text-[15px] leading-relaxed text-muted">
                      {shot.caption}
                    </span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        {/* Closing */}
        <section
          id="start"
          aria-labelledby="start-heading"
          className="px-5 pb-20 sm:px-8"
        >
          <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-panel border border-border bg-surface px-6 py-16 text-center shadow-card sm:px-12">
            <div
              aria-hidden="true"
              className="lp-atmosphere pointer-events-none absolute inset-0 opacity-70"
            />
            <div className="relative">
              <h2
                id="start-heading"
                tabIndex={-1}
                className="mx-auto max-w-2xl text-[clamp(1.9rem,4vw,2.9rem)] leading-[1.1] font-semibold tracking-tight"
              >
                {publicSite
                  ? 'JourneyLedger runs on your own computer.'
                  : 'Run JourneyLedger on your own computer.'}
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted">
                It needs Node.js and Chromium. Nothing is uploaded: projects, screenshots
                and reports stay in a folder you control.
              </p>
              {publicSite ? (
                <>
                  <pre className="mx-auto mt-6 max-w-lg overflow-x-auto rounded-card bg-ink px-5 py-4 text-left font-mono text-[13px] leading-6 text-white">
                    {`git clone ${LINKS.repository}.git
cd journey-ledger
npm ci
npm run browser:install
npm run dev`}
                  </pre>
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={LINKS.repository}
                      target="_blank"
                      rel="noopener"
                      className={pillDark}
                    >
                      View the code
                    </a>
                    <a
                      href={LINKS.docs}
                      target="_blank"
                      rel="noopener"
                      className={pillLight}
                    >
                      Read the setup guide
                    </a>
                    <a href="#/welcome" onClick={watch} className={pillLight}>
                      Watch the demo
                    </a>
                  </div>
                  <p className="mx-auto mt-6 max-w-xl text-[15px] text-muted">
                    Open source under the MIT licence. An early release (0.3.0) for one
                    person on one computer; the setup guide says how to open it once the
                    dev command is running.
                  </p>
                </>
              ) : (
                <>
                  <pre className="mx-auto mt-6 max-w-md overflow-x-auto rounded-card bg-ink px-5 py-4 text-left font-mono text-[13px] leading-6 text-white">
                    {`npm ci
npm run browser:install
npm run dev`}
                  </pre>
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <a href="#/" className={pillDark}>
                      Open app
                    </a>
                    <a
                      href={LINKS.docs}
                      target="_blank"
                      rel="noreferrer"
                      className={pillLight}
                    >
                      Read the setup guide
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {chrome ? (
        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:px-8">
            <p>
              JourneyLedger · local-first visual QA and journey evidence. Everything stays
              on this computer.
            </p>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
              {publicSite ? null : (
                <>
                  <a href="#/" className="inline-flex min-h-11 items-center underline">
                    Open app
                  </a>
                  <a
                    href={LINKS.repository}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center underline"
                  >
                    Repository
                  </a>
                  <a
                    href={LINKS.docs}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center underline"
                  >
                    Documentation
                  </a>
                </>
              )}
            </nav>
          </div>
        </footer>
      ) : null}
    </div>
  );
}

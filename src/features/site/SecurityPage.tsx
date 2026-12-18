import { pillDark, pillLight } from '../landing/ui';
import { DEMO_HASH } from './pages';
import { H2, PageHero } from './parts';

/** Written from the README "Security stance" and decisions D-010 to D-015. */
const PROTECTIONS: readonly { title: string; text: string }[] = [
  {
    title: 'It stays on your computer',
    text: 'Every part listens only on your own computer’s loopback address. The service refuses requests that are not addressed to it, so other websites in your browser cannot call it. Projects, screenshots and reports are saved in a folder you control, and nothing is uploaded or published.',
  },
  {
    title: 'It visits only approved addresses',
    text: 'The person running JourneyLedger lists the approved addresses. Each is matched exactly (scheme, host and port); addresses with embedded credentials and other protocols are refused. A web page or a request cannot add one.',
  },
  {
    title: 'It follows no surprise redirects',
    text: 'Every browser request goes through the service, which refuses any other address and checks each redirect hop before the browser follows it. A tested redirect to another local port was blocked and that port received no request.',
  },
  {
    title: 'It stores no credentials',
    text: 'There is no login step and no place to enter a password or key. Every run starts a fresh browser with no shared cookies, service workers are blocked and downloads are off.',
  },
  {
    title: 'Journeys are data, not code',
    text: 'A step is a Navigate, Click or Assert text entry. Scripts, shell commands and regular expressions are never accepted as steps.',
  },
  {
    title: 'File names cannot become paths',
    text: 'Screenshot file names come only from ids the service makes itself (letters, digits, dash, underscore), so a name or an address can never point into another folder.',
  },
];

const LIMITS: readonly string[] = [
  'It is a safety net for pages you run yourself. It is not a sandbox for hostile websites. Do not point it at pages you do not trust.',
  'It does not cover WebSockets or other non-HTTP traffic, and it cannot protect against a flaw in the browser itself.',
  'Pages can show sensitive data, and screenshots record what the page showed. Review the evidence folder before you share any of it.',
  'It is designed for one person on one computer, not for a team or a shared server.',
  'The code is public for anyone to read, and it has had no independent security review beyond its own checks.',
  'Installing it downloads packages and the Chromium browser once. After that, JourneyLedger sends nothing over the internet by itself.',
];

export function SecurityPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="Security and privacy"
        title="Your pages and your evidence stay with you."
        actions={
          <>
            <a href="#limits" onClick={jump('limits')} className={pillDark}>
              What it does not protect
            </a>
            <a href={DEMO_HASH} className={pillLight}>
              Watch the demo
            </a>
          </>
        }
      >
        JourneyLedger is local-first by design. This page says what that protects, and
        just as plainly what it does not.
      </PageHero>

      <section
        aria-labelledby="protect-heading"
        className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8"
      >
        <H2 id="protect-heading">What the design protects.</H2>
        <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {PROTECTIONS.map((p) => (
            <li
              key={p.title}
              className="rounded-panel border border-border bg-surface p-6 shadow-card"
            >
              <h3 className="text-lg font-semibold">{p.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{p.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="limits"
        aria-labelledby="notprotect-heading"
        className="mx-auto max-w-[1000px] px-5 py-16 sm:px-8"
      >
        <h2
          id="notprotect-heading"
          tabIndex={-1}
          className="text-center text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.1] font-semibold tracking-tight outline-none"
        >
          What it does not protect.
        </h2>
        <ul className="mt-10 grid gap-3">
          {LIMITS.map((l) => (
            <li
              key={l}
              className="rounded-card border border-border bg-surface px-5 py-4 text-[15px] leading-relaxed"
            >
              {l}
            </li>
          ))}
        </ul>
      </section>

      <section className="px-5 pb-20 sm:px-8">
        <div className="mx-auto max-w-[1200px] rounded-panel border border-border bg-surface px-6 py-14 text-center shadow-card sm:px-12">
          <h2 className="mx-auto max-w-2xl text-[clamp(1.8rem,4vw,2.6rem)] leading-[1.1] font-semibold tracking-tight">
            This website has no forms and no tracking.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted">
            It runs no analytics and asks for nothing. It only shows these pages, a demo
            video and screenshots. The company that hosts it may keep ordinary server
            logs, as any website host does.
          </p>
        </div>
      </section>
    </main>
  );
}

function jump(id: string) {
  return (event: React.MouseEvent) => {
    event.preventDefault();
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };
}

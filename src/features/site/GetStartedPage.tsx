import { LINKS } from '../landing/media';
import { pillDark, pillLight } from '../landing/ui';
import { DEMO_HASH } from './pages';
import { H2, PageHero } from './parts';

/** The commands are the ones in the README; they were run from a fresh clone of the public code. */
const STEPS: readonly { title: string; text: string; code?: string }[] = [
  {
    title: 'Get the code',
    text: 'The code is public and free to use (MIT licence). With Git, use these commands. Without Git, press Download (ZIP) at the top of this page, unpack the folder and open a terminal inside it.',
    code: `git clone ${LINKS.repository}.git\ncd journey-ledger`,
  },
  {
    title: 'Install it once',
    text: 'This installs the packages and downloads the Chromium browser that runs your journeys. The browser is about 1 GB, so the first install takes a few minutes.',
    code: 'npm run setup',
  },
  {
    title: 'Start it, with the demo included',
    text: 'One command starts everything on your own computer, adds a demo website and four example journeys, and prints the address to open. Open that address in your browser.',
    code: 'npm run quickstart',
  },
  {
    title: 'Run your first journey',
    text: 'Choose Journeys, find “Demo: start task (should pass)” and press Run journey. A few seconds later you see three steps, all passed, and one screenshot for each.',
  },
  {
    title: 'Then try it on your own site',
    text: 'Add a project with the address of a website running on your computer, add a few steps, and run it. The setup guide explains how to approve your site’s address first; JourneyLedger only visits addresses you approve.',
  },
];

const HELP: readonly { q: string; a: string }[] = [
  {
    q: 'It says a port is already in use.',
    a: 'JourneyLedger may already be running: open the address it uses. Otherwise an earlier start is still open in another window. Close it and run the command again.',
  },
  {
    q: 'A run ends with “Chromium could not be started”.',
    a: 'The browser was not installed. Run npm run browser:install once and try again.',
  },
  {
    q: 'How do I stop it?',
    a: 'Press Ctrl+C in the window where it runs. Your projects, screenshots and reports stay saved on your computer.',
  },
  {
    q: 'What do I need installed?',
    a: 'Node.js (version 22.18 or newer, 24, or 26 and later; npm comes with it) and Git. It was developed on Windows and its automated checks also run on Linux; macOS has not been checked.',
  },
];

export function GetStartedPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="Get started"
        title="From the code to your first passed journey."
        actions={
          <>
            <a href={LINKS.zip} rel="noopener" className={pillDark}>
              Download (ZIP)
            </a>
            <a
              href={LINKS.repository}
              target="_blank"
              rel="noopener"
              className={pillLight}
            >
              View the code
            </a>
            <a href={DEMO_HASH} className={pillLight}>
              Watch the demo
            </a>
          </>
        }
      >
        JourneyLedger runs on your own computer, so there is nothing to sign up for. You
        also need Node.js. About ten minutes the first time, most of it the browser
        download.
      </PageHero>

      <section
        aria-labelledby="steps-heading"
        className="mx-auto max-w-[860px] px-5 py-12 sm:px-8"
      >
        <H2 id="steps-heading">Five steps.</H2>
        <ol className="mt-10 grid grid-cols-1 gap-5">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="min-w-0 rounded-panel border border-border bg-surface p-6 shadow-card"
            >
              <p className="text-sm font-semibold text-muted">Step {i + 1}</p>
              <h3 className="mt-1 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
              {s.code ? (
                <pre className="mt-4 overflow-x-auto rounded-card bg-ink px-5 py-4 font-mono text-[13px] leading-6 text-white">
                  {s.code}
                </pre>
              ) : null}
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center text-[15px] text-muted">
          The full guide, with every command, is in the{' '}
          <a
            href={LINKS.docs}
            target="_blank"
            rel="noopener"
            className="font-medium text-accent underline"
          >
            README
          </a>
          .
        </p>
      </section>

      <section
        aria-labelledby="help-heading"
        className="mx-auto max-w-[860px] px-5 pt-8 pb-24 sm:px-8"
      >
        <H2 id="help-heading">If something goes wrong.</H2>
        <dl className="mt-10 grid gap-3">
          {HELP.map((h) => (
            <div
              key={h.q}
              className="rounded-card border border-border bg-surface px-5 py-4 shadow-card"
            >
              <dt className="font-semibold">{h.q}</dt>
              <dd className="mt-1 text-[15px] leading-relaxed text-muted">{h.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-center text-[15px] text-muted">
          Still stuck?{' '}
          <a href="#/contact" className="font-medium text-accent underline">
            Write to us
          </a>
          .
        </p>
      </section>
    </main>
  );
}

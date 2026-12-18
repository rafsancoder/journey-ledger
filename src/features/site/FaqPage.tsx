import { DEMO_HASH } from './pages';
import { pillDark, pillLight } from '../landing/ui';
import { H2, PageHero } from './parts';

/** Each answer is taken from the README ("Security stance", "Known limitations", "Requirements"). */
const FAQ: readonly { q: string; a: string }[] = [
  {
    q: 'Does JourneyLedger upload my pages or screenshots?',
    a: 'No. Projects, screenshots and reports are saved in a folder on your own computer. Installing it downloads packages and the Chromium browser once; after that JourneyLedger sends nothing over the internet by itself.',
  },
  {
    q: 'What do I need to run it?',
    a: 'Node.js and the Chromium browser that its installer fetches. It runs on your own computer and you open it in your web browser.',
  },
  {
    q: 'Can I try it right now?',
    a: 'Yes. The source is on GitHub under the MIT licence, with a setup guide. You need Node.js and Git; the guide has the few commands, and the demo video on the home page shows the whole path first. It is an early release (0.3.0), so read the limits on the Product page.',
  },
  {
    q: 'Which websites can it test?',
    a: 'Pages you run yourself. It only visits addresses that the person running JourneyLedger has approved, and it is not meant for pages you do not trust.',
  },
  {
    q: 'Can it log in to my application?',
    a: 'No. There is no login step and no place to enter a password or key, and every run starts a fresh browser with no shared cookies. Journeys have three step types: Navigate, Click and Assert text.',
  },
  {
    q: 'Which browsers does it test with?',
    a: 'Chromium only, headless, one run at a time. “Mobile” means a 390 × 844 window, not device emulation or a real phone.',
  },
  {
    q: 'If the accessibility scan finds nothing, is my page accessible?',
    a: 'No. An automated scan covers only part of accessibility, and it runs once on the final state of a successful journey. A scan that did not run is shown as not run, never as zero problems.',
  },
  {
    q: 'A screenshot differs from the baseline. Is that a bug?',
    a: 'JourneyLedger shows the baseline, the current screenshot and the difference, and marks the step as changed. It does not decide. You approve baselines yourself, and nothing is approved for you.',
  },
  {
    q: 'Can I use it from a script or a pipeline?',
    a: 'There is a command line that lists projects and journeys, starts a run and reads its status, with exit codes a script can act on.',
  },
  {
    q: 'Can a team share it?',
    a: 'It is designed for one person on one computer. A single local file store is fine for one person, not for several people or computers.',
  },
  {
    q: 'Which computers has it been checked on?',
    a: 'It was developed on Windows and its automated checks also run on Linux. It has not been checked on macOS, and it has been tried in one Chromium-based browser without screen-reader testing.',
  },
];

export function FaqPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="FAQ"
        title="Questions, answered plainly."
        actions={
          <>
            <a href={DEMO_HASH} className={pillDark}>
              Watch the demo
            </a>
            <a href="#/contact" className={pillLight}>
              Ask something else
            </a>
          </>
        }
      >
        Short answers from what JourneyLedger really does today, including where it stops.
      </PageHero>
      <section
        aria-labelledby="faq-heading"
        className="mx-auto max-w-[860px] px-5 pb-24 sm:px-8"
      >
        <H2 id="faq-heading">Good to know.</H2>
        <div className="mt-10 grid gap-3">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="group rounded-card border border-border bg-surface px-5 shadow-card"
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[16px] font-semibold marker:content-none">
                <span>{item.q}</span>
                <span
                  aria-hidden="true"
                  className="text-xl text-muted transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="pb-5 text-[15px] leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}

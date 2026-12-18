import { GALLERY } from '../landing/media';
import { pillDark, pillLight } from '../landing/ui';
import { DEMO_HASH } from './pages';
import { DemoCta, H2, PageHero } from './parts';

const FLOW: readonly {
  n: number;
  title: string;
  text: string;
  shot?: 'overview' | 'visual-changes' | 'accessibility' | 'reports';
}[] = [
  {
    n: 1,
    title: 'Describe the journey',
    text: 'Add a project (the address of a website running on your computer) and a journey: a short list of Navigate, Click and Assert text steps, in a desktop or mobile-sized window.',
  },
  {
    n: 2,
    title: 'Approve where it may run',
    text: 'The person who runs JourneyLedger lists the approved addresses in its configuration. A project pointing anywhere else shows “Target not approved” and cannot run. The web page cannot add an address.',
  },
  {
    n: 3,
    title: 'Run it in a real browser',
    text: 'Headless Chromium performs each step. A step ends as passed or failed; after a failure the remaining steps are skipped. Every run gets a fresh browser with no shared cookies.',
    shot: 'overview',
  },
  {
    n: 4,
    title: 'Review the screenshots',
    text: 'One screenshot is saved per executed step. You approve one as the baseline; later runs are compared with it and the difference is shown. Nothing is approved for you.',
    shot: 'visual-changes',
  },
  {
    n: 5,
    title: 'Optionally scan for accessibility problems',
    text: 'An axe-core scan of the final page is a separate result. “Scan completed” only says it ran; the findings are counted beside it.',
    shot: 'accessibility',
  },
  {
    n: 6,
    title: 'Keep or share the evidence',
    text: 'Freeze a run, or two runs of one journey, into a report ZIP that opens in any browser with no app and no internet. Opening a report never runs anything again.',
    shot: 'reports',
  },
];

const OUTCOMES: readonly { name: string; meaning: string }[] = [
  { name: 'Passed', meaning: 'Every step succeeded.' },
  { name: 'Failed', meaning: 'A step did not succeed. The steps after it are skipped.' },
  {
    name: 'Error',
    meaning:
      'The run could not be completed: the browser would not start, the address was unreachable or the time limit was reached.',
  },
  { name: 'Interrupted', meaning: 'The application stopped during the run.' },
];

const PARTS: readonly { name: string; text: string }[] = [
  {
    name: 'The web page',
    text: 'What you open and click. It only talks to the service on your computer.',
  },
  {
    name: 'The local service',
    text: 'Saves projects, journeys, runs, baselines, comparisons and reports, and starts at most one run at a time.',
  },
  {
    name: 'The runner',
    text: 'Starts headless Chromium for one run, visits only approved addresses, saves the screenshots and closes the browser.',
  },
  {
    name: 'Your site',
    text: 'The website being tested, on your computer. The included demo site is a synthetic page for trying the tool.',
  },
];

export function HowItWorksPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="How it works"
        title="From a few steps to evidence you can review."
        actions={
          <>
            <a href={DEMO_HASH} className={pillDark}>
              Watch the demo
            </a>
            <a href="#/security" className={pillLight}>
              Where the data goes
            </a>
          </>
        }
      >
        Six stages, all on your own computer. Each stage produces its own result, and none
        of them is allowed to hide another.
      </PageHero>

      <section
        aria-labelledby="flow-heading"
        className="mx-auto max-w-[1100px] px-5 py-16 sm:px-8"
      >
        <H2 id="flow-heading">The path of one journey.</H2>
        <ol className="mt-12 grid gap-8">
          {FLOW.map((step) => {
            const shot = step.shot ? GALLERY.find((g) => g.id === step.shot) : undefined;
            return (
              <li
                key={step.n}
                className="grid gap-6 rounded-panel border border-border bg-surface p-6 shadow-card md:grid-cols-[1fr_1.1fr] md:items-center"
              >
                <div>
                  <p className="text-sm font-semibold text-muted">Stage {step.n}</p>
                  <h3 className="mt-1 text-xl font-semibold">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">
                    {step.text}
                  </p>
                </div>
                {shot ? (
                  <img
                    src={shot.src}
                    alt={shot.alt}
                    width={1440}
                    height={900}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full rounded-card border border-border"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
        <p className="mx-auto mt-6 max-w-2xl text-center text-[14px] text-muted">
          Screenshots are real captures of JourneyLedger on its synthetic demo website.
        </p>
      </section>

      <section
        aria-labelledby="outcomes-heading"
        className="mx-auto max-w-[1000px] px-5 py-16 sm:px-8"
      >
        <H2 id="outcomes-heading">How a run can end.</H2>
        <dl className="mt-10 grid gap-3 md:grid-cols-2">
          {OUTCOMES.map((o) => (
            <div
              key={o.name}
              className="rounded-card border border-border bg-surface px-5 py-4"
            >
              <dt className="font-semibold">{o.name}</dt>
              <dd className="mt-1 text-[15px] leading-relaxed text-muted">{o.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="parts-heading"
        className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8"
      >
        <H2 id="parts-heading">Four parts, one computer.</H2>
        <ol className="mt-10 grid gap-5 md:grid-cols-4">
          {PARTS.map((p, i) => (
            <li
              key={p.name}
              className="rounded-panel border border-border bg-surface p-6 shadow-card"
            >
              <p className="text-sm font-semibold text-muted">Part {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold">{p.name}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{p.text}</p>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-6 max-w-2xl text-center text-[15px] text-muted">
          It is built for one person on one computer. Nothing is sent over the internet by
          JourneyLedger itself.
        </p>
      </section>

      <DemoCta
        title="See it happen in 43 seconds."
        text="The demo is recorded from the real app on a synthetic website."
      />
    </main>
  );
}

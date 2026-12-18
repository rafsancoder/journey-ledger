import { GALLERY } from '../landing/media';
import { DEMO_HASH } from './pages';
import { pillDark, pillLight } from '../landing/ui';

/** Every line here is written from the README's "What works today" and "Known limitations". */
const CAPABILITIES: readonly { title: string; text: string; limit: string }[] = [
  {
    title: 'Projects and journeys',
    text: 'A project is the website you test. A journey is a short saved list of steps for it, in a desktop or a mobile-sized window. Create, edit and reorder steps in the browser.',
    limit: 'Projects and journeys cannot be deleted yet.',
  },
  {
    title: 'Runs in a real browser',
    text: 'Run journey executes the steps in headless Chromium. Every step ends as passed, failed or skipped, and the run is saved, so it survives a refresh and a restart.',
    limit: 'One run at a time, Chromium only, and a run cannot be cancelled yet.',
  },
  {
    title: 'Screenshot evidence',
    text: 'One PNG is saved for every executed step. View it, open it or download it from the run page.',
    limit: 'Only the visible window is captured, not the whole page.',
  },
  {
    title: 'Visual baselines and comparison',
    text: 'You approve a screenshot as the baseline, explicitly. Later screenshots are compared with it pixel by pixel, and you see baseline, current and the difference.',
    limit: 'A difference is not judged. A person decides if it is a bug.',
  },
  {
    title: 'Accessibility scan',
    text: 'An optional axe-core scan of the final page state. Rules with violations, rules to review by hand and passed rules are listed apart.',
    limit:
      'One scan of the main document. Automated scans cover only part of accessibility.',
  },
  {
    title: 'Reports and compare runs',
    text: 'Freeze one run, or an ordered pair of two runs of one journey, into a ZIP with HTML, Markdown and images that opens offline. Compare runs shows two saved runs side by side.',
    limit: 'No PDF, sharing or hosting. A report is a file you pass on yourself.',
  },
];

const STEPS: readonly { name: string; does: string; example: string }[] = [
  {
    name: 'Navigate',
    does: 'Go to the project’s address plus a path.',
    example: '/checkout',
  },
  { name: 'Click', does: 'Click one element.', example: '[data-testid="buy"]' },
  {
    name: 'Assert text',
    does: 'The element’s text must contain the expected text.',
    example: '“Task complete”',
  },
];

const LIMITS: readonly string[] = [
  'Chromium only, headless, one run at a time.',
  '“Mobile” is a 390 × 844 window, not device emulation or a real phone.',
  'Three step types only. No typing, waiting, hovering or login.',
  'Screenshots show the visible window and may differ slightly between computers.',
  'The accessibility scan runs once, on the final state of a successful journey.',
  'A single local file store: fine for one person, not for a team.',
  'Light theme only. Checked in one Chromium-based browser on Windows, without screen-reader testing.',
];

export function ProductPage() {
  const shot = GALLERY.find((g) => g.id === 'visual-changes');
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="lp-atmosphere pointer-events-none absolute inset-0"
        />
        <div className="relative mx-auto max-w-[1200px] px-5 pt-20 pb-16 text-center sm:px-8 sm:pt-28">
          <p className="text-sm font-semibold tracking-wide text-muted uppercase">
            Product
          </p>
          <h1 className="mx-auto mt-3 max-w-3xl text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.05] font-semibold tracking-tight">
            Everything a journey leaves behind, in one place.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            JourneyLedger runs short browser journeys against a website on your own
            computer and keeps the result, the screenshots, the visual comparison and the
            accessibility scan as separate, reviewable evidence.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href={DEMO_HASH} className={pillDark}>
              Watch the demo
            </a>
            <a href="#limits" onClick={jump('limits')} className={pillLight}>
              What it does not do
            </a>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="capabilities-heading"
        className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8"
      >
        <h2
          id="capabilities-heading"
          className="mx-auto max-w-2xl text-center text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.1] font-semibold tracking-tight"
        >
          What you can do today.
        </h2>
        <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((c) => (
            <li
              key={c.title}
              className="flex flex-col rounded-panel border border-border bg-surface p-6 shadow-card"
            >
              <h3 className="text-lg font-semibold">{c.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{c.text}</p>
              <p className="mt-auto pt-4 text-[14px] leading-relaxed text-muted">
                <span className="font-semibold text-ink">Limit: </span>
                {c.limit}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {shot ? (
        <section className="mx-auto max-w-[1000px] px-5 pb-16 sm:px-8">
          <figure className="rounded-panel border border-border bg-surface p-4 shadow-card">
            <img
              src={shot.src}
              alt={shot.alt}
              width={1440}
              height={900}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full rounded-card border border-border"
            />
            <figcaption className="mt-3 px-1 text-[15px] leading-relaxed text-muted">
              A real screenshot of JourneyLedger on its synthetic demo website.{' '}
              {shot.caption}
            </figcaption>
          </figure>
        </section>
      ) : null}

      <section
        aria-labelledby="steps-heading"
        className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8"
      >
        <h2
          id="steps-heading"
          className="mx-auto max-w-2xl text-center text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.1] font-semibold tracking-tight"
        >
          Three step types, kept simple on purpose.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-[17px] text-muted">
          Steps are plain data. JourneyLedger never accepts scripts, shell commands or
          regular expressions as steps.
        </p>
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((s) => (
            <li
              key={s.name}
              className="rounded-panel border border-border bg-surface p-6 shadow-card"
            >
              <h3 className="text-lg font-semibold">{s.name}</h3>
              <p className="mt-2 text-[15px] text-muted">{s.does}</p>
              <p className="mt-3 rounded-card bg-canvas px-3 py-2 font-mono text-[13px]">
                {s.example}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="tools-heading"
        className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8"
      >
        <div className="rounded-panel border border-border bg-surface p-8 shadow-card sm:p-12">
          <h2
            id="tools-heading"
            className="max-w-2xl text-[clamp(1.6rem,3vw,2.2rem)] leading-[1.15] font-semibold tracking-tight"
          >
            A command line and portable journeys.
          </h2>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
            List projects and journeys, start a run and read its status from a terminal,
            with exit codes a script can act on. A journey can be exported to a file and
            imported into another project, with a preview before anything is saved.
          </p>
        </div>
      </section>

      <section
        id="limits"
        aria-labelledby="limits-heading"
        className="mx-auto max-w-[1000px] px-5 py-16 sm:px-8"
      >
        <h2
          id="limits-heading"
          tabIndex={-1}
          className="text-center text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.1] font-semibold tracking-tight outline-none"
        >
          What it does not do.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-[17px] text-muted">
          Knowing the limits is part of trusting the evidence. These are the current ones,
          not a promise of later features.
        </p>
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
            See the whole path in 43 seconds.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted">
            The demo is recorded from the real app on a synthetic website.
          </p>
          <div className="mt-6">
            <a href={DEMO_HASH} className={pillDark}>
              Watch the demo
            </a>
          </div>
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

import { DEMO_HASH } from './pages';
import { pillDark, pillLight } from '../landing/ui';
import { H2, PageHero } from './parts';

const PRINCIPLES: readonly { title: string; text: string }[] = [
  {
    title: 'Evidence, not a verdict',
    text: 'A journey result, a visual change, an accessibility scan and the saved evidence are different things. JourneyLedger shows each one on its own and never merges them into a single green tick.',
  },
  {
    title: 'Say what was not checked',
    text: 'A scan that did not run says “not scanned”. A missing screenshot says “missing”. The Product, Security and FAQ pages state their limits next to their claims.',
  },
  {
    title: 'Local-first',
    text: 'Your pages, screenshots and reports stay on your own computer. The tool only visits addresses you approve.',
  },
  {
    title: 'You decide',
    text: 'Baselines are approved by a person, and a difference is shown, not judged.',
  },
];

const FACTS: readonly { label: string; value: string }[] = [
  {
    label: 'What it is',
    value: 'A local-first tool for visual QA and user-journey evidence.',
  },
  { label: 'Current version', value: '0.3.0, an early release.' },
  { label: 'Built with', value: 'React, TypeScript, Playwright and axe-core.' },
  { label: 'Origin', value: 'An independent project.' },
  { label: 'Source', value: 'Open source, MIT licence, on GitHub.' },
];

export function AboutPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="About"
        title="A tool that tells you what it did and did not check."
        actions={
          <>
            <a href={DEMO_HASH} className={pillDark}>
              Watch the demo
            </a>
            <a href="#/contact" className={pillLight}>
              Get in touch
            </a>
          </>
        }
      >
        JourneyLedger turns short browser journeys into evidence you can review, keep and
        pass on, without sending your pages anywhere.
      </PageHero>

      <section
        aria-labelledby="facts-heading"
        className="mx-auto max-w-[1000px] px-5 py-12 sm:px-8"
      >
        <H2 id="facts-heading">At a glance.</H2>
        <dl className="mt-10 grid gap-3 md:grid-cols-2">
          {FACTS.map((f) => (
            <div
              key={f.label}
              className="rounded-card border border-border bg-surface px-5 py-4 shadow-card"
            >
              <dt className="text-sm font-semibold text-muted">{f.label}</dt>
              <dd className="mt-1 text-[16px]">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="principles-heading"
        className="mx-auto max-w-[1200px] px-5 pt-8 pb-24 sm:px-8"
      >
        <H2 id="principles-heading">What it stands for.</H2>
        <ul className="mt-10 grid gap-5 md:grid-cols-2">
          {PRINCIPLES.map((p) => (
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
    </main>
  );
}

import { CONTACT_EMAIL } from './contact';
import { pillDark, pillLight } from '../landing/ui';
import { DEMO_HASH } from './pages';
import { PageHero } from './parts';

export function ContactPage() {
  return (
    <main id="site-main" tabIndex={-1} className="outline-none">
      <PageHero
        eyebrow="Contact"
        title="Questions about JourneyLedger?"
        actions={
          <>
            <a href={`mailto:${CONTACT_EMAIL}`} className={pillDark}>
              Write an email
            </a>
            <a href="#/faq" className={pillLight}>
              Read the FAQ first
            </a>
          </>
        }
      >
        Email is the only way to reach the project for now.
      </PageHero>
      <section className="mx-auto max-w-[720px] px-5 pb-24 sm:px-8">
        <div className="rounded-panel border border-border bg-surface p-8 shadow-card">
          <h2 className="text-lg font-semibold">Email</h2>
          <p className="mt-2 text-[17px]">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-medium text-accent underline"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            This opens your own email program. This website has no form and does not
            collect or store your message.
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            Please do not send passwords, keys or screenshots of private pages.
          </p>
        </div>
        <p className="mt-6 text-center text-[15px] text-muted">
          Or see how it works first.{' '}
          <a href={DEMO_HASH} className="font-medium text-accent underline">
            Watch the demo
          </a>
        </p>
      </section>
    </main>
  );
}

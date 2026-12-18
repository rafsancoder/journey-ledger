import type { ReactNode } from 'react';
import { DEMO_HASH } from './pages';
import { pillDark, pillLight } from '../landing/ui';

/** Shared building blocks so every public page has the same rhythm. */
export function PageHero({
  eyebrow,
  title,
  children,
  actions,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="lp-atmosphere pointer-events-none absolute inset-0"
      />
      <div className="relative mx-auto max-w-[1200px] px-5 pt-20 pb-16 text-center sm:px-8 sm:pt-28">
        <p className="text-sm font-semibold tracking-wide text-muted uppercase">
          {eyebrow}
        </p>
        <h1 className="mx-auto mt-3 max-w-3xl text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.05] font-semibold tracking-tight">
          {title}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
          {children}
        </p>
        {actions ? (
          <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>
        ) : null}
      </div>
    </section>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="mx-auto max-w-2xl text-center text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.1] font-semibold tracking-tight"
    >
      {children}
    </h2>
  );
}

export function DemoCta({ title, text }: { title: string; text: string }) {
  return (
    <section className="px-5 pb-20 sm:px-8">
      <div className="mx-auto max-w-[1200px] rounded-panel border border-border bg-surface px-6 py-14 text-center shadow-card sm:px-12">
        <h2 className="mx-auto max-w-2xl text-[clamp(1.8rem,4vw,2.6rem)] leading-[1.1] font-semibold tracking-tight">
          {title}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted">{text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href={DEMO_HASH} className={pillDark}>
            Watch the demo
          </a>
          <a href="#/product" className={pillLight}>
            See the product
          </a>
        </div>
      </div>
    </section>
  );
}

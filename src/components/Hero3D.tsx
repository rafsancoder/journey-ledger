import { lazy, Suspense } from 'react';

const HeroScene = lazy(() => import('./HeroScene'));

/**
 * Decorative 3D banner for the Overview page. The scene (and the three.js code behind it) loads only
 * when the browser has WebGL, so tests and older browsers get the plain banner text. The words are
 * the content; the picture is hidden from assistive technology.
 */
export function Hero3D() {
  const canDraw =
    typeof window !== 'undefined' &&
    'WebGLRenderingContext' in window &&
    window.matchMedia('(min-width: 640px)').matches;
  return (
    <section
      aria-labelledby="hero-heading"
      className="depth-hero relative min-h-72 overflow-hidden rounded-card border border-border"
    >
      <div className="relative z-10 max-w-md sm:max-w-sm lg:max-w-md px-5 py-6 sm:px-8 sm:py-12">
        <h2 id="hero-heading" className="text-2xl font-semibold sm:text-3xl">
          Run it. Compare it. Keep the evidence.
        </h2>
        <p className="mt-2 text-sm text-muted sm:text-base">
          Save a short journey through your site, run it before and after a change, and
          see what moved. Everything stays on this computer.
        </p>
      </div>
      {canDraw ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 sm:block"
        >
          <div className="pointer-events-auto h-full w-full">
            <Suspense fallback={null}>
              <HeroScene />
            </Suspense>
          </div>
        </div>
      ) : null}
    </section>
  );
}

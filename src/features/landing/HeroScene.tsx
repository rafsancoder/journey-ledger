import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';

/**
 * "A journey becoming evidence": a thick browser window with the journey steps, a screenshot card,
 * two saved runs and a report around it, joined by one path. Made of ordinary HTML cards in CSS 3D,
 * so it needs no canvas or WebGL and its text stays crisp. It explains the workflow; it is not a
 * live run and shows no figures. Hidden from assistive technology (the headline and the sections
 * below carry the meaning).
 */

const DESIGN_WIDTH = 640;
const DESIGN_HEIGHT = 480;

function Obj({
  z,
  delay,
  float = 7,
  className = '',
  children,
}: {
  z: number;
  delay: number;
  float?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`lp-obj ${className}`}
      style={{ '--z': `${z}px`, '--d': `${delay}ms` } as CSSProperties}
    >
      <div className="lp-float" style={{ '--f': `${float}s` } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

function Chip({ n, word, detail }: { n: number; word: string; detail: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-white">
        {n}
      </span>
      <span className="text-[13px] font-semibold text-ink">{word}</span>
      <span className="truncate text-[11px] text-muted">{detail}</span>
    </li>
  );
}

function MiniPage({ button }: { button: string }) {
  return (
    <div className="space-y-1.5 p-3">
      <div className="h-2.5 w-24 rounded bg-ink" />
      <div className="h-1.5 w-32 rounded bg-border-strong" />
      <div className="h-1.5 w-28 rounded bg-border-strong" />
      <div className="mt-2 h-5 w-14 rounded" style={{ background: button }} />
    </div>
  );
}

export function HeroScene({
  rootRef,
  paused,
  still,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
  paused: boolean;
  still: boolean;
}) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const rig = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  // Fit the fixed-size scene to its container.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / DESIGN_WIDTH));
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A small tilt that follows the pointer, only where a mouse can hover and motion is welcome.
  useEffect(() => {
    const host = rootRef.current;
    const target = rig.current;
    if (!host || !target || paused || still) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = host.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        target.style.setProperty('--tx', `${(x * 10).toFixed(2)}deg`);
        target.style.setProperty('--ty', `${(-y * 6).toFixed(2)}deg`);
      });
    };
    const reset = () => {
      target.style.setProperty('--tx', '0deg');
      target.style.setProperty('--ty', '0deg');
    };
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', reset);
      reset();
    };
  }, [rootRef, paused, still]);

  return (
    <div
      ref={wrap}
      role="img"
      aria-label="Illustration: a browser window with the steps Navigate, Click and Assert text, a screenshot, two saved runs, and a report."
      className="mx-auto w-full max-w-[640px] text-left"
      style={{ height: DESIGN_HEIGHT * scale }}
    >
      <div
        aria-hidden="true"
        style={{
          width: DESIGN_WIDTH,
          height: DESIGN_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <div className="lp-stage" style={{ width: DESIGN_WIDTH, height: DESIGN_HEIGHT }}>
          <div ref={rig} className="lp-rig" style={{ marginLeft: 20 }}>
            {/* back plate */}
            <Obj z={-90} delay={0} float={9} className="left-[40px] top-[14px]">
              <div className="lp-glass h-[380px] w-[470px]" />
            </Obj>

            {/* workflow path */}
            <svg
              className="absolute inset-0"
              style={{ transform: 'translateZ(-40px)' }}
              viewBox="0 0 600 470"
              width="600"
              height="470"
              fill="none"
            >
              <defs>
                <linearGradient id="lp-path-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#5c8dff" />
                  <stop offset="0.55" stopColor="#ff4fd8" />
                  <stop offset="1" stopColor="#ff6b4a" />
                </linearGradient>
              </defs>
              <path
                className="lp-path"
                pathLength={1}
                d="M96 92 C 150 150, 230 120, 300 190 S 470 130, 500 90 M300 190 C 310 280, 200 330, 150 400 M300 190 C 360 300, 420 340, 470 380"
                stroke="url(#lp-path-grad)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="1"
              />
            </svg>

            {/* the browser window, a stack of slabs */}
            <Obj z={0} delay={150} float={8} className="left-[90px] top-[58px]">
              <div
                className="relative h-[300px] w-[390px]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div className="lp-slab lp-slab-3" />
                <div className="lp-slab lp-slab-2" />
                <div className="lp-slab lp-slab-1" />
                <div
                  className="lp-card absolute inset-0 overflow-hidden"
                  style={{ borderRadius: 22 }}
                >
                  <div className="flex items-center gap-1.5 border-b border-border bg-canvas px-3 py-2.5">
                    <span className="size-2.5 rounded-full bg-[#ff6b4a]" />
                    <span className="size-2.5 rounded-full bg-[#fbbf24]" />
                    <span className="size-2.5 rounded-full bg-[#4ade80]" />
                    <span className="ml-3 flex-1 rounded-full bg-white px-3 py-1 text-[10px] text-muted">
                      localhost:4180
                    </span>
                  </div>
                  <div className="p-5">
                    <p className="text-[15px] font-semibold text-ink">Demo task page</p>
                    <p className="mt-1 text-[11px] text-muted">
                      This page belongs to JourneyLedger&apos;s test fixtures.
                    </p>
                    <div className="mt-4 inline-flex h-8 items-center rounded-full bg-[#5c8dff] px-4 text-[12px] font-semibold text-white">
                      Start task
                    </div>
                    <p className="mt-4 text-[12px] font-medium text-[#166534]">
                      ✓ Task complete
                    </p>
                  </div>
                </div>
              </div>
            </Obj>

            {/* journey steps */}
            <Obj z={60} delay={650} float={7.5} className="left-[-8px] top-[0px]">
              <div className="lp-card w-[236px] p-3.5">
                <p className="text-[10px] font-semibold tracking-wide text-muted uppercase">
                  Journey
                </p>
                <ul className="mt-2 space-y-2">
                  <Chip n={1} word="Navigate" detail="/" />
                  <Chip n={2} word="Click" detail="start-button" />
                  <Chip n={3} word="Assert text" detail="Task complete" />
                </ul>
              </div>
            </Obj>

            {/* screenshot evidence */}
            <Obj z={85} delay={1050} float={8.5} className="left-[420px] top-[10px]">
              <div className="lp-card w-[190px] p-2.5">
                <div className="overflow-hidden rounded-lg border border-border bg-white">
                  <MiniPage button="#5c8dff" />
                </div>
                <p className="mt-2 px-1 text-[11px] font-semibold text-ink">
                  Screenshot evidence
                </p>
                <p className="px-1 text-[10px] text-muted">Step 1 · 1280×800</p>
              </div>
            </Obj>

            {/* saved runs */}
            <Obj z={45} delay={1400} float={7} className="left-[24px] top-[330px]">
              <div className="lp-card w-[150px] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-ink">Run A</span>
                  <span className="rounded-full bg-pass-soft px-2 py-0.5 text-[10px] font-semibold text-pass">
                    Passed
                  </span>
                </div>
                <div className="mt-2 overflow-hidden rounded-md border border-border">
                  <MiniPage button="#5c8dff" />
                </div>
              </div>
            </Obj>
            <Obj z={65} delay={1550} float={8} className="left-[190px] top-[350px]">
              <div className="lp-card w-[150px] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-ink">Run B</span>
                  <span className="rounded-full bg-pass-soft px-2 py-0.5 text-[10px] font-semibold text-pass">
                    Passed
                  </span>
                </div>
                <div className="mt-2 overflow-hidden rounded-md border border-border">
                  <MiniPage button="#ff6b4a" />
                </div>
              </div>
            </Obj>

            {/* report */}
            <Obj z={100} delay={1900} float={9} className="left-[410px] top-[300px]">
              <div className="lp-card w-[200px] p-3.5">
                <p className="text-[12px] font-semibold text-ink">Report</p>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full rounded bg-border-strong" />
                  <div className="h-1.5 w-5/6 rounded bg-border-strong" />
                  <div className="h-1.5 w-2/3 rounded bg-border-strong" />
                </div>
                <p className="mt-3 text-[10px] text-muted">HTML · Markdown · images</p>
              </div>
            </Obj>
          </div>
        </div>
      </div>
    </div>
  );
}

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { DEMO, DEMO_TRANSCRIPT } from './media';

export interface DemoVideoHandle {
  play: () => void;
}

/**
 * Poster first, video on request. Nothing is downloaded until someone presses play (preload is
 * "none" and the video element does not exist before that). The video has no audio track; its
 * captions are drawn into the picture and the same story is available as text underneath.
 */
export const DemoVideo = forwardRef<DemoVideoHandle>(function DemoVideo(_, ref) {
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement | null>(null);
  const playButton = useRef<HTMLButtonElement | null>(null);

  useImperativeHandle(ref, () => ({
    play: () => {
      setFailed(false);
      setStarted(true);
    },
  }));

  // Once the player exists, start it and put keyboard focus on it.
  useEffect(() => {
    if (!started) return;
    const el = video.current;
    if (!el) return;
    el.focus();
    void el.play().catch(() => {
      /* autoplay can be refused: the controls are visible and the person can press play */
    });
  }, [started]);

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-panel border border-border bg-ink shadow-lift">
        {started ? (
          failed ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-surface p-6 text-center">
              <p className="text-base font-semibold">
                The video could not be played here.
              </p>
              <p className="max-w-md text-sm text-muted">
                Your browser may not support this format (WebM, VP9). You can download the
                file, or read the walkthrough below.
              </p>
              <a
                href={DEMO.src}
                download
                className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-soft"
              >
                Download the video
              </a>
            </div>
          ) : (
            <video
              ref={video}
              src={DEMO.src}
              poster={DEMO.poster}
              controls
              playsInline
              preload="auto"
              tabIndex={0}
              aria-label="JourneyLedger demo: from a saved journey to an exported report"
              onError={() => setFailed(true)}
              className="h-full w-full bg-ink"
            >
              <track kind="captions" src={DEMO.captions} srcLang="en" label="English" />
            </video>
          )
        ) : (
          <>
            <img
              src={DEMO.poster}
              alt="Poster of the demo video: the JourneyLedger welcome page."
              width={1920}
              height={1080}
              className="h-full w-full object-cover"
            />
            <button
              ref={playButton}
              type="button"
              onClick={() => setStarted(true)}
              aria-label={`Play the demo video, ${DEMO.durationLabel}`}
              className="absolute inset-0 flex items-center justify-center bg-ink/10 transition-colors hover:bg-ink/20 focus-visible:outline-offset-[-6px]"
            >
              <span className="flex items-center gap-3 rounded-full bg-white/95 py-3 pr-6 pl-4 text-base font-semibold text-ink shadow-lift">
                <span className="flex size-11 items-center justify-center rounded-full bg-ink text-white">
                  <svg
                    viewBox="0 0 24 24"
                    className="ml-0.5 size-5"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                </span>
                Play demo
                <span className="text-sm font-medium text-muted">
                  {DEMO.durationLabel}
                </span>
              </span>
            </button>
          </>
        )}
      </div>
      <p className="mt-3 text-sm text-muted">
        {DEMO.durationLabel} · {DEMO.detail}. Recorded from the real app with synthetic
        data; waiting time in the page is shown as it happened.
      </p>
      <details className="mt-3 rounded-card border border-border bg-surface px-4 py-3 text-sm">
        <summary className="min-h-8 cursor-pointer font-semibold">
          Read the walkthrough
        </summary>
        <ol className="mt-3 space-y-2">
          {DEMO_TRANSCRIPT.map((line) => (
            <li key={line.time} className="flex gap-3">
              <span className="w-10 shrink-0 font-mono text-muted tabular-nums">
                {line.time}
              </span>
              <span>{line.text}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
});
